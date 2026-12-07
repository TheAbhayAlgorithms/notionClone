"use client";

import * as React from "react";
import { usePathname, useRouter } from "next/navigation";
import { UndoToast, type UndoToastItem } from "@/components/workspace/undo-toast";
import { cachePageTree, enqueueOfflineMutation } from "@/lib/offline/sync-queue";
import { computeMovePosition, wouldCreateCycle } from "@/lib/page-tree";
import type { PageTreeNode, TrashPageItem } from "@/server/services/pages";

const ROOT_KEY = "root";

function parentKey(parentId: string | null): string {
  return parentId ?? ROOT_KEY;
}

interface WorkspacePagesContextValue {
  workspaceId: string;
  childrenByParent: Record<string, PageTreeNode[]>;
  expandedIds: Set<string>;
  loadingParentIds: Set<string>;
  favorites: PageTreeNode[];
  recent: PageTreeNode[];
  trash: TrashPageItem[];
  trashLoaded: boolean;
  error: string | null;
  clearError: () => void;
  toggleExpand: (pageId: string) => Promise<void>;
  expandParent: (pageId: string) => Promise<void>;
  createPage: (parentId: string | null) => Promise<PageTreeNode | null>;
  createDatabase: (parentId: string | null) => Promise<PageTreeNode | null>;
  updatePageLocal: (pageId: string, patch: Partial<Pick<PageTreeNode, "title" | "icon">>) => void;
  savePageMeta: (
    pageId: string,
    patch: { title?: string; icon?: string | null; coverUrl?: string | null }
  ) => Promise<boolean>;
  movePage: (pageId: string, newParentId: string | null, afterId: string | null) => Promise<void>;
  toggleFavorite: (pageId: string) => Promise<void>;
  archivePage: (pageId: string) => Promise<void>;
  loadTrash: () => Promise<void>;
  restorePage: (pageId: string) => Promise<void>;
  deletePageForever: (pageId: string) => Promise<void>;
  showUndoToast: (message: string, onUndo: () => Promise<void> | void) => void;
}

const WorkspacePagesContext = React.createContext<WorkspacePagesContextValue | null>(null);

export function useWorkspacePages(): WorkspacePagesContextValue {
  const ctx = React.useContext(WorkspacePagesContext);
  if (!ctx) {
    throw new Error("useWorkspacePages must be used inside WorkspacePagesProvider");
  }
  return ctx;
}

interface WorkspacePagesProviderProps {
  workspaceId: string;
  initialRootPages: PageTreeNode[];
  initialFavorites: PageTreeNode[];
  initialRecent: PageTreeNode[];
  children: React.ReactNode;
}

function updateNodeInList(
  list: PageTreeNode[],
  pageId: string,
  updater: (node: PageTreeNode) => PageTreeNode
): PageTreeNode[] {
  return list.map((node) => (node.id === pageId ? updater(node) : node));
}

function updateNodeAcrossMap(
  map: Record<string, PageTreeNode[]>,
  pageId: string,
  updater: (node: PageTreeNode) => PageTreeNode
): Record<string, PageTreeNode[]> {
  const next: Record<string, PageTreeNode[]> = {};
  for (const [key, list] of Object.entries(map)) {
    next[key] = updateNodeInList(list, pageId, updater);
  }
  return next;
}

function findNodeInMap(
  map: Record<string, PageTreeNode[]>,
  pageId: string
): PageTreeNode | undefined {
  for (const list of Object.values(map)) {
    const found = list.find((n) => n.id === pageId);
    if (found) return found;
  }
  return undefined;
}

function collectCachedSubtreeIds(rootId: string, map: Record<string, PageTreeNode[]>): Set<string> {
  const ids = new Set<string>([rootId]);
  const queue = [rootId];
  while (queue.length > 0) {
    const curr = queue.shift()!;
    const children = map[curr] ?? [];
    for (const child of children) {
      if (!ids.has(child.id)) {
        ids.add(child.id);
        queue.push(child.id);
      }
    }
  }
  return ids;
}

