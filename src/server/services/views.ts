import { MembershipRole, PageKind, Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import {
  coerceValue,
  READ_ONLY_PROPERTY_TYPES,
  type PropertyType,
} from "@/lib/database-properties";
import type { DbViewConfig, DbViewDTO, DbViewType } from "@/lib/database-views";
import { computeAppendPosition, computeMovePosition } from "@/lib/page-tree";
import { BadRequestError, NotFoundError } from "@/server/errors";
import { requireMember } from "@/server/permissions";

function mapView(v: {
  id: string;
  databaseId: string;
  name: string;
  type: string;
  config: unknown;
  position: string;
}): DbViewDTO {
  return {
    id: v.id,
    databaseId: v.databaseId,
    name: v.name,
    type: v.type as DbViewType,
    config: v.config && typeof v.config === "object" ? (v.config as DbViewConfig) : {},
    position: v.position,
  };
}

export async function createView(
  workspaceId: string,
  databaseId: string,
  input: { name: string; type: DbViewType; config?: DbViewConfig }
): Promise<DbViewDTO> {
  await requireMember(workspaceId, MembershipRole.member);

  const database = await db.page.findFirst({
    where: { id: databaseId, workspaceId, kind: PageKind.database, isArchived: false },
    select: { id: true },
  });
  if (!database) throw new NotFoundError("Database not found");

  const existing = await db.dbView.findMany({
    where: { databaseId },
    select: { position: true },
  });
  const position = computeAppendPosition(existing);

  const created = await db.dbView.create({
    data: {
      databaseId,
      name: input.name,
      type: input.type,
      config: (input.config ?? {}) as unknown as Prisma.InputJsonValue,
      position,
    },
  });

  return mapView(created);
}

export async function updateView(
  workspaceId: string,
  databaseId: string,
  viewId: string,
  input: { name?: string; config?: DbViewConfig }
): Promise<DbViewDTO> {
  await requireMember(workspaceId, MembershipRole.member);

  const existing = await db.dbView.findFirst({
    where: { id: viewId, databaseId, database: { workspaceId } },
  });
  if (!existing) throw new NotFoundError("View not found");

  const prevConfig =
    existing.config && typeof existing.config === "object" ? (existing.config as DbViewConfig) : {};
  const mergedConfig = input.config ? { ...prevConfig, ...input.config } : prevConfig;

  const updated = await db.dbView.update({
    where: { id: viewId },
    data: {
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.config !== undefined
        ? { config: mergedConfig as unknown as Prisma.InputJsonValue }
        : {}),
    },
  });

  return mapView(updated);
}

export async function duplicateView(
  workspaceId: string,
  databaseId: string,
  viewId: string
): Promise<DbViewDTO> {
  await requireMember(workspaceId, MembershipRole.member);

  const source = await db.dbView.findFirst({
    where: { id: viewId, databaseId, database: { workspaceId } },
  });
  if (!source) throw new NotFoundError("View not found");

  const existing = await db.dbView.findMany({
    where: { databaseId },
    select: { position: true },
  });
  const position = computeAppendPosition(existing);

  const created = await db.dbView.create({
    data: {
      databaseId,
      name: `${source.name} copy`,
      type: source.type,
      config: source.config as Prisma.InputJsonValue,
      position,
    },
  });

  return mapView(created);
}

export async function deleteView(
  workspaceId: string,
  databaseId: string,
  viewId: string
): Promise<void> {
  await requireMember(workspaceId, MembershipRole.member);

  const views = await db.dbView.findMany({
    where: { databaseId, database: { workspaceId } },
    select: { id: true },
  });
  if (!views.some((v) => v.id === viewId)) {
    throw new NotFoundError("View not found");
  }
  if (views.length <= 1) {
    throw new BadRequestError("Cannot delete the last remaining view");
  }

  await db.dbView.delete({ where: { id: viewId } });
}

export async function reorderView(
  workspaceId: string,
  databaseId: string,
  viewId: string,
  afterId: string | null
): Promise<{ id: string; position: string }> {
  await requireMember(workspaceId, MembershipRole.member);

  const views = await db.dbView.findMany({
    where: { databaseId, database: { workspaceId } },
    select: { id: true, position: true },
  });
  if (!views.some((v) => v.id === viewId)) {
    throw new NotFoundError("View not found");
  }

  const position = computeMovePosition(views, viewId, afterId);
  return db.dbView.update({
    where: { id: viewId },
    data: { position },
    select: { id: true, position: true },
  });
}

export async function moveRow(
  workspaceId: string,
  databaseId: string,
  rowId: string,
  input: {
    afterId: string | null;
    propertyUpdate?: { propertyId: string; value: unknown };
  }
): Promise<{ id: string; position: string }> {
  await requireMember(workspaceId, MembershipRole.member);

  const rows = await db.page.findMany({
    where: { workspaceId, databaseId, isArchived: false },
    select: { id: true, position: true, properties: true },
  });

  const targetRow = rows.find((r) => r.id === rowId);
  if (!targetRow) throw new NotFoundError("Row not found");

  let nextPosition: string;
  try {
    nextPosition = computeMovePosition(rows, rowId, input.afterId);
  } catch (err) {
    throw new BadRequestError(err instanceof Error ? err.message : "Invalid row move target");
  }

  let nextTitle: string | undefined;
  let nextProps: Prisma.InputJsonValue | undefined;

  if (input.propertyUpdate) {
    const prop = await db.dbProperty.findFirst({
      where: { id: input.propertyUpdate.propertyId, databaseId },
      select: { id: true, type: true },
    });
    if (!prop) throw new NotFoundError("Property not found");

    const propType = prop.type as PropertyType;
    if (READ_ONLY_PROPERTY_TYPES.has(propType)) {
      throw new BadRequestError("Cannot edit a read-only computed property");
    }

    const coerced = coerceValue(propType, input.propertyUpdate.value);
    if (coerced.type === "title") {
      nextTitle = coerced.value;
    } else {
      const existing =
        targetRow.properties && typeof targetRow.properties === "object"
          ? { ...(targetRow.properties as Record<string, unknown>) }
          : {};
      existing[prop.id] = coerced;
      nextProps = existing as unknown as Prisma.InputJsonValue;
    }
  }

  return db.page.update({
    where: { id: rowId },
    data: {
      position: nextPosition,
      ...(nextTitle !== undefined ? { title: nextTitle } : {}),
      ...(nextProps !== undefined ? { properties: nextProps } : {}),
    },
    select: { id: true, position: true },
  });
}
