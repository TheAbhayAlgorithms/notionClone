import { MembershipRole } from "@prisma/client";
import { db } from "@/lib/db";
import {
  extractPlainTextFromBlocks,
  extractPlainTextFromProperties,
  type SearchBreadcrumbItem,
  type SearchHit,
  type SearchProvider,
  type SearchQuery,
} from "@/lib/search-provider";
import { requireMember } from "@/server/permissions";
import { reindexPageEmbeddings } from "@/server/services/ai";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function escapeLike(raw: string): string {
  return raw.replace(/[\\%_]/g, (ch) => `\\${ch}`);
}

interface RawSearchRow {
  id: string;
  title: string;
  icon: string | null;
  kind: "page" | "database";
  databaseId: string | null;
  parentId: string | null;
  createdBy: string | null;
  updatedAt: Date | string;
  snippet: string | null;
  score: number;
}

export class PostgresSearchProvider implements SearchProvider {
  readonly name = "postgres";

  async indexPage(pageId: string): Promise<void> {
    if (!UUID_REGEX.test(pageId)) return;

    const page = await db.page.findUnique({
      where: { id: pageId },
      select: {
        id: true,
        workspaceId: true,
        title: true,
        properties: true,
        blocks: { select: { content: true } },
      },
    });
    if (!page) return;

    const contentText = extractPlainTextFromBlocks(page.blocks);
    const propsText = extractPlainTextFromProperties(page.properties);

    await db.$executeRawUnsafe(
      `
      UPDATE pages
      SET search_tsv =
        setweight(to_tsvector('english', coalesce($1, '')), 'A') ||
        setweight(to_tsvector('english', coalesce($2, '')), 'B') ||
        setweight(to_tsvector('english', coalesce($3, '')), 'C')
      WHERE id = $4::uuid
      `,
      page.title,
      contentText,
      propsText,
      page.id
    );

    void reindexPageEmbeddings(
      page.workspaceId,
      page.id,
      [page.title, contentText, propsText].filter(Boolean).join("\n")
    ).catch(() => {});
  }

