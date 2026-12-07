import crypto from "node:crypto";
import { MembershipRole, PageKind, Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import {
  coerceValue,
  isPropertyValueEmpty,
  READ_ONLY_PROPERTY_TYPES,
  SELECT_COLORS,
  type PropertyConfig,
  type PropertyType,
  type PropertyValue,
  type SelectOption,
} from "@/lib/database-properties";
import type { DbViewConfig, DbViewDTO, DbViewType } from "@/lib/database-views";
import { analyzePropertyDependencies } from "@/lib/database-formulas";
import {
  compareFractionalPositions,
  computeAppendPosition,
  computeMovePosition,
} from "@/lib/page-tree";
import { BadRequestError, NotFoundError } from "@/server/errors";
import { requireMember } from "@/server/permissions";
import {
  hydrateAndComputeRows,
  recomputeDatabaseComputedProperties,
  syncTwoWayRelationProperty,
  type RelatedPageSummary,
} from "@/server/services/relations";
import { indexPageForSearch } from "@/server/services/search";
import { notifyDatabaseChanged } from "@/server/realtime/db-pubsub";
import { dispatchIntegrationEvent } from "@/server/integrations/adapter";
import { emitWebhookEvent } from "@/server/services/webhooks";

export interface DbPropertyDTO {
  id: string;
  databaseId: string;
  name: string;
  type: PropertyType;
  config: PropertyConfig;
  position: string;
}

export interface DbRowDTO {
  id: string;
  databaseId: string;
  title: string;
  icon: string | null;
  coverUrl: string | null;
  position: string;
  properties: Record<string, PropertyValue>;
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface DbMemberDTO {
  userId: string;
  name: string | null;
  email: string;
  avatarUrl: string | null;
}

export interface DatabaseDetailDTO {
  id: string;
  workspaceId: string;
  title: string;
  icon: string | null;
  currentUserRole: MembershipRole;
  properties: DbPropertyDTO[];
  views: DbViewDTO[];
  rows: DbRowDTO[];
  relatedPages: Record<string, RelatedPageSummary>;
  members: DbMemberDTO[];
}

export interface RawDatabaseRowRecord {
  id: string;
  databaseId: string | null;
  title: string;
  icon: string | null;
  coverUrl: string | null;
  position: string;
  properties: unknown;
  createdBy: string | null;
  createdAt: Date | string;
  updatedAt: Date | string;
}

/**
 * Hydrates a raw `pages` row record into a typed `DbRowDTO` using the database's property schema.
 */
export function hydrateDatabaseRow(
  r: RawDatabaseRowRecord,
  databaseId: string,
  properties: ReadonlyArray<DbPropertyDTO>
): DbRowDTO {
  const stored =
    r.properties && typeof r.properties === "object"
      ? (r.properties as Record<string, unknown>)
      : {};
  const hydrated: Record<string, PropertyValue> = {};
  const createdAtIso =
    r.createdAt instanceof Date ? r.createdAt.toISOString() : String(r.createdAt);
  const updatedAtIso =
    r.updatedAt instanceof Date ? r.updatedAt.toISOString() : String(r.updatedAt);

  for (const prop of properties) {
    if (prop.type === "title") {
      hydrated[prop.id] = { type: "title", value: r.title };
    } else if (prop.type === "created_time") {
      hydrated[prop.id] = { type: "created_time", value: createdAtIso };
    } else if (prop.type === "last_edited_time") {
      hydrated[prop.id] = { type: "last_edited_time", value: updatedAtIso };
    } else if (prop.type === "created_by") {
      hydrated[prop.id] = { type: "created_by", value: r.createdBy };
    } else {
      hydrated[prop.id] = coerceValue(prop.type, stored[prop.id]);
    }
  }

  return {
    id: r.id,
    databaseId: r.databaseId ?? databaseId,
    title: r.title,
    icon: r.icon,
    coverUrl: r.coverUrl,
    position: r.position,
    properties: hydrated,
    createdBy: r.createdBy,
    createdAt: createdAtIso,
    updatedAt: updatedAtIso,
  };
}

function parseConfig(raw: unknown): PropertyConfig {
  if (!raw || typeof raw !== "object") return {};
  return raw as PropertyConfig;
}

function defaultConfigForType(type: PropertyType): PropertyConfig {
  if (type === "number") return { format: "number", currency: "USD" };
  if (type === "select" || type === "multi_select") return { options: [] };
  return {};
}

export async function createDatabase(
  workspaceId: string,
  input: { parentId?: string | null; title?: string; icon?: string | null }
): Promise<{ id: string; title: string; icon: string | null }> {
  const actor = await requireMember(workspaceId, MembershipRole.member);
  const parentId = input.parentId ?? null;

  if (parentId) {
    const parent = await db.page.findFirst({
      where: { id: parentId, workspaceId, isArchived: false },
      select: { id: true },
    });
    if (!parent) {
      throw new NotFoundError("Parent page not found");
    }
  }

  const siblings = await db.page.findMany({
    where: { workspaceId, parentId, isArchived: false },
    select: { position: true },
  });
  const position = computeAppendPosition(siblings);

  const created = await db.$transaction(async (tx) => {
    const page = await tx.page.create({
      data: {
        workspaceId,
        parentId,
        kind: PageKind.database,
        title: input.title?.trim() || "Untitled Database",
        icon: input.icon ?? "🗃️",
        position,
        createdBy: actor.userId,
      },
      select: { id: true, title: true, icon: true },
    });

    await tx.dbProperty.create({
      data: {
        databaseId: page.id,
        name: "Name",
        type: "title",
        config: {},
        position: computeAppendPosition([]),
      },
    });

    await tx.dbView.create({
      data: {
        databaseId: page.id,
        name: "Table",
        type: "table",
        config: {},
        position: computeAppendPosition([]),
      },
    });

    return page;
  });

  await indexPageForSearch(created.id);

  return created;
}

export async function getDatabase(
  workspaceId: string,
  databaseId: string
): Promise<DatabaseDetailDTO> {
  const member = await requireMember(workspaceId, MembershipRole.guest);

  const database = await db.page.findFirst({
    where: { id: databaseId, workspaceId, kind: PageKind.database, isArchived: false },
    select: { id: true, workspaceId: true, title: true, icon: true },
  });
  if (!database) {
    throw new NotFoundError("Database not found");
  }

  const [rawProps, rawViewsInitial, rawRows, memberships] = await Promise.all([
    db.dbProperty.findMany({
      where: { databaseId },
      select: { id: true, databaseId: true, name: true, type: true, config: true, position: true },
    }),
    db.dbView.findMany({
      where: { databaseId },
      select: { id: true, databaseId: true, name: true, type: true, config: true, position: true },
    }),
    db.page.findMany({
      where: { workspaceId, databaseId, isArchived: false },
      select: {
        id: true,
        databaseId: true,
        title: true,
        icon: true,
        coverUrl: true,
        position: true,
        properties: true,
        createdBy: true,
        createdAt: true,
        updatedAt: true,
      },
    }),
    db.membership.findMany({
      where: { workspaceId },
      include: {
        user: {
          select: { id: true, name: true, email: true, avatarUrl: true, image: true },
        },
      },
    }),
  ]);

  let rawViews = rawViewsInitial;
  if (rawViews.length === 0) {
    const defaultView = await db.dbView.create({
      data: {
        databaseId,
        name: "Table",
        type: "table",
        config: {},
        position: computeAppendPosition([]),
      },
      select: { id: true, databaseId: true, name: true, type: true, config: true, position: true },
    });
    rawViews = [defaultView];
  }

  const views: DbViewDTO[] = rawViews
    .sort((a, b) => compareFractionalPositions(a.position, b.position))
    .map((v) => ({
      id: v.id,
      databaseId: v.databaseId,
      name: v.name,
      type: v.type as DbViewType,
      config: v.config && typeof v.config === "object" ? (v.config as DbViewConfig) : {},
      position: v.position,
    }));

  const properties: DbPropertyDTO[] = rawProps
    .sort((a, b) => compareFractionalPositions(a.position, b.position))
    .map((p) => ({
      id: p.id,
      databaseId: p.databaseId,
      name: p.name,
      type: p.type as PropertyType,
      config: parseConfig(p.config),
      position: p.position,
    }));

  const baseRows: DbRowDTO[] = rawRows
    .sort((a, b) => compareFractionalPositions(a.position, b.position))
    .map((r) => hydrateDatabaseRow(r, databaseId, properties));

  const { rows, relatedPages } = await hydrateAndComputeRows(
    workspaceId,
    databaseId,
    properties,
    baseRows
  );

  return {
    id: database.id,
    workspaceId: database.workspaceId,
    title: database.title,
    icon: database.icon,
    currentUserRole: member.role,
    properties,
    views,
    rows,
    relatedPages,
    members: memberships.map((m) => ({
      userId: m.user.id,
      name: m.user.name,
      email: m.user.email,
      avatarUrl: m.user.avatarUrl ?? m.user.image ?? null,
    })),
  };
}

export async function addProperty(
  workspaceId: string,
  databaseId: string,
  input: { name: string; type: PropertyType; config?: PropertyConfig }
): Promise<DbPropertyDTO> {
  await requireMember(workspaceId, MembershipRole.member);

  const database = await db.page.findFirst({
    where: { id: databaseId, workspaceId, kind: PageKind.database, isArchived: false },
    select: { id: true },
  });
  if (!database) {
    throw new NotFoundError("Database not found");
  }

  const existing = await db.dbProperty.findMany({
    where: { databaseId },
    select: { position: true },
  });

  const position = computeAppendPosition(existing);
  const config = input.config ?? defaultConfigForType(input.type);

  const created = await db.dbProperty.create({
    data: {
      databaseId,
      name: input.name,
      type: input.type,
      config: config as unknown as Prisma.InputJsonValue,
      position,
    },
  });

  return {
    id: created.id,
    databaseId: created.databaseId,
    name: created.name,
    type: created.type as PropertyType,
    config: parseConfig(created.config),
    position: created.position,
  };
}

export async function updateProperty(
  workspaceId: string,
  databaseId: string,
  propertyId: string,
  input: { name?: string; config?: PropertyConfig }
): Promise<DbPropertyDTO> {
  await requireMember(workspaceId, MembershipRole.member);

  const prop = await db.dbProperty.findFirst({
    where: { id: propertyId, databaseId, database: { workspaceId } },
  });
  if (!prop) {
    throw new NotFoundError("Property not found");
  }

  if (input.config !== undefined || input.name !== undefined) {
    const allPropsRaw = await db.dbProperty.findMany({
      where: { databaseId },
      select: { id: true, databaseId: true, name: true, type: true, config: true, position: true },
    });
    const nextProps: DbPropertyDTO[] = allPropsRaw.map((p) =>
      p.id === propertyId
        ? {
            id: p.id,
            databaseId: p.databaseId,
            name: input.name ?? p.name,
            type: p.type as PropertyType,
            config: input.config ?? parseConfig(p.config),
            position: p.position,
          }
        : {
            id: p.id,
            databaseId: p.databaseId,
            name: p.name,
            type: p.type as PropertyType,
            config: parseConfig(p.config),
            position: p.position,
          }
    );
    const { cycleError } = analyzePropertyDependencies(nextProps);
    if (cycleError) {
      throw new BadRequestError(cycleError);
    }
  }

  let nextConfig = input.config;
  if (prop.type === "relation" && nextConfig?.relationTargetDatabaseId) {
    nextConfig = await syncTwoWayRelationProperty(
      workspaceId,
      databaseId,
      propertyId,
      input.name ?? prop.name,
      nextConfig
    );
  }

  const updated = await db.dbProperty.update({
    where: { id: propertyId },
    data: {
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(nextConfig !== undefined
        ? { config: nextConfig as unknown as Prisma.InputJsonValue }
        : {}),
    },
  });

  if (prop.type === "rollup" || prop.type === "formula" || input.name !== undefined) {
    await recomputeDatabaseComputedProperties(workspaceId, databaseId);
  }

  return {
    id: updated.id,
    databaseId: updated.databaseId,
    name: updated.name,
    type: updated.type as PropertyType,
    config: parseConfig(updated.config),
    position: updated.position,
  };
}

export async function changePropertyType(
  workspaceId: string,
  databaseId: string,
  propertyId: string,
  input: { newType: PropertyType; preview: boolean }
): Promise<{
  preview: boolean;
  oldType: PropertyType;
  newType: PropertyType;
  totalRows: number;
  nonEmptyRows: number;
  lossyCount: number;
}> {
  await requireMember(workspaceId, MembershipRole.member);

  const prop = await db.dbProperty.findFirst({
    where: { id: propertyId, databaseId, database: { workspaceId } },
  });
  if (!prop) {
    throw new NotFoundError("Property not found");
  }

  const oldType = prop.type as PropertyType;
  if (oldType === "title" || input.newType === "title") {
    throw new BadRequestError("Cannot change the title property type");
  }

  const oldConfig = parseConfig(prop.config);
  const oldOptionNameById = new Map<string, string>(
    (oldConfig.options ?? []).map((o) => [o.id, o.name])
  );

  const rows = await db.page.findMany({
    where: { workspaceId, databaseId, isArchived: false },
    select: { id: true, properties: true },
  });

  let nextOptions: SelectOption[] =
    input.newType === "select" || input.newType === "multi_select"
      ? [...(oldConfig.options ?? [])]
      : [];

  let nonEmptyRows = 0;
  let lossyCount = 0;
  const convertedByRow = new Map<string, PropertyValue>();

  for (const row of rows) {
    const propsMap =
      row.properties && typeof row.properties === "object"
        ? (row.properties as Record<string, unknown>)
        : {};
    const oldVal = coerceValue(oldType, propsMap[propertyId]);
    const wasEmpty = isPropertyValueEmpty(oldVal);
    if (!wasEmpty) nonEmptyRows++;

    // Resolve select option IDs to names when converting away from select/multi_select
    let rawForConversion: unknown = oldVal;
    if (
      (oldType === "select" || oldType === "multi_select") &&
      input.newType !== "select" &&
      input.newType !== "multi_select"
    ) {
      if (oldVal.type === "select" && oldVal.value) {
        rawForConversion = oldOptionNameById.get(oldVal.value) ?? oldVal.value;
      } else if (oldVal.type === "multi_select") {
        rawForConversion = oldVal.value.map((id) => oldOptionNameById.get(id) ?? id);
      }
    }

    let nextVal = coerceValue(input.newType, rawForConversion);

    // Ensure select/multi_select options exist when converting from text/number
    if (
      (input.newType === "select" || input.newType === "multi_select") &&
      oldType !== "select" &&
      oldType !== "multi_select"
    ) {
      const labels =
        nextVal.type === "select"
          ? nextVal.value
            ? [nextVal.value]
            : []
          : nextVal.type === "multi_select"
            ? nextVal.value
            : [];

      const mappedIds: string[] = [];
      for (const label of labels) {
        let found = nextOptions.find((o) => o.name.toLowerCase() === label.toLowerCase());
        if (!found) {
          const color = SELECT_COLORS[nextOptions.length % SELECT_COLORS.length]?.id ?? "gray";
          found = { id: crypto.randomUUID(), name: label, color };
          nextOptions = [...nextOptions, found];
        }
        mappedIds.push(found.id);
      }
      nextVal =
        input.newType === "select"
          ? { type: "select", value: mappedIds[0] ?? null }
          : { type: "multi_select", value: mappedIds };
    }

    if (!wasEmpty && isPropertyValueEmpty(nextVal)) {
      lossyCount++;
    }
    convertedByRow.set(row.id, nextVal);
  }

  if (!input.preview) {
    const nextConfig: PropertyConfig =
      input.newType === "select" || input.newType === "multi_select"
        ? { options: nextOptions }
        : defaultConfigForType(input.newType);

    await db.$transaction(async (tx) => {
      await tx.dbProperty.update({
        where: { id: propertyId },
        data: {
          type: input.newType,
          config: nextConfig as unknown as Prisma.InputJsonValue,
        },
      });

      for (const row of rows) {
        const propsMap =
          row.properties && typeof row.properties === "object"
            ? { ...(row.properties as Record<string, unknown>) }
            : {};
        propsMap[propertyId] = convertedByRow.get(row.id);
        await tx.page.update({
          where: { id: row.id },
          data: { properties: propsMap as unknown as Prisma.InputJsonValue },
        });
      }
    });
  }

  return {
    preview: input.preview,
    oldType,
    newType: input.newType,
    totalRows: rows.length,
    nonEmptyRows,
    lossyCount,
  };
}

export async function deleteProperty(
  workspaceId: string,
  databaseId: string,
  propertyId: string
): Promise<void> {
  await requireMember(workspaceId, MembershipRole.member);

  const prop = await db.dbProperty.findFirst({
    where: { id: propertyId, databaseId, database: { workspaceId } },
  });
  if (!prop) {
    throw new NotFoundError("Property not found");
  }
  if (prop.type === "title") {
    throw new BadRequestError("Cannot delete the title property");
  }

  await db.dbProperty.delete({ where: { id: propertyId } });
}

export async function reorderProperty(
  workspaceId: string,
  databaseId: string,
  propertyId: string,
  afterId: string | null
): Promise<{ id: string; position: string }> {
  await requireMember(workspaceId, MembershipRole.member);

  const props = await db.dbProperty.findMany({
    where: { databaseId, database: { workspaceId } },
    select: { id: true, position: true },
  });
  if (!props.some((p) => p.id === propertyId)) {
    throw new NotFoundError("Property not found");
  }

  const position = computeMovePosition(props, propertyId, afterId);
  const updated = await db.dbProperty.update({
    where: { id: propertyId },
    data: { position },
    select: { id: true, position: true },
  });
  return updated;
}

export async function createRow(
  workspaceId: string,
  databaseId: string,
  input: { title?: string; properties?: Record<string, unknown> }
): Promise<DbRowDTO> {
  const actor = await requireMember(workspaceId, MembershipRole.member);

  const database = await db.page.findFirst({
    where: { id: databaseId, workspaceId, kind: PageKind.database, isArchived: false },
    select: { id: true },
  });
  if (!database) {
    throw new NotFoundError("Database not found");
  }

  const [dbProps, existingRows] = await Promise.all([
    db.dbProperty.findMany({
      where: { databaseId },
      select: { id: true, type: true, config: true, position: true },
    }),
    db.page.findMany({
      where: { workspaceId, databaseId, isArchived: false },
      select: { position: true },
    }),
  ]);

  const coercedProps: Record<string, PropertyValue> = {};
  for (const prop of dbProps) {
    const pType = prop.type as PropertyType;
    if (pType === "title" || READ_ONLY_PROPERTY_TYPES.has(pType)) continue;
    if (input.properties && prop.id in input.properties) {
      coercedProps[prop.id] = coerceValue(pType, input.properties[prop.id]);
    }
  }

  const position = computeAppendPosition(existingRows);
  const created = await db.page.create({
    data: {
      workspaceId,
      parentId: null,
      databaseId,
      kind: PageKind.page,
      title: input.title ?? "Untitled",
      properties: coercedProps as unknown as Prisma.InputJsonValue,
      position,
      createdBy: actor.userId,
    },
    select: {
      id: true,
      databaseId: true,
      title: true,
      icon: true,
      position: true,
      properties: true,
      createdBy: true,
      createdAt: true,
      updatedAt: true,
    },
  });

  const dbDetail = await getDatabase(workspaceId, databaseId);
  const row = dbDetail.rows.find((r) => r.id === created.id);
  if (!row) {
    throw new NotFoundError("Row not found after creation");
  }
  void emitWebhookEvent(workspaceId, "row.created", {
    databaseId,
    rowId: row.id,
    title: row.title,
  });
  void dispatchIntegrationEvent(workspaceId, {
    event: "row.created",
    workspaceId,
    databaseId,
    pageId: row.id,
    title: row.title,
  });
  return row;
}

export async function updateRowProperty(
  workspaceId: string,
  databaseId: string,
  rowId: string,
  propertyId: string,
  rawValue: unknown
): Promise<{ id: string; propertyId: string; value: PropertyValue }> {
  await requireMember(workspaceId, MembershipRole.member);

  const [row, prop] = await Promise.all([
    db.page.findFirst({
      where: { id: rowId, workspaceId, databaseId, isArchived: false },
      select: { id: true, title: true, properties: true },
    }),
    db.dbProperty.findFirst({
      where: { id: propertyId, databaseId },
      select: { id: true, type: true },
    }),
  ]);

  if (!row) throw new NotFoundError("Row not found");
  if (!prop) throw new NotFoundError("Property not found");

  const propType = prop.type as PropertyType;
  if (READ_ONLY_PROPERTY_TYPES.has(propType)) {
    throw new BadRequestError("Cannot edit a read-only computed property");
  }

  const coerced = coerceValue(propType, rawValue);

  if (coerced.type === "title") {
    await db.page.update({
      where: { id: rowId },
      data: { title: coerced.value },
    });
  } else {
    const existing =
      row.properties && typeof row.properties === "object"
        ? { ...(row.properties as Record<string, unknown>) }
        : {};
    existing[propertyId] = coerced;
    await db.page.update({
      where: { id: rowId },
      data: { properties: existing as unknown as Prisma.InputJsonValue },
    });
  }

  await recomputeDatabaseComputedProperties(workspaceId, databaseId);

  // Recompute any related databases that reference this database via relation/rollup
  const incomingLinks = await db.pageRelation.findMany({
    where: { toPageId: rowId },
    select: { property: { select: { databaseId: true } } },
  });
  const relatedDbIds = Array.from(
    new Set(incomingLinks.map((l) => l.property.databaseId).filter((id) => id !== databaseId))
  );
  await Promise.all(
    relatedDbIds.map((relDbId) => recomputeDatabaseComputedProperties(workspaceId, relDbId))
  );

  await indexPageForSearch(rowId);
  void notifyDatabaseChanged(workspaceId, databaseId);
  void emitWebhookEvent(workspaceId, "row.updated", {
    databaseId,
    rowId,
    propertyId,
  });
  void dispatchIntegrationEvent(workspaceId, {
    event: "row.updated",
    workspaceId,
    databaseId,
    pageId: rowId,
    details: { propertyId },
  });

  return { id: rowId, propertyId, value: coerced };
}

export async function deleteRow(
  workspaceId: string,
  databaseId: string,
  rowId: string
): Promise<void> {
  await requireMember(workspaceId, MembershipRole.member);

  const row = await db.page.findFirst({
    where: { id: rowId, workspaceId, databaseId, isArchived: false },
    select: { id: true },
  });
  if (!row) {
    throw new NotFoundError("Row not found");
  }

  await db.page.update({
    where: { id: rowId },
    data: { isArchived: true, archivedAt: new Date() },
  });
}
