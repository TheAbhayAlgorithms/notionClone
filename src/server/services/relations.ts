import { MembershipRole, PageKind, Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import {
  analyzePropertyDependencies,
  computeRollupValue,
  evaluateFormula,
  propertyValueToScalar,
  type FormulaScalar,
} from "@/lib/database-formulas";
import type { PropertyConfig, PropertyType } from "@/lib/database-properties";
import { compareFractionalPositions, computeAppendPosition } from "@/lib/page-tree";
import { BadRequestError, NotFoundError } from "@/server/errors";
import { requireMember } from "@/server/permissions";
import { hydrateDatabaseRow, type DbPropertyDTO, type DbRowDTO } from "@/server/services/databases";

export interface RelatedPageSummary {
  id: string;
  title: string;
  icon: string | null;
}

export interface WorkspaceDatabaseSummary {
  id: string;
  title: string;
  icon: string | null;
  properties: DbPropertyDTO[];
}

export async function listWorkspaceDatabases(
  workspaceId: string
): Promise<WorkspaceDatabaseSummary[]> {
  await requireMember(workspaceId, MembershipRole.guest);

  const dbs = await db.page.findMany({
    where: { workspaceId, kind: PageKind.database, isArchived: false },
    select: {
      id: true,
      title: true,
      icon: true,
      dbProperties: {
        select: {
          id: true,
          databaseId: true,
          name: true,
          type: true,
          config: true,
          position: true,
        },
      },
    },
    orderBy: { createdAt: "asc" },
  });

  return dbs.map((d) => ({
    id: d.id,
    title: d.title,
    icon: d.icon,
    properties: d.dbProperties
      .sort((a, b) => compareFractionalPositions(a.position, b.position))
      .map((p) => ({
        id: p.id,
        databaseId: p.databaseId,
        name: p.name,
        type: p.type as PropertyType,
        config: (p.config && typeof p.config === "object" ? p.config : {}) as PropertyConfig,
        position: p.position,
      })),
  }));
}

export async function searchDatabasePickerRows(
  workspaceId: string,
  targetDatabaseId: string,
  query: string
): Promise<RelatedPageSummary[]> {
  await requireMember(workspaceId, MembershipRole.guest);

  const rows = await db.page.findMany({
    where: {
      workspaceId,
      databaseId: targetDatabaseId,
      isArchived: false,
      ...(query.trim() ? { title: { contains: query.trim(), mode: "insensitive" } } : {}),
    },
    select: { id: true, title: true, icon: true },
    orderBy: { updatedAt: "desc" },
    take: 30,
  });

  return rows;
}

/**
 * Ensures a two-way relation property has a matching reverse `relation` property
 * on the target database, or clears the link if two-way is disabled.
 */
export async function syncTwoWayRelationProperty(
  workspaceId: string,
  sourceDatabaseId: string,
  sourcePropertyId: string,
  sourcePropertyName: string,
  config: PropertyConfig
): Promise<PropertyConfig> {
  const targetDbId = config.relationTargetDatabaseId;
  if (!targetDbId) return config;

  const targetDb = await db.page.findFirst({
    where: { id: targetDbId, workspaceId, kind: PageKind.database, isArchived: false },
    select: { id: true, title: true },
  });
  if (!targetDb) {
    throw new NotFoundError("Target relation database not found");
  }

  if (!config.twoWay) {
    return { ...config, reversePropertyId: null };
  }

  if (config.reversePropertyId) {
    const existingReverse = await db.dbProperty.findFirst({
      where: { id: config.reversePropertyId, databaseId: targetDbId, type: "relation" },
      select: { id: true },
    });
    if (existingReverse) return config;
  }

  const sourceDb = await db.page.findUnique({
    where: { id: sourceDatabaseId },
    select: { title: true },
  });
  const targetProps = await db.dbProperty.findMany({
    where: { databaseId: targetDbId },
    select: { position: true },
  });

  const reverseProp = await db.dbProperty.create({
    data: {
      databaseId: targetDbId,
      name: sourceDb?.title ? `${sourceDb.title} (${sourcePropertyName})` : sourcePropertyName,
      type: "relation",
      config: {
        relationTargetDatabaseId: sourceDatabaseId,
        twoWay: true,
        reversePropertyId: sourcePropertyId,
      } as unknown as Prisma.InputJsonValue,
      position: computeAppendPosition(targetProps),
    },
    select: { id: true },
  });

  const nextConfig: PropertyConfig = {
    ...config,
    reversePropertyId: reverseProp.id,
  };

  await db.dbProperty.update({
    where: { id: sourcePropertyId },
    data: { config: nextConfig as unknown as Prisma.InputJsonValue },
  });

  return nextConfig;
}

/**
 * Batched hydration of `relation`, `rollup`, and `formula` values across all rows
 * in a database (zero N+1 queries).
 */
export async function hydrateAndComputeRows(
  workspaceId: string,
  databaseId: string,
  properties: ReadonlyArray<DbPropertyDTO>,
  rows: DbRowDTO[]
): Promise<{ rows: DbRowDTO[]; relatedPages: Record<string, RelatedPageSummary> }> {
  const relatedPages: Record<string, RelatedPageSummary> = {};
  if (rows.length === 0) {
    return { rows, relatedPages };
  }

  const relationProps = properties.filter((p) => p.type === "relation");
  const relationPropIds = relationProps.map((p) => p.id);
  const rowIds = rows.map((r) => r.id);

  // 1. Batched load of all page_relations for these rows
  const links =
    relationPropIds.length > 0
      ? await db.pageRelation.findMany({
          where: {
            propertyId: { in: relationPropIds },
            fromPageId: { in: rowIds },
          },
          select: { propertyId: true, fromPageId: true, toPageId: true },
        })
      : [];

  // Map: fromPageId -> propertyId -> toPageId[]
  const linkMap = new Map<string, Map<string, string[]>>();
  const allTargetPageIds = new Set<string>();
  for (const link of links) {
    allTargetPageIds.add(link.toPageId);
    let byProp = linkMap.get(link.fromPageId);
    if (!byProp) {
      byProp = new Map();
      linkMap.set(link.fromPageId, byProp);
    }
    const list = byProp.get(link.propertyId) ?? [];
    list.push(link.toPageId);
    byProp.set(link.propertyId, list);
  }

  // 2. Batched load of all target pages + their database properties
  const targetDbIds = Array.from(
    new Set(
      relationProps
        .map((p) => p.config.relationTargetDatabaseId)
        .filter((id): id is string => Boolean(id))
    )
  );

  const [targetPages, targetDbPropsRaw] =
    allTargetPageIds.size > 0
      ? await Promise.all([
          db.page.findMany({
            where: {
              id: { in: Array.from(allTargetPageIds) },
              workspaceId,
              isArchived: false,
            },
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
          targetDbIds.length > 0
            ? db.dbProperty.findMany({
                where: { databaseId: { in: targetDbIds } },
                select: {
                  id: true,
                  databaseId: true,
                  name: true,
                  type: true,
                  config: true,
                  position: true,
                },
              })
            : Promise.resolve([]),
        ])
      : [[], []];

  const targetPropsByDb = new Map<string, DbPropertyDTO[]>();
  for (const p of targetDbPropsRaw) {
    const list = targetPropsByDb.get(p.databaseId) ?? [];
    list.push({
      id: p.id,
      databaseId: p.databaseId,
      name: p.name,
      type: p.type as PropertyType,
      config: (p.config && typeof p.config === "object" ? p.config : {}) as PropertyConfig,
      position: p.position,
    });
    targetPropsByDb.set(p.databaseId, list);
  }

  const hydratedTargetPages = new Map<string, DbRowDTO>();
  for (const tp of targetPages) {
    relatedPages[tp.id] = { id: tp.id, title: tp.title, icon: tp.icon };
    const dbProps = tp.databaseId ? (targetPropsByDb.get(tp.databaseId) ?? []) : [];
    hydratedTargetPages.set(tp.id, hydrateDatabaseRow(tp, tp.databaseId ?? databaseId, dbProps));
  }

  // 3. Evaluate relation, rollup, and formula values in topological order
  const { order } = analyzePropertyDependencies(properties);
  const evalOrder = order.length > 0 ? order : properties;

  for (const row of rows) {
    const rowLinks = linkMap.get(row.id);
    for (const relProp of relationProps) {
      const linkedIds = (rowLinks?.get(relProp.id) ?? []).filter((id) =>
        hydratedTargetPages.has(id)
      );
      row.properties[relProp.id] = { type: "relation", value: linkedIds };
    }

    for (const prop of evalOrder) {
      if (prop.type === "rollup") {
        const relPropId = prop.config.rollupRelationPropertyId;
        const targetPropId = prop.config.rollupTargetPropertyId;
        const fn = prop.config.rollupFunction ?? "count";
        const relVal = relPropId ? row.properties[relPropId] : undefined;
        const linkedIds = relVal?.type === "relation" ? relVal.value : [];
        const targetValues = linkedIds.map((tid) => {
          const targetRow = hydratedTargetPages.get(tid);
          return targetRow && targetPropId ? targetRow.properties[targetPropId] : undefined;
        });
        row.properties[prop.id] = {
          type: "rollup",
          value: computeRollupValue(targetValues, fn),
        };
      } else if (prop.type === "formula") {
        const expr = prop.config.formulaExpression ?? "";
        const propValuesByName = new Map<string, FormulaScalar>();
        for (const p of properties) {
          propValuesByName.set(p.name, propertyValueToScalar(row.properties[p.id]));
        }
        const res = evaluateFormula(expr, propValuesByName);
        row.properties[prop.id] = {
          type: "formula",
          value: res.error ? null : res.value,
        };
      }
    }
  }

  return { rows, relatedPages };
}

/**
 * Materializes computed `rollup` and `formula` values into `pages.properties` JSONB
 * so M8's SQL filter/sort queries work directly over computed columns.
 */
export async function recomputeDatabaseComputedProperties(
  workspaceId: string,
  databaseId: string
): Promise<void> {
  const [rawProps, rawRows] = await Promise.all([
    db.dbProperty.findMany({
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
  ]);

  const properties: DbPropertyDTO[] = rawProps
    .sort((a, b) => compareFractionalPositions(a.position, b.position))
    .map((p) => ({
      id: p.id,
      databaseId: p.databaseId,
      name: p.name,
      type: p.type as PropertyType,
      config: (p.config && typeof p.config === "object" ? p.config : {}) as PropertyConfig,
      position: p.position,
    }));

  const computedProps = properties.filter((p) => p.type === "rollup" || p.type === "formula");
  if (computedProps.length === 0 || rawRows.length === 0) return;

  const hydratedRows = rawRows.map((r) => hydrateDatabaseRow(r, databaseId, properties));
  await hydrateAndComputeRows(workspaceId, databaseId, properties, hydratedRows);

  await db.$transaction(
    rawRows.map((raw, idx) => {
      const computed = hydratedRows[idx]!;
      const prevJson =
        raw.properties && typeof raw.properties === "object"
          ? { ...(raw.properties as Record<string, unknown>) }
          : {};
      for (const cp of computedProps) {
        prevJson[cp.id] = computed.properties[cp.id];
      }
      return db.page.update({
        where: { id: raw.id },
        data: { properties: prevJson as Prisma.InputJsonValue },
      });
    })
  );
}

/**
 * Updates `page_relations` for a row's relation property (and reverse property if two-way),
 * then recomputes dependent rollups and formulas in both databases.
 */
export async function setRowRelations(
  workspaceId: string,
  databaseId: string,
  rowId: string,
  propertyId: string,
  targetPageIds: string[]
): Promise<{ linkedIds: string[] }> {
  await requireMember(workspaceId, MembershipRole.member);

  const [row, prop] = await Promise.all([
    db.page.findFirst({
      where: { id: rowId, workspaceId, databaseId, isArchived: false },
      select: { id: true },
    }),
    db.dbProperty.findFirst({
      where: { id: propertyId, databaseId, type: "relation" },
      select: { id: true, config: true },
    }),
  ]);
  if (!row) throw new NotFoundError("Row not found");
  if (!prop) throw new NotFoundError("Relation property not found");

  const config = (
    prop.config && typeof prop.config === "object" ? prop.config : {}
  ) as PropertyConfig;
  const targetDbId = config.relationTargetDatabaseId;
  if (!targetDbId) {
    throw new BadRequestError("Relation property has no target database configured");
  }

  const uniqueTargetIds = Array.from(new Set(targetPageIds));
  if (uniqueTargetIds.length > 0) {
    const validTargets = await db.page.findMany({
      where: {
        id: { in: uniqueTargetIds },
        workspaceId,
        databaseId: targetDbId,
        isArchived: false,
      },
      select: { id: true },
    });
    if (validTargets.length !== uniqueTargetIds.length) {
      throw new BadRequestError("One or more target rows do not belong to the target database");
    }
  }

  const existingReverse =
    config.twoWay && config.reversePropertyId
      ? await db.dbProperty.findFirst({
          where: { id: config.reversePropertyId, databaseId: targetDbId, type: "relation" },
          select: { id: true },
        })
      : null;

  await db.$transaction(async (tx) => {
    await tx.pageRelation.deleteMany({
      where: { propertyId, fromPageId: rowId },
    });
    if (uniqueTargetIds.length > 0) {
      await tx.pageRelation.createMany({
        data: uniqueTargetIds.map((toPageId) => ({
          propertyId,
          fromPageId: rowId,
          toPageId,
        })),
        skipDuplicates: true,
      });
    }

    if (existingReverse) {
      await tx.pageRelation.deleteMany({
        where: { propertyId: existingReverse.id, toPageId: rowId },
      });
      if (uniqueTargetIds.length > 0) {
        await tx.pageRelation.createMany({
          data: uniqueTargetIds.map((fromPageId) => ({
            propertyId: existingReverse.id,
            fromPageId,
            toPageId: rowId,
          })),
          skipDuplicates: true,
        });
      }
    }
  });

  await recomputeDatabaseComputedProperties(workspaceId, databaseId);
  if (targetDbId !== databaseId) {
    await recomputeDatabaseComputedProperties(workspaceId, targetDbId);
  }

  return { linkedIds: uniqueTargetIds };
}