  async search(input: SearchQuery): Promise<SearchHit[]> {
    const trimmed = input.query.trim();
    const limit = Math.min(Math.max(input.limit ?? 25, 1), 100);
    const params: unknown[] = [input.workspaceId, input.userId];
    const addParam = (v: unknown) => {
      params.push(v);
      return `$${params.length}`;
    };

    const wsParam = "$1";
    const userParam = "$2";

    // Permission check: workspace scoped + respect explicit page_permissions restrictions
    const whereClauses: string[] = [
      `p.workspace_id = ${wsParam}::uuid`,
      `p.is_archived = false`,
      `(
        NOT EXISTS (SELECT 1 FROM page_permissions pp_any WHERE pp_any.page_id = p.id)
        OR EXISTS (SELECT 1 FROM page_permissions pp_me WHERE pp_me.page_id = p.id AND pp_me.user_id = ${userParam}::uuid)
        OR p.created_by = ${userParam}::uuid
      )`,
    ];

    const f = input.filters;
    if (f?.createdBy && UUID_REGEX.test(f.createdBy)) {
      const pCreatedBy = addParam(f.createdBy);
      whereClauses.push(`p.created_by = ${pCreatedBy}::uuid`);
    }
    if (f?.dateFrom) {
      const pFrom = addParam(f.dateFrom.slice(0, 10));
      whereClauses.push(`p.updated_at >= ${pFrom}::date`);
    }
    if (f?.dateTo) {
      const pTo = addParam(f.dateTo.slice(0, 10));
      whereClauses.push(`p.updated_at < (${pTo}::date + INTERVAL '1 day')`);
    }
    if (f?.inPageId && UUID_REGEX.test(f.inPageId)) {
      const pIn = addParam(f.inPageId);
      whereClauses.push(`(p.parent_id = ${pIn}::uuid OR p.database_id = ${pIn}::uuid)`);
    }
    if (f?.kind === "page") {
      whereClauses.push(`p.kind = 'page' AND p.database_id IS NULL`);
    } else if (f?.kind === "database") {
      whereClauses.push(`p.kind = 'database'`);
    } else if (f?.kind === "row") {
      whereClauses.push(`p.database_id IS NOT NULL`);
    }

    let orderExpr = `p.updated_at DESC`;
    let snippetExpr = `LEFT(coalesce(p.title, ''), 120)`;
    let scoreExpr = `0::float8`;

    if (trimmed) {
      const qExact = addParam(trimmed);
      const qPrefix = addParam(`${escapeLike(trimmed)}%`);
      const qContains = addParam(`%${escapeLike(trimmed)}%`);

      whereClauses.push(`(
        p.title ILIKE ${qContains} ESCAPE '\\'
        OR p.search_tsv @@ websearch_to_tsquery('english', ${qExact})
        OR similarity(p.title, ${qExact}) > 0.2
        OR EXISTS (
          SELECT 1 FROM blocks b
          WHERE b.page_id = p.id AND b.content::text ILIKE ${qContains} ESCAPE '\\'
        )
        OR p.properties::text ILIKE ${qContains} ESCAPE '\\'
      )`);

      const titleTierExpr = `
        CASE
          WHEN LOWER(p.title) = LOWER(${qExact}) THEN 3
          WHEN p.title ILIKE ${qPrefix} ESCAPE '\\' THEN 2
          WHEN p.title ILIKE ${qContains} ESCAPE '\\' THEN 1
          ELSE 0
        END
      `;
      const rankExpr = `
        GREATEST(
          coalesce(ts_rank(p.search_tsv, websearch_to_tsquery('english', ${qExact})), 0),
          coalesce(similarity(p.title, ${qExact}), 0)
        )
      `;
      scoreExpr = `(${titleTierExpr} * 1000 + ${rankExpr})::float8`;
      orderExpr = `${titleTierExpr} DESC, p.updated_at DESC, ${rankExpr} DESC`;

      snippetExpr = `
        coalesce(
          nullif(
            ts_headline(
              'english',
              coalesce(p.title, '') || ' ' || coalesce((
                SELECT string_agg(b.content::text, ' ')
                FROM blocks b
                WHERE b.page_id = p.id
              ), ''),
              websearch_to_tsquery('english', ${qExact}),
              'StartSel=<mark>, StopSel=</mark>, MaxFragments=1, MaxWords=18'
            ),
            ''
          ),
          LEFT(p.title, 120)
        )
      `;
    }

    const limitParam = addParam(limit);
    const sql = `
      SELECT
        p.id,
        p.title,
        p.icon,
        p.kind,
        p.database_id AS "databaseId",
        p.parent_id AS "parentId",
        p.created_by AS "createdBy",
        p.updated_at AS "updatedAt",
        ${snippetExpr} AS "snippet",
        ${scoreExpr} AS "score"
      FROM pages p
      WHERE ${whereClauses.join(" AND ")}
      ORDER BY ${orderExpr}
      LIMIT ${limitParam}::int
    `.trim();

    const rows = await db.$queryRawUnsafe<RawSearchRow[]>(sql, ...params);
    if (rows.length === 0) return [];

    // Batched breadcrumb + clean snippet lookup (2 small queries for <= limit hits)
    const hitIds = rows.map((r) => r.id);
    const [allPages, hitBlocks] = await Promise.all([
      db.page.findMany({
        where: { workspaceId: input.workspaceId, isArchived: false },
        select: { id: true, title: true, icon: true, parentId: true, databaseId: true },
      }),
      trimmed
        ? db.block.findMany({
            where: { pageId: { in: hitIds } },
            select: { pageId: true, content: true },
          })
        : Promise.resolve([]),
    ]);
    const pageMap = new Map(allPages.map((p) => [p.id, p]));
    const blocksByPage = new Map<string, Array<{ content: unknown }>>();
    for (const b of hitBlocks) {
      const list = blocksByPage.get(b.pageId) ?? [];
      list.push({ content: b.content });
      blocksByPage.set(b.pageId, list);
    }

    const highlightText = (text: string, q: string): string => {
      if (!q) return text.slice(0, 120);
      const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const regex = new RegExp(`(${escaped})`, "ig");
      const matchIdx = text.toLowerCase().indexOf(q.toLowerCase());
      const start = matchIdx > 40 ? matchIdx - 40 : 0;
      const excerpt = text.slice(start, start + 140);
      return (start > 0 ? "..." : "") + excerpt.replace(regex, "<mark>$1</mark>");
    };

    const buildBreadcrumb = (row: RawSearchRow): SearchBreadcrumbItem[] => {
      const chain: SearchBreadcrumbItem[] = [];
      let cursorId = row.databaseId ?? row.parentId;
      const seen = new Set<string>([row.id]);
      while (cursorId && !seen.has(cursorId)) {
        seen.add(cursorId);
        const parent = pageMap.get(cursorId);
        if (!parent) break;
        chain.unshift({ id: parent.id, title: parent.title, icon: parent.icon });
        cursorId = parent.databaseId ?? parent.parentId;
      }
      return chain;
    };

    return rows.map((r) => {
      const plainBody = extractPlainTextFromBlocks(blocksByPage.get(r.id) ?? []);
      const cleanSnippet = trimmed
        ? plainBody
          ? highlightText(plainBody, trimmed)
          : highlightText(r.title, trimmed)
        : (r.snippet ?? r.title);
      return {
        id: r.id,
        title: r.title,
        icon: r.icon,
        kind: r.kind,
        databaseId: r.databaseId,
        breadcrumb: buildBreadcrumb(r),
        snippet: cleanSnippet,
        updatedAt: r.updatedAt instanceof Date ? r.updatedAt.toISOString() : String(r.updatedAt),
        createdBy: r.createdBy,
        score: Number(r.score ?? 0),
      };
    });
  }
}

export const searchProvider: SearchProvider = new PostgresSearchProvider();

export async function indexPageForSearch(pageId: string): Promise<void> {
  await searchProvider.indexPage(pageId);
}

export async function searchWorkspace(
  workspaceId: string,
  input: Omit<SearchQuery, "workspaceId" | "userId">
): Promise<SearchHit[]> {
  const actor = await requireMember(workspaceId, MembershipRole.guest);
  return searchProvider.search({
    ...input,
    workspaceId,
    userId: actor.userId,
  });
}
