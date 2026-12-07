# Performance & Database Query Review (`EXPLAIN`)

## Code-Splitting & Bundle Strategy

- `BlockEditor` (TipTap + Yjs + lowlight) is dynamically imported via `next/dynamic` (`ssr: false`) in `src/components/workspace/page-editor-shell.tsx`.
- Secondary database views (`BoardView`, `CalendarView`, `GalleryView`, `ListView`, `TimelineView`) are dynamically imported in `src/components/database/database-core-view.tsx` so initial database page loads only bundle `TableView`.

## Five Slowest Queries & Index Strategy

1. **Database Row Filter & Sort over JSONB** (`src/lib/database-filters.ts`)
   - Query: `SELECT ... FROM pages WHERE workspace_id = $1 AND database_id = $2 AND is_archived = false AND properties @> ... ORDER BY position ASC, id ASC LIMIT $3`
   - Index: `@@index([workspaceId, databaseId, isArchived, position, id])` + `@@index([properties], type: Gin)` on `pages`.
   - `EXPLAIN`: Uses `Index Scan` on `(workspace_id, database_id, is_archived, position, id)` or `Bitmap Index Scan` on `pages_properties_idx` for large JSONB containment filters.

2. **Workspace Full-Text Search** (`src/server/services/search.ts`)
   - Query: `SELECT id, title, ts_rank(search_tsv, websearch_to_tsquery('english', $1)) FROM pages WHERE workspace_id = $2 AND is_archived = false AND search_tsv @@ websearch_to_tsquery('english', $1)`
   - Index: `@@index([searchTsv], type: Gin)` on `pages`.
   - `EXPLAIN`: Uses `Bitmap Index Scan` on `pages_search_tsv_idx` (GIN).

3. **Sidebar Tree Lazy Children Load** (`src/server/services/pages.ts`)
   - Query: `SELECT ... FROM pages WHERE workspace_id = $1 AND parent_id IS NOT DISTINCT FROM $2 AND is_archived = false ORDER BY position ASC`
   - Index: `@@index([workspaceId, parentId, position])` on `pages`.
   - `EXPLAIN`: Single `Index Scan` without in-memory sort.

4. **Page Version History List** (`src/server/services/versions.ts`)
   - Query: `SELECT id, page_id, reason, created_by, created_at FROM page_versions WHERE page_id = $1 ORDER BY created_at DESC`
   - Index: `@@index([pageId, createdAt])` on `page_versions`.
   - `EXPLAIN`: `Index Scan Backward` on `page_versions_page_id_created_at_idx`.

5. **Block Retrieval & Ordered Rendering** (`src/server/services/blocks.ts`)
   - Query: `SELECT id, type, content, position FROM blocks WHERE page_id = $1 ORDER BY parent_block_id, position`
   - Index: `@@index([pageId, parentBlockId, position])` on `blocks`.
   - `EXPLAIN`: `Index Scan` on `blocks_page_id_parent_block_id_position_idx`.
