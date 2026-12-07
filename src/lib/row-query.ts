"use client";

import * as React from "react";
import { SELECT_COLORS, type PropertyType, type SelectOption } from "@/lib/database-properties";
import type { DbViewConfig, DbViewDTO, DbViewType } from "@/lib/database-views";
import { cacheDatabase, getCachedDatabase } from "@/lib/offline/sync-queue";
import type {
  DatabaseDetailDTO,
  DbMemberDTO,
  DbPropertyDTO,
  DbRowDTO,
} from "@/server/services/databases";
import type { RelatedPageSummary } from "@/server/services/relations";

export interface RowQueryClient {
  workspaceId: string;
  databaseId: string;
  database: DatabaseDetailDTO | null;
  loading: boolean;
  properties: DbPropertyDTO[];
  rows: DbRowDTO[];
  views: DbViewDTO[];
  members: DbMemberDTO[];
  relatedPages: Record<string, RelatedPageSummary>;
  activeView: DbViewDTO | null;
  canEditView: boolean;
  hasUnsavedChanges: boolean;
  queryLoading: boolean;
  totalCount: number;
  nextCursor: string | null;
  setActiveViewId: (viewId: string) => void;
  reloadDatabase: () => Promise<void>;
  loadMoreRows: () => Promise<void>;
  resetViewChanges: (viewId: string) => void;
  saveViewChanges: (viewId: string) => Promise<void>;
  addView: (type: DbViewType, name?: string) => Promise<DbViewDTO | null>;
  renameView: (viewId: string, name: string) => Promise<void>;
  duplicateView: (viewId: string) => Promise<void>;
  deleteView: (viewId: string) => Promise<void>;
  reorderView: (viewId: string, afterId: string | null) => Promise<void>;
  updateViewConfig: (viewId: string, patch: Partial<DbViewConfig>) => Promise<void>;
  createRow: (input?: {
    title?: string;
    properties?: Record<string, unknown>;
  }) => Promise<DbRowDTO | null>;
  updateRowProperty: (rowId: string, propertyId: string, nextValue: unknown) => Promise<void>;
  setRowRelations: (rowId: string, propertyId: string, targetPageIds: string[]) => Promise<void>;
  moveRow: (
    rowId: string,
    afterId: string | null,
    propertyUpdate?: { propertyId: string; value: unknown }
  ) => Promise<void>;
  deleteRow: (rowId: string) => Promise<void>;
  addProperty: (name: string, type: PropertyType) => Promise<void>;
  reorderProperty: (propertyId: string, afterId: string | null) => Promise<void>;
  createSelectOption: (propertyId: string, name: string) => Promise<SelectOption | null>;
}

const DEFAULT_VIEW_NAMES: Record<DbViewType, string> = {
  table: "Table",
  board: "Board",
  calendar: "Calendar",
  gallery: "Gallery",
  list: "List",
  timeline: "Timeline",
};

/**
 * Single RowQuery layer shared by all database views.
 * Views read state and invoke mutations through this hook rather than fetching directly.
 */
