import { MembershipRole, PageKind } from "@prisma/client";
import { db } from "@/lib/db";
import type { FilterGroup, SortRule } from "@/lib/database-filters";
import type { PropertyConfig, PropertyType } from "@/lib/database-properties";
import { compareFractionalPositions } from "@/lib/page-tree";
import { buildDatabaseRowsQuery, encodeQueryCursor } from "@/server/db/database-query-builder";
import { NotFoundError } from "@/server/errors";
import { requireMember } from "@/server/permissions";
import {
  hydrateDatabaseRow,
  type DbPropertyDTO,
  type DbRowDTO,
  type RawDatabaseRowRecord,
} from "@/server/services/databases";
import { hydrateAndComputeRows } from "@/server/services/relations";

export interface QueryDatabaseRowsInput {
  filters?: FilterGroup;
  sorts?: SortRule[];
  search?: string;
  cursor?: string | null;
  limit?: number;
}

export interface QueryDatabaseRowsResult {
  rows: DbRowDTO[];
  totalCount: number;
  nextCursor: string | null;
}

/**
 * Executes a parameterized server-side filter, sort, search, and cursor-paginated query
 * over a database's rows after verifying workspace membership.
 */
export async function queryDatabaseRows(
  workspaceId: string,
  databaseId: string,
  input: QueryDatabaseRowsInput,
  actorUserId?: string
): Promise<QueryDatabaseRowsResult> {
  const currentUserId = actorUserId
    ? actorUserId
    : (await requireMember(workspaceId, MembershipRole.guest)).userId;

  const database = await db.page.findFirst({
    where: { id: databaseId, workspaceId, kind: PageKind.database, isArchived: false },
    select: { id: true },
  });
  if (!database) {
    throw new NotFoundError("Database not found");
  }

  const rawProps = await db.dbProperty.findMany({
    where: { databaseId },
    select: { id: true, databaseId: true, name: true, type: true, config: true, position: true },
  });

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

  const built = buildDatabaseRowsQuery({
    workspaceId,
    databaseId,
    currentUserId,
    properties,
    filters: input.filters,
    sorts: input.sorts,
    search: input.search,
    cursor: input.cursor,
    limit: input.limit,
  });

  const [countResult, rawRows] = await Promise.all([
    db.$queryRawUnsafe<Array<{ total: number }>>(built.countSql, ...built.countParams),
    db.$queryRawUnsafe<RawDatabaseRowRecord[]>(built.sql, ...built.params),
  ]);

  const totalCount = Number(countResult[0]?.total ?? 0);
  const hasMore = rawRows.length > built.limit;
  const pageRows = hasMore ? rawRows.slice(0, built.limit) : rawRows;
  const nextCursor = hasMore ? encodeQueryCursor(built.offset + built.limit) : null;

  const baseRows = pageRows.map((r) => hydrateDatabaseRow(r, databaseId, properties));
  const { rows } = await hydrateAndComputeRows(workspaceId, databaseId, properties, baseRows);

  return {
    rows,
    totalCount,
    nextCursor,
  };
}