export function WorkspacePagesProvider({
  workspaceId,
  initialRootPages,
  initialFavorites,
  initialRecent,
  children,
}: WorkspacePagesProviderProps) {
  const router = useRouter();
  const pathname = usePathname();

  const [childrenByParent, setChildrenByParent] = React.useState<Record<string, PageTreeNode[]>>({
    [ROOT_KEY]: initialRootPages,
  });
  const [loadedParents, setLoadedParents] = React.useState<Set<string>>(() => new Set([ROOT_KEY]));
  const [expandedIds, setExpandedIds] = React.useState<Set<string>>(() => new Set());
  const [loadingParentIds, setLoadingParentIds] = React.useState<Set<string>>(() => new Set());
  const [favorites, setFavorites] = React.useState<PageTreeNode[]>(initialFavorites);
  const [recent, setRecent] = React.useState<PageTreeNode[]>(initialRecent);
  const [trash, setTrash] = React.useState<TrashPageItem[]>([]);
  const [trashLoaded, setTrashLoaded] = React.useState(false);
  const [undoToast, setUndoToast] = React.useState<UndoToastItem | null>(null);

  const showUndoToast = React.useCallback((message: string, onUndo: () => Promise<void> | void) => {
    setUndoToast({
      id: `${Date.now()}-${Math.random()}`,
      message,
      onUndo,
    });
  }, []);

  React.useEffect(() => {
    function onUndoEvent(e: Event) {
      const custom = e as CustomEvent<{ message: string; onUndo: () => Promise<void> | void }>;
      if (custom.detail?.message && custom.detail?.onUndo) {
        showUndoToast(custom.detail.message, custom.detail.onUndo);
      }
    }
    window.addEventListener("notion-undo-toast", onUndoEvent);
    return () => window.removeEventListener("notion-undo-toast", onUndoEvent);
  }, [showUndoToast]);
  const [error, setError] = React.useState<string | null>(null);

  const prevWorkspaceIdRef = React.useRef(workspaceId);

  React.useEffect(() => {
    if (prevWorkspaceIdRef.current !== workspaceId) {
      prevWorkspaceIdRef.current = workspaceId;
      setChildrenByParent({ [ROOT_KEY]: initialRootPages });
      setLoadedParents(new Set([ROOT_KEY]));
      setExpandedIds(new Set());
      setFavorites(initialFavorites);
      setRecent(initialRecent);
      setTrash([]);
      setTrashLoaded(false);
      setError(null);
      return;
    }

    setChildrenByParent((prev) => ({ ...prev, [ROOT_KEY]: initialRootPages }));
    setFavorites(initialFavorites);
    setRecent(initialRecent);
  }, [workspaceId, initialRootPages, initialFavorites, initialRecent]);

  const fetchChildren = React.useCallback(
    async (parentId: string | null) => {
      const key = parentKey(parentId);
      setLoadingParentIds((prev) => new Set(prev).add(key));
      try {
        const query = parentId ? `?parentId=${encodeURIComponent(parentId)}` : "";
        const res = await fetch(`/api/workspaces/${workspaceId}/pages${query}`);
        if (!res.ok) {
          throw new Error("Failed to load pages");
        }
        const data = (await res.json()) as { pages: PageTreeNode[] };
        setChildrenByParent((prev) => ({ ...prev, [key]: data.pages }));
        setLoadedParents((prev) => new Set(prev).add(key));
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load pages");
      } finally {
        setLoadingParentIds((prev) => {
          const next = new Set(prev);
          next.delete(key);
          return next;
        });
      }
    },
    [workspaceId]
  );

  const refreshRecent = React.useCallback(async () => {
    const res = await fetch(`/api/workspaces/${workspaceId}/pages/recent`);
    if (res.ok) {
      const data = (await res.json()) as { pages: PageTreeNode[] };
      setRecent(data.pages);
    }
  }, [workspaceId]);

  const expandParent = React.useCallback(
    async (pageId: string) => {
      setExpandedIds((prev) => {
        if (prev.has(pageId)) return prev;
        return new Set(prev).add(pageId);
      });
      if (!loadedParents.has(pageId)) {
        await fetchChildren(pageId);
      }
    },
    [loadedParents, fetchChildren]
  );

  const toggleExpand = React.useCallback(
    async (pageId: string) => {
      const isExpanded = expandedIds.has(pageId);
      if (isExpanded) {
        setExpandedIds((prev) => {
          const next = new Set(prev);
          next.delete(pageId);
          return next;
        });
        return;
      }
      await expandParent(pageId);
    },
    [expandedIds, expandParent]
  );

  const createPage = React.useCallback(
    async (parentId: string | null): Promise<PageTreeNode | null> => {
      setError(null);
      const key = parentKey(parentId);
      const prevMap = childrenByParent;
      const tempId = `temp-${Date.now()}`;
      const optimisticPage: PageTreeNode = {
        id: tempId,
        workspaceId,
        parentId,
        title: "Untitled",
        icon: null,
        position: "zzzz",
        hasChildren: false,
        isFavorite: false,
        updatedAt: new Date().toISOString(),
      };

      setChildrenByParent((prev) => {
        let next = { ...prev, [key]: [...(prev[key] ?? []), optimisticPage] };
        if (parentId) {
          next = updateNodeAcrossMap(next, parentId, (n) => ({ ...n, hasChildren: true }));
        }
        return next;
      });

      if (parentId) {
        setExpandedIds((prev) => new Set(prev).add(parentId));
      }

      try {
        const res = await fetch(`/api/workspaces/${workspaceId}/pages`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ parentId, title: "Untitled" }),
        });

        const data = (await res.json().catch(() => ({}))) as {
          page?: PageTreeNode;
          error?: string;
        };
        if (!res.ok || !data.page) {
          throw new Error(data.error ?? "Failed to create page");
        }

        const created = data.page;
        setChildrenByParent((prev) => ({
          ...prev,
          [key]: (prev[key] ?? []).map((n) => (n.id === tempId ? created : n)),
        }));
        setLoadedParents((prev) => new Set(prev).add(key));
        void refreshRecent();
        router.push(`/w/${workspaceId}/${created.id}`);
        return created;
      } catch (err) {
        setChildrenByParent(prevMap);
        setError(err instanceof Error ? err.message : "Failed to create page");
        return null;
      }
    },
    [workspaceId, childrenByParent, refreshRecent, router]
  );

  const createDatabase = React.useCallback(
    async (parentId: string | null): Promise<PageTreeNode | null> => {
      setError(null);
      try {
        const res = await fetch(`/api/workspaces/${workspaceId}/databases`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ parentId, title: "Untitled Database" }),
        });
        const data = (await res.json().catch(() => ({}))) as {
          database?: { id: string; title: string; icon: string | null };
          error?: string;
        };
        if (!res.ok || !data.database) {
          throw new Error(data.error ?? "Failed to create database");
        }
        const node: PageTreeNode = {
          id: data.database.id,
          workspaceId,
          parentId,
          title: data.database.title,
          icon: data.database.icon,
          position: "zzzz",
          hasChildren: false,
          isFavorite: false,
          updatedAt: new Date().toISOString(),
        };
        const key = parentKey(parentId);
        setChildrenByParent((prev) => ({
          ...prev,
          [key]: [...(prev[key] ?? []), node],
        }));
        void refreshRecent();
        router.push(`/w/${workspaceId}/${node.id}`);
        return node;
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to create database");
        return null;
      }
    },
    [workspaceId, refreshRecent, router]
  );

  const updatePageLocal = React.useCallback(
    (pageId: string, patch: Partial<Pick<PageTreeNode, "title" | "icon">>) => {
      setChildrenByParent((prev) => updateNodeAcrossMap(prev, pageId, (n) => ({ ...n, ...patch })));
      setFavorites((prev) => updateNodeInList(prev, pageId, (n) => ({ ...n, ...patch })));
      setRecent((prev) => updateNodeInList(prev, pageId, (n) => ({ ...n, ...patch })));
    },
    []
  );

  const savePageMeta = React.useCallback(
    async (
      pageId: string,
      patch: { title?: string; icon?: string | null; coverUrl?: string | null }
    ): Promise<boolean> => {
      setError(null);
      const prevMap = childrenByParent;
      const prevFavs = favorites;
      const prevRecent = recent;

      const localPatch: Partial<Pick<PageTreeNode, "title" | "icon">> = {};
      if (patch.title !== undefined) localPatch.title = patch.title;
      if (patch.icon !== undefined) localPatch.icon = patch.icon;
      if (Object.keys(localPatch).length > 0) {
        updatePageLocal(pageId, localPatch);
      }

      try {
        if (typeof navigator !== "undefined" && !navigator.onLine) {
          await enqueueOfflineMutation({
            url: `/api/workspaces/${workspaceId}/pages/${pageId}`,
            method: "PATCH",
            body: patch,
          });
          return true;
        }
        const res = await fetch(`/api/workspaces/${workspaceId}/pages/${pageId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(patch),
        });
        if (!res.ok) {
          const data = (await res.json().catch(() => ({}))) as { error?: string };
          throw new Error(data.error ?? "Failed to update page");
        }
        void refreshRecent();
        return true;
      } catch (err) {
        setChildrenByParent(prevMap);
        setFavorites(prevFavs);
        setRecent(prevRecent);
        setError(err instanceof Error ? err.message : "Failed to update page");
        return false;
      }
    },
    [workspaceId, childrenByParent, favorites, recent, updatePageLocal, refreshRecent]
  );

  const movePage = React.useCallback(
    async (pageId: string, newParentId: string | null, afterId: string | null) => {
      setError(null);
      const parentLookup = new Map<string, string | null>();
      for (const list of Object.values(childrenByParent)) {
        for (const item of list) {
          parentLookup.set(item.id, item.parentId);
        }
      }

      if (wouldCreateCycle(pageId, newParentId, parentLookup)) {
        setError("Cannot move a page into itself or one of its descendants.");
        return;
      }

      const movingNode = findNodeInMap(childrenByParent, pageId);
      if (!movingNode) return;

      const prevMap = childrenByParent;
      const oldParentId = movingNode.parentId;
      const oldKey = parentKey(oldParentId);
      const oldSiblings = childrenByParent[oldKey] ?? [];
      const oldIndex = oldSiblings.findIndex((n) => n.id === pageId);
      const prevAfterId = oldIndex > 0 ? (oldSiblings[oldIndex - 1]?.id ?? null) : null;
      const newKey = parentKey(newParentId);

      try {
        const destSiblings = childrenByParent[newKey] ?? [];
        const optimisticPos = computeMovePosition(destSiblings, pageId, afterId);

        setChildrenByParent((prev) => {
          const oldList = (prev[oldKey] ?? []).filter((n) => n.id !== pageId);
          const baseDest =
            oldKey === newKey ? oldList : (prev[newKey] ?? []).filter((n) => n.id !== pageId);

          const updatedNode: PageTreeNode = {
            ...movingNode,
            parentId: newParentId,
            position: optimisticPos,
          };

          let nextDest: PageTreeNode[];
          if (afterId === null) {
            nextDest = [updatedNode, ...baseDest];
          } else {
            const idx = baseDest.findIndex((n) => n.id === afterId);
            if (idx === -1) {
              nextDest = [...baseDest, updatedNode];
            } else {
              nextDest = [...baseDest.slice(0, idx + 1), updatedNode, ...baseDest.slice(idx + 1)];
            }
          }

          let nextMap: Record<string, PageTreeNode[]> = {
            ...prev,
            [oldKey]: oldList,
            [newKey]: nextDest,
          };

          if (oldParentId && oldParentId !== newParentId) {
            nextMap = updateNodeAcrossMap(nextMap, oldParentId, (n) => ({
              ...n,
              hasChildren: oldList.length > 0,
            }));
          }
          if (newParentId) {
            nextMap = updateNodeAcrossMap(nextMap, newParentId, (n) => ({
              ...n,
              hasChildren: true,
            }));
          }

          return nextMap;
        });

        if (newParentId) {
          setExpandedIds((prev) => new Set(prev).add(newParentId));
        }

        const res = await fetch(`/api/workspaces/${workspaceId}/pages/${pageId}/move`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ newParentId, afterId }),
        });

        if (!res.ok) {
          const data = (await res.json().catch(() => ({}))) as { error?: string };
          throw new Error(data.error ?? "Failed to move page");
        }

        const data = (await res.json()) as {
          page: { id: string; parentId: string | null; position: string };
        };
        setChildrenByParent((prev) =>
          updateNodeAcrossMap(prev, pageId, (n) => ({
            ...n,
            parentId: data.page.parentId,
            position: data.page.position,
          }))
        );
        showUndoToast(`Moved "${movingNode.title || "Untitled"}"`, async () => {
          const undoRes = await fetch(`/api/workspaces/${workspaceId}/pages/${pageId}/move`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ newParentId: oldParentId, afterId: prevAfterId }),
          });
          if (undoRes.ok) {
            await Promise.all([
              fetchChildren(oldParentId),
              newParentId !== oldParentId ? fetchChildren(newParentId) : Promise.resolve(),
            ]);
            router.refresh();
          }
        });
        router.refresh();
      } catch (err) {
        setChildrenByParent(prevMap);
        setError(err instanceof Error ? err.message : "Failed to move page");
      }
    },
    [workspaceId, childrenByParent, router, fetchChildren, showUndoToast]
  );

  const toggleFavorite = React.useCallback(
    async (pageId: string) => {
      setError(null);
      const node =
        findNodeInMap(childrenByParent, pageId) ??
        favorites.find((f) => f.id === pageId) ??
        recent.find((r) => r.id === pageId);
      const nextFav = !(node?.isFavorite ?? favorites.some((f) => f.id === pageId));

      const prevMap = childrenByParent;
      const prevFavs = favorites;
      const prevRecent = recent;

      setChildrenByParent((prev) =>
        updateNodeAcrossMap(prev, pageId, (n) => ({ ...n, isFavorite: nextFav }))
      );
      setRecent((prev) => updateNodeInList(prev, pageId, (n) => ({ ...n, isFavorite: nextFav })));
      setFavorites((prev) => {
        if (nextFav && node) {
          if (prev.some((f) => f.id === pageId)) return prev;
          return [...prev, { ...node, isFavorite: true }];
        }
        return prev.filter((f) => f.id !== pageId);
      });

      try {
        const res = await fetch(`/api/workspaces/${workspaceId}/pages/${pageId}/favorite`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ isFavorite: nextFav }),
        });
        if (!res.ok) {
          throw new Error("Failed to update favorite");
        }
        router.refresh();
      } catch (err) {
        setChildrenByParent(prevMap);
        setFavorites(prevFavs);
        setRecent(prevRecent);
        setError(err instanceof Error ? err.message : "Failed to update favorite");
      }
    },
    [workspaceId, childrenByParent, favorites, recent, router]
  );

  const loadTrash = React.useCallback(async () => {
    const res = await fetch(`/api/workspaces/${workspaceId}/pages/trash`);
    if (res.ok) {
      const data = (await res.json()) as { pages: TrashPageItem[] };
      setTrash(data.pages);
      setTrashLoaded(true);
    }
  }, [workspaceId]);

  const archivePage = React.useCallback(
    async (pageId: string) => {
      setError(null);
      const prevMap = childrenByParent;
      const prevFavs = favorites;
      const prevRecent = recent;
      const node = findNodeInMap(childrenByParent, pageId);
      const subtreeIds = collectCachedSubtreeIds(pageId, childrenByParent);

      setChildrenByParent((prev) => {
        const next: Record<string, PageTreeNode[]> = {};
        for (const [key, list] of Object.entries(prev)) {
          if (subtreeIds.has(key)) continue;
          next[key] = list.filter((n) => !subtreeIds.has(n.id));
        }
        if (node?.parentId) {
          const pKey = parentKey(node.parentId);
          const remaining = next[pKey] ?? [];
          next[pKey] = remaining;
          return updateNodeAcrossMap(next, node.parentId, (p) => ({
            ...p,
            hasChildren: (next[node.parentId!] ?? []).length > 0,
          }));
        }
        return next;
      });
      setFavorites((prev) => prev.filter((n) => !subtreeIds.has(n.id)));
      setRecent((prev) => prev.filter((n) => !subtreeIds.has(n.id)));

      try {
        const res = await fetch(`/api/workspaces/${workspaceId}/pages/${pageId}/archive`, {
          method: "POST",
        });
        if (!res.ok) {
          const data = (await res.json().catch(() => ({}))) as { error?: string };
          throw new Error(data.error ?? "Failed to move page to trash");
        }
        const data = (await res.json()) as { archivedIds: string[] };
        await loadTrash();

        const viewingArchived = data.archivedIds.some((id) =>
          pathname.startsWith(`/w/${workspaceId}/${id}`)
        );
        if (viewingArchived) {
          router.push(`/w/${workspaceId}`);
        }
        showUndoToast(`Moved "${node?.title || "Untitled"}" to Trash`, async () => {
          const undoRes = await fetch(`/api/workspaces/${workspaceId}/pages/${pageId}/restore`, {
            method: "POST",
          });
          if (undoRes.ok) {
            const restored = (await undoRes.json()) as { parentId: string | null };
            await Promise.all([
              fetchChildren(null),
              restored.parentId ? fetchChildren(restored.parentId) : Promise.resolve(),
              refreshRecent(),
              loadTrash(),
            ]);
            router.refresh();
          }
        });
        router.refresh();
      } catch (err) {
        setChildrenByParent(prevMap);
        setFavorites(prevFavs);
        setRecent(prevRecent);
        setError(err instanceof Error ? err.message : "Failed to move page to trash");
      }
    },
    [
      workspaceId,
      childrenByParent,
      favorites,
      recent,
      pathname,
      router,
      loadTrash,
      fetchChildren,
      refreshRecent,
      showUndoToast,
    ]
  );

  const restorePage = React.useCallback(
    async (pageId: string) => {
      setError(null);
      const prevTrash = trash;
      setTrash((prev) => prev.filter((t) => t.id !== pageId));

      try {
        const res = await fetch(`/api/workspaces/${workspaceId}/pages/${pageId}/restore`, {
          method: "POST",
        });
        if (!res.ok) {
          const data = (await res.json().catch(() => ({}))) as { error?: string };
          throw new Error(data.error ?? "Failed to restore page");
        }
        const data = (await res.json()) as { parentId: string | null };
        await Promise.all([
          fetchChildren(null),
          data.parentId ? fetchChildren(data.parentId) : Promise.resolve(),
          refreshRecent(),
          loadTrash(),
        ]);
        router.refresh();
      } catch (err) {
        setTrash(prevTrash);
        setError(err instanceof Error ? err.message : "Failed to restore page");
      }
    },
    [workspaceId, trash, fetchChildren, refreshRecent, loadTrash, router]
  );

  const deletePageForever = React.useCallback(
    async (pageId: string) => {
      setError(null);
      const prevTrash = trash;
      setTrash((prev) => prev.filter((t) => t.id !== pageId));

      try {
        const res = await fetch(`/api/workspaces/${workspaceId}/pages/${pageId}`, {
          method: "DELETE",
        });
        if (!res.ok) {
          const data = (await res.json().catch(() => ({}))) as { error?: string };
          throw new Error(data.error ?? "Failed to delete page permanently");
        }
      } catch (err) {
        setTrash(prevTrash);
        setError(err instanceof Error ? err.message : "Failed to delete page permanently");
      }
    },
    [workspaceId, trash]
  );

  React.useEffect(() => {
    void cachePageTree(workspaceId, childrenByParent);
  }, [workspaceId, childrenByParent]);

  const value = React.useMemo<WorkspacePagesContextValue>(
    () => ({
      workspaceId,
      childrenByParent,
      expandedIds,
      loadingParentIds,
      favorites,
      recent,
      trash,
      trashLoaded,
      error,
      clearError: () => setError(null),
      toggleExpand,
      expandParent,
      createPage,
      createDatabase,
      updatePageLocal,
      savePageMeta,
      movePage,
      toggleFavorite,
      archivePage,
      loadTrash,
      restorePage,
      deletePageForever,
      showUndoToast,
    }),
    [
      workspaceId,
      childrenByParent,
      expandedIds,
      loadingParentIds,
      favorites,
      recent,
      trash,
      trashLoaded,
      error,
      toggleExpand,
      expandParent,
      createPage,
      createDatabase,
      updatePageLocal,
      savePageMeta,
      movePage,
      toggleFavorite,
      archivePage,
      loadTrash,
      restorePage,
      deletePageForever,
      showUndoToast,
    ]
  );

  return (
    <WorkspacePagesContext.Provider value={value}>
      {children}
      <UndoToast toast={undoToast} onDismiss={() => setUndoToast(null)} />
    </WorkspacePagesContext.Provider>
  );
}