export function useRowQuery(
  workspaceId: string,
  databaseId: string,
  initialDatabase?: DatabaseDetailDTO
): RowQueryClient {
  const [database, setDatabase] = React.useState<DatabaseDetailDTO | null>(initialDatabase ?? null);
  const [loading, setLoading] = React.useState(!initialDatabase);
  const [activeViewId, setActiveViewId] = React.useState<string | null>(
    initialDatabase?.views[0]?.id ?? null
  );
  const [draftConfigs, setDraftConfigs] = React.useState<Record<string, Partial<DbViewConfig>>>({});
  const [queriedRows, setQueriedRows] = React.useState<DbRowDTO[] | null>(null);
  const [totalCount, setTotalCount] = React.useState<number>(initialDatabase?.rows.length ?? 0);
  const [nextCursor, setNextCursor] = React.useState<string | null>(null);
  const [queryLoading, setQueryLoading] = React.useState(false);
  const lastLocalMutationAtRef = React.useRef<number>(0);

  const canEditView = database ? database.currentUserRole !== "guest" : true;

  const reloadDatabase = React.useCallback(async () => {
    lastLocalMutationAtRef.current = Date.now();
    const res = await fetch(`/api/workspaces/${workspaceId}/databases/${databaseId}`);
    if (res.ok) {
      const data = (await res.json()) as { database: DatabaseDetailDTO };
      setDatabase(data.database);
      setActiveViewId((prev) => {
        if (prev && data.database.views.some((v) => v.id === prev)) return prev;
        return data.database.views[0]?.id ?? null;
      });
    }
    setLoading(false);
  }, [workspaceId, databaseId]);

  React.useEffect(() => {
    if (initialDatabase) return;
    let cancelled = false;
    void fetch(`/api/workspaces/${workspaceId}/databases/${databaseId}`)
      .then(async (res) => {
        if (!res.ok || cancelled) return;
        const data = (await res.json()) as { database: DatabaseDetailDTO };
        if (!cancelled) {
          setDatabase(data.database);
          setActiveViewId((prev) => prev ?? data.database.views[0]?.id ?? null);
          void cacheDatabase(databaseId, data.database);
        }
      })
      .catch(async () => {
        const cached = await getCachedDatabase<DatabaseDetailDTO>(databaseId);
        if (!cancelled && cached) {
          setDatabase(cached);
          setActiveViewId((prev) => prev ?? cached.views[0]?.id ?? null);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [initialDatabase, workspaceId, databaseId]);

  const views = React.useMemo(() => database?.views ?? [], [database?.views]);
  const rawActiveView = React.useMemo(
    () => views.find((v) => v.id === activeViewId) ?? views[0] ?? null,
    [views, activeViewId]
  );

  const activeView = React.useMemo(() => {
    if (!rawActiveView) return null;
    const draft = draftConfigs[rawActiveView.id];
    if (!draft) return rawActiveView;
    return {
      ...rawActiveView,
      config: { ...rawActiveView.config, ...draft },
    };
  }, [rawActiveView, draftConfigs]);

  const hasUnsavedChanges = Boolean(
    rawActiveView &&
    draftConfigs[rawActiveView.id] &&
    Object.keys(draftConfigs[rawActiveView.id] ?? {}).length > 0
  );

  const hasActiveServerQuery = React.useCallback((cfg: DbViewConfig | undefined): boolean => {
    if (!cfg) return false;
    const hasFilters = Boolean(cfg.filters && cfg.filters.items.length > 0);
    const hasSorts = Boolean(cfg.sorts && cfg.sorts.length > 0);
    const hasSearch = Boolean(cfg.search && cfg.search.trim().length > 0);
    return hasFilters || hasSorts || hasSearch;
  }, []);

  const runServerQuery = React.useCallback(
    async (cfg: DbViewConfig, cursor?: string | null, append = false) => {
      setQueryLoading(true);
      try {
        const res = await fetch(`/api/workspaces/${workspaceId}/databases/${databaseId}/query`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            filters: cfg.filters,
            sorts: cfg.sorts,
            search: cfg.search,
            cursor: cursor ?? null,
            limit: 500,
          }),
        });
        if (!res.ok) return;
        const data = (await res.json()) as {
          rows: DbRowDTO[];
          totalCount: number;
          nextCursor: string | null;
        };
        setQueriedRows((prev) => (append && prev ? [...prev, ...data.rows] : data.rows));
        setTotalCount(data.totalCount);
        setNextCursor(data.nextCursor);
      } finally {
        setQueryLoading(false);
      }
    },
    [workspaceId, databaseId]
  );

  const isServerQueryActive = Boolean(activeView && hasActiveServerQuery(activeView.config));

  React.useEffect(() => {
    if (!database || !activeView || !isServerQueryActive) return;
    let cancelled = false;
    void fetch(`/api/workspaces/${workspaceId}/databases/${databaseId}/query`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        filters: activeView.config.filters,
        sorts: activeView.config.sorts,
        search: activeView.config.search,
        cursor: null,
        limit: 500,
      }),
    })
      .then(async (res) => {
        if (!res.ok || cancelled) return;
        const data = (await res.json()) as {
          rows: DbRowDTO[];
          totalCount: number;
          nextCursor: string | null;
        };
        if (!cancelled) {
          setQueriedRows(data.rows);
          setTotalCount(data.totalCount);
          setNextCursor(data.nextCursor);
        }
      })
      .finally(() => {
        if (!cancelled) setQueryLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [database, activeView, isServerQueryActive, workspaceId, databaseId]);

  const loadMoreRows = React.useCallback(async () => {
    if (!activeView || !nextCursor) return;
    await runServerQuery(activeView.config, nextCursor, true);
  }, [activeView, nextCursor, runServerQuery]);

  const addView = React.useCallback(
    async (type: DbViewType, name?: string): Promise<DbViewDTO | null> => {
      const res = await fetch(`/api/workspaces/${workspaceId}/databases/${databaseId}/views`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: name ?? DEFAULT_VIEW_NAMES[type], type }),
      });
      if (!res.ok) return null;
      const data = (await res.json()) as { view: DbViewDTO };
      await reloadDatabase();
      setActiveViewId(data.view.id);
      return data.view;
    },
    [workspaceId, databaseId, reloadDatabase]
  );

  const renameView = React.useCallback(
    async (viewId: string, name: string) => {
      const res = await fetch(
        `/api/workspaces/${workspaceId}/databases/${databaseId}/views/${viewId}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name }),
        }
      );
      if (res.ok) await reloadDatabase();
    },
    [workspaceId, databaseId, reloadDatabase]
  );

  const duplicateView = React.useCallback(
    async (viewId: string) => {
      const res = await fetch(
        `/api/workspaces/${workspaceId}/databases/${databaseId}/views/${viewId}/duplicate`,
        { method: "POST" }
      );
      if (res.ok) {
        const data = (await res.json()) as { view: DbViewDTO };
        await reloadDatabase();
        setActiveViewId(data.view.id);
      }
    },
    [workspaceId, databaseId, reloadDatabase]
  );

  const deleteView = React.useCallback(
    async (viewId: string) => {
      const res = await fetch(
        `/api/workspaces/${workspaceId}/databases/${databaseId}/views/${viewId}`,
        { method: "DELETE" }
      );
      if (res.ok) {
        await reloadDatabase();
      }
    },
    [workspaceId, databaseId, reloadDatabase]
  );

  const reorderView = React.useCallback(
    async (viewId: string, afterId: string | null) => {
      const res = await fetch(
        `/api/workspaces/${workspaceId}/databases/${databaseId}/views/${viewId}/reorder`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ afterId }),
        }
      );
      if (res.ok) await reloadDatabase();
    },
    [workspaceId, databaseId, reloadDatabase]
  );

  const updateViewConfig = React.useCallback(
    async (viewId: string, patch: Partial<DbViewConfig>) => {
      if (!canEditView) {
        setDraftConfigs((prev) => ({
          ...prev,
          [viewId]: { ...(prev[viewId] ?? {}), ...patch },
        }));
        return;
      }

      setDatabase((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          views: prev.views.map((v) =>
            v.id === viewId ? { ...v, config: { ...v.config, ...patch } } : v
          ),
        };
      });

      await fetch(`/api/workspaces/${workspaceId}/databases/${databaseId}/views/${viewId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ config: patch }),
      });
    },
    [workspaceId, databaseId, canEditView]
  );

  const resetViewChanges = React.useCallback((viewId: string) => {
    setDraftConfigs((prev) => {
      const next = { ...prev };
      delete next[viewId];
      return next;
    });
  }, []);

  const saveViewChanges = React.useCallback(
    async (viewId: string) => {
      const draft = draftConfigs[viewId];
      if (!draft || !canEditView) return;
      await updateViewConfig(viewId, draft);
      resetViewChanges(viewId);
    },
    [draftConfigs, canEditView, updateViewConfig, resetViewChanges]
  );

  const createRow = React.useCallback(
    async (input?: {
      title?: string;
      properties?: Record<string, unknown>;
    }): Promise<DbRowDTO | null> => {
      const res = await fetch(`/api/workspaces/${workspaceId}/databases/${databaseId}/rows`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: input?.title ?? "Untitled",
          ...(input?.properties ? { properties: input.properties } : {}),
        }),
      });
      if (!res.ok) return null;
      const data = (await res.json()) as { row: DbRowDTO };
      await reloadDatabase();
      return data.row;
    },
    [workspaceId, databaseId, reloadDatabase]
  );

  const broadcastDbUpdate = React.useCallback(() => {
    if (typeof window !== "undefined") {
      window.dispatchEvent(
        new CustomEvent("db-rows-updated", {
          detail: { workspaceId, sourceDatabaseId: databaseId },
        })
      );
    }
  }, [workspaceId, databaseId]);

  React.useEffect(() => {
    const handler = (e: Event) => {
      const detail = (e as CustomEvent<{ workspaceId?: string; sourceDatabaseId?: string }>).detail;
      if (detail?.workspaceId === workspaceId && detail?.sourceDatabaseId !== databaseId) {
        void reloadDatabase();
      }
    };
    window.addEventListener("db-rows-updated", handler);

    let es: EventSource | null = null;
    if (typeof EventSource !== "undefined") {
      es = new EventSource(`/api/workspaces/${workspaceId}/databases/${databaseId}/events`);
      es.onmessage = () => {
        if (Date.now() - lastLocalMutationAtRef.current < 1500) return;
        void reloadDatabase();
      };
    }

    return () => {
      window.removeEventListener("db-rows-updated", handler);
      es?.close();
    };
  }, [workspaceId, databaseId, reloadDatabase]);

  const updateRowProperty = React.useCallback(
    async (rowId: string, propertyId: string, nextValue: unknown) => {
      const res = await fetch(
        `/api/workspaces/${workspaceId}/databases/${databaseId}/rows/${rowId}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ propertyId, value: nextValue }),
        }
      );
      if (res.ok) {
        await reloadDatabase();
        broadcastDbUpdate();
      }
    },
    [workspaceId, databaseId, reloadDatabase, broadcastDbUpdate]
  );

  const setRowRelations = React.useCallback(
    async (rowId: string, propertyId: string, targetPageIds: string[]) => {
      const res = await fetch(
        `/api/workspaces/${workspaceId}/databases/${databaseId}/rows/${rowId}/relations`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ propertyId, targetPageIds }),
        }
      );
      if (res.ok) {
        await reloadDatabase();
        broadcastDbUpdate();
      }
    },
    [workspaceId, databaseId, reloadDatabase, broadcastDbUpdate]
  );

  const moveRow = React.useCallback(
    async (
      rowId: string,
      afterId: string | null,
      propertyUpdate?: { propertyId: string; value: unknown }
    ) => {
      const res = await fetch(
        `/api/workspaces/${workspaceId}/databases/${databaseId}/rows/${rowId}/move`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ afterId, propertyUpdate }),
        }
      );
      if (res.ok) await reloadDatabase();
    },
    [workspaceId, databaseId, reloadDatabase]
  );

  const deleteRow = React.useCallback(
    async (rowId: string) => {
      const res = await fetch(
        `/api/workspaces/${workspaceId}/databases/${databaseId}/rows/${rowId}`,
        { method: "DELETE" }
      );
      if (res.ok) {
        await reloadDatabase();
        if (typeof window !== "undefined") {
          window.dispatchEvent(
            new CustomEvent("notion-undo-toast", {
              detail: {
                message: "Moved row to Trash",
                onUndo: async () => {
                  const restoreRes = await fetch(
                    `/api/workspaces/${workspaceId}/pages/${rowId}/restore`,
                    { method: "POST" }
                  );
                  if (restoreRes.ok) await reloadDatabase();
                },
              },
            })
          );
        }
      }
    },
    [workspaceId, databaseId, reloadDatabase]
  );

  const addProperty = React.useCallback(
    async (name: string, type: PropertyType) => {
      const res = await fetch(`/api/workspaces/${workspaceId}/databases/${databaseId}/properties`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, type }),
      });
      if (res.ok) await reloadDatabase();
    },
    [workspaceId, databaseId, reloadDatabase]
  );

  const reorderProperty = React.useCallback(
    async (propertyId: string, afterId: string | null) => {
      const res = await fetch(
        `/api/workspaces/${workspaceId}/databases/${databaseId}/properties/${propertyId}/reorder`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ afterId }),
        }
      );
      if (res.ok) await reloadDatabase();
    },
    [workspaceId, databaseId, reloadDatabase]
  );

  const createSelectOption = React.useCallback(
    async (propertyId: string, name: string): Promise<SelectOption | null> => {
      const prop = database?.properties.find((p) => p.id === propertyId);
      if (!prop) return null;
      const existing = prop.config.options ?? [];
      const color = SELECT_COLORS[existing.length % SELECT_COLORS.length]?.id ?? "gray";
      const created: SelectOption = { id: crypto.randomUUID(), name, color };

      const res = await fetch(
        `/api/workspaces/${workspaceId}/databases/${databaseId}/properties/${propertyId}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ config: { ...prop.config, options: [...existing, created] } }),
        }
      );
      if (!res.ok) return null;
      await reloadDatabase();
      return created;
    },
    [workspaceId, databaseId, database?.properties, reloadDatabase]
  );

  return {
    workspaceId,
    databaseId,
    database,
    loading,
    properties: database?.properties ?? [],
    rows: isServerQueryActive ? (queriedRows ?? database?.rows ?? []) : (database?.rows ?? []),
    views,
    members: database?.members ?? [],
    relatedPages: database?.relatedPages ?? {},
    activeView,
    canEditView,
    hasUnsavedChanges,
    queryLoading,
    totalCount: isServerQueryActive ? totalCount : (database?.rows.length ?? 0),
    nextCursor: isServerQueryActive ? nextCursor : null,
    setActiveViewId,
    reloadDatabase,
    loadMoreRows,
    resetViewChanges,
    saveViewChanges,
    addView,
    renameView,
    duplicateView,
    deleteView,
    reorderView,
    updateViewConfig,
    createRow,
    updateRowProperty,
    setRowRelations,
    moveRow,
    deleteRow,
    addProperty,
    reorderProperty,
    createSelectOption,
  };
}
