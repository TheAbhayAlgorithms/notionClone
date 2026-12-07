"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  pointerWithin,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import {
  ChevronDown,
  ChevronRight,
  Database,
  FileText,
  FolderUp,
  MoreHorizontal,
  Pencil,
  Plus,
  Sparkles,
  Star,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AskWorkspaceDialog } from "@/components/workspace/ask-workspace-dialog";
import { ImportExportDialog } from "@/components/workspace/import-export-dialog";
import { TrashPanel } from "@/components/workspace/trash-panel";
import { useWorkspacePages } from "@/components/workspace/workspace-pages-context";
import { cn } from "@/lib/utils";
import type { PageTreeNode } from "@/server/services/pages";

function TreeEdgeDropZone({
  id,
  testId,
  visible,
}: {
  id: string;
  testId: string;
  visible: boolean;
}) {
  const { setNodeRef, isOver } = useDroppable({ id });
  return (
    <div
      ref={setNodeRef}
      data-testid={testId}
      className={cn(
        "h-1.5 rounded-full transition-colors",
        visible ? "pointer-events-auto" : "pointer-events-none",
        isOver ? "bg-blue-500" : "bg-transparent"
      )}
    />
  );
}

interface TreeRowProps {
  page: PageTreeNode;
  depth: number;
  activeDragId: string | null;
}

function SidebarTreeRow({ page, depth, activeDragId }: TreeRowProps) {
  const pathname = usePathname();
  const {
    workspaceId,
    childrenByParent,
    expandedIds,
    loadingParentIds,
    toggleExpand,
    createPage,
    savePageMeta,
    toggleFavorite,
    archivePage,
  } = useWorkspacePages();

  const [menuOpen, setMenuOpen] = React.useState(false);
  const [renaming, setRenaming] = React.useState(false);
  const [draftTitle, setDraftTitle] = React.useState(page.title);
  const menuRef = React.useRef<HTMLDivElement>(null);

  const isExpanded = expandedIds.has(page.id);
  const isLoading = loadingParentIds.has(page.id);
  const children = childrenByParent[page.id] ?? [];
  const isActive = pathname === `/w/${workspaceId}/${page.id}`;

  const {
    attributes,
    listeners,
    setNodeRef: setDragRef,
    isDragging,
  } = useDraggable({
    id: page.id,
    data: { page },
  });

  const { setNodeRef: setInsideDropRef, isOver: isInsideOver } = useDroppable({
    id: `inside:${page.id}`,
    data: { page },
  });

  React.useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    }
    if (menuOpen) {
      document.addEventListener("mousedown", handleOutside);
    }
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [menuOpen]);

  async function commitRename(e: React.FormEvent) {
    e.preventDefault();
    const nextTitle = draftTitle.trim() || "Untitled";
    setRenaming(false);
    await savePageMeta(page.id, { title: nextTitle });
  }

  return (
    <div data-testid={`tree-node-${page.id}`}>
      <TreeEdgeDropZone
        id={`before:${page.id}`}
        testId={`page-drop-before-${page.id}`}
        visible={Boolean(activeDragId && activeDragId !== page.id)}
      />

      <div
        ref={(el) => {
          setDragRef(el);
          setInsideDropRef(el);
        }}
        data-testid={`page-drop-inside-${page.id}`}
        style={{ paddingLeft: `${depth * 14 + 4}px` }}
        className={cn(
          "group relative flex h-7 items-center gap-1 rounded-md pr-1 text-sm transition-colors",
          isActive
            ? "bg-accent font-medium text-accent-foreground"
            : "text-sidebar-foreground/85 hover:bg-accent/60 hover:text-accent-foreground",
          isDragging && "opacity-40",
          isInsideOver && activeDragId !== page.id && "ring-2 ring-blue-500 bg-blue-500/10"
        )}
      >
        <button
          type="button"
          onClick={() => void toggleExpand(page.id)}
          aria-label={isExpanded ? "Collapse page" : "Expand page"}
          data-testid={`toggle-page-${page.id}`}
          className="flex h-5 w-5 shrink-0 items-center justify-center rounded hover:bg-accent cursor-pointer"
        >
          {isExpanded ? (
            <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />
          ) : (
            <ChevronRight
              className={cn("h-3.5 w-3.5 text-muted-foreground", !page.hasChildren && "opacity-40")}
            />
          )}
        </button>

        {renaming ? (
          <form onSubmit={commitRename} className="min-w-0 flex-1">
            <Input
              value={draftTitle}
              onChange={(e) => setDraftTitle(e.target.value)}
              onBlur={() => void commitRename({ preventDefault() {} } as React.FormEvent)}
              autoFocus
              className="h-6 px-1.5 py-0 text-xs"
              data-testid={`rename-input-${page.id}`}
            />
          </form>
        ) : (
          <Link
            href={`/w/${workspaceId}/${page.id}`}
            {...attributes}
            {...listeners}
            data-testid={`sidebar-page-link-${page.id}`}
            className="flex min-w-0 flex-1 items-center gap-1.5 truncate py-1"
          >
            <span className="shrink-0 text-xs">{page.icon ?? "📄"}</span>
            <span className="truncate">{page.title || "Untitled"}</span>
          </Link>
        )}

        <div className="flex shrink-0 items-center gap-0.5 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
          <button
            type="button"
            aria-label={`Add child page to ${page.title || "Untitled"}`}
            data-testid={`add-child-page-${page.id}`}
            onClick={(e) => {
              e.stopPropagation();
              void createPage(page.id);
            }}
            className="flex h-5 w-5 items-center justify-center rounded hover:bg-accent cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5 text-muted-foreground" />
          </button>
          <div ref={menuRef} className="relative">
            <button
              type="button"
              aria-label={`Actions for ${page.title || "Untitled"}`}
              data-testid={`page-menu-${page.id}`}
              onClick={(e) => {
                e.stopPropagation();
                setMenuOpen((prev) => !prev);
              }}
              className="flex h-5 w-5 items-center justify-center rounded hover:bg-accent cursor-pointer"
            >
              <MoreHorizontal className="h-3.5 w-3.5 text-muted-foreground" />
            </button>

            {menuOpen && (
              <div
                data-testid={`page-menu-popover-${page.id}`}
                className="absolute right-0 top-full z-50 mt-1 w-44 rounded-md border border-border bg-background p-1 shadow-lg"
              >
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    setDraftTitle(page.title);
                    setRenaming(true);
                  }}
                  className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-xs hover:bg-accent cursor-pointer"
                >
                  <Pencil className="h-3.5 w-3.5" />
                  Rename
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    void toggleFavorite(page.id);
                  }}
                  className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-xs hover:bg-accent cursor-pointer"
                >
                  <Star className="h-3.5 w-3.5" />
                  {page.isFavorite ? "Remove from Favorites" : "Add to Favorites"}
                </button>
                <button
                  type="button"
                  data-testid={`archive-page-${page.id}`}
                  onClick={() => {
                    setMenuOpen(false);
                    void archivePage(page.id);
                  }}
                  className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-xs text-red-600 hover:bg-red-500/10 dark:text-red-400 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Move to Trash
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      <TreeEdgeDropZone
        id={`after:${page.id}`}
        testId={`page-drop-after-${page.id}`}
        visible={Boolean(activeDragId && activeDragId !== page.id)}
      />

      {isExpanded && (
        <div>
          {isLoading ? (
            <p
              style={{ paddingLeft: `${(depth + 1) * 14 + 24}px` }}
              className="py-1 text-xs text-muted-foreground"
            >
              Loading...
            </p>
          ) : children.length === 0 ? (
            <p
              style={{ paddingLeft: `${(depth + 1) * 14 + 24}px` }}
              className="py-1 text-xs text-muted-foreground"
            >
              No pages inside
            </p>
          ) : (
            children.map((child) => (
              <SidebarTreeRow
                key={child.id}
                page={child}
                depth={depth + 1}
                activeDragId={activeDragId}
              />
            ))
          )}
        </div>
      )}
    </div>
  );
}

function RootEndDropZone({ visible }: { visible: boolean }) {
  const { setNodeRef, isOver } = useDroppable({ id: "root:end" });
  return (
    <div
      ref={setNodeRef}
      data-testid="page-drop-root-end"
      className={cn(
        "mt-1 rounded border border-dashed px-2 py-1 text-center text-[11px] transition-opacity",
        visible ? "opacity-100" : "pointer-events-none opacity-0 h-0 py-0 overflow-hidden border-0",
        isOver
          ? "border-blue-500 bg-blue-500/10 text-blue-500"
          : "border-border text-muted-foreground"
      )}
    >
      Drop here to move to root
    </div>
  );
}

export function SidebarPageTree() {
  const pathname = usePathname();
  const {
    workspaceId,
    childrenByParent,
    favorites,
    recent,
    error,
    clearError,
    createPage,
    createDatabase,
    movePage,
  } = useWorkspacePages();

  const [trashOpen, setTrashOpen] = React.useState(false);
  const [importExportOpen, setImportExportOpen] = React.useState(false);
  const [askAiOpen, setAskAiOpen] = React.useState(false);
  const [activeDragPage, setActiveDragPage] = React.useState<PageTreeNode | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 5 },
    })
  );

  const rootPages = childrenByParent.root ?? [];

  function findNodeAndSiblings(pageId: string): {
    node: PageTreeNode | null;
    siblings: PageTreeNode[];
  } {
    for (const list of Object.values(childrenByParent)) {
      const idx = list.findIndex((p) => p.id === pageId);
      if (idx !== -1) {
        return { node: list[idx]!, siblings: list };
      }
    }
    return { node: null, siblings: [] };
  }

  function handleDragStart(event: DragStartEvent) {
    const page = event.active.data.current?.page as PageTreeNode | undefined;
    if (page) {
      setActiveDragPage(page);
    }
  }

  function handleDragEnd(event: DragEndEvent) {
    const draggedId = String(event.active.id);
    const overId = event.over ? String(event.over.id) : null;
    setActiveDragPage(null);

    if (!overId) return;

    if (overId === "root:end") {
      const lastRoot = rootPages[rootPages.length - 1];
      const afterId = lastRoot && lastRoot.id !== draggedId ? lastRoot.id : null;
      void movePage(draggedId, null, afterId);
      return;
    }

    const [zone, targetId] = overId.split(":");
    if (!targetId || targetId === draggedId) return;

    if (zone === "inside") {
      const destChildren = childrenByParent[targetId] ?? [];
      const lastChild = destChildren[destChildren.length - 1];
      void movePage(
        draggedId,
        targetId,
        lastChild && lastChild.id !== draggedId ? lastChild.id : null
      );
      return;
    }

    const { node: targetNode, siblings } = findNodeAndSiblings(targetId);
    if (!targetNode) return;

    if (zone === "before") {
      const filtered = siblings.filter((s) => s.id !== draggedId);
      const targetIdx = filtered.findIndex((s) => s.id === targetId);
      const prevSibling = targetIdx > 0 ? filtered[targetIdx - 1] : null;
      void movePage(draggedId, targetNode.parentId, prevSibling?.id ?? null);
      return;
    }

    if (zone === "after") {
      void movePage(draggedId, targetNode.parentId, targetId);
    }
  }

  return (
    <div className="space-y-4">
      {error && (
        <div
          role="alert"
          className="flex items-center justify-between gap-2 rounded bg-red-500/10 px-2 py-1 text-xs text-red-600 dark:text-red-400"
        >
          <span className="truncate">{error}</span>
          <button type="button" onClick={clearError} className="font-semibold cursor-pointer">
            ×
          </button>
        </div>
      )}

      {favorites.length > 0 && (
        <div data-testid="favorites-section">
          <div className="px-2 pb-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            Favorites
          </div>
          <div className="space-y-0.5">
            {favorites.map((page) => (
              <Link
                key={`fav-${page.id}`}
                href={`/w/${workspaceId}/${page.id}`}
                className={cn(
                  "flex h-7 items-center gap-2 rounded-md px-2 text-sm hover:bg-accent/60",
                  pathname === `/w/${workspaceId}/${page.id}` && "bg-accent font-medium"
                )}
              >
                <span className="text-xs">{page.icon ?? "📄"}</span>
                <span className="truncate">{page.title || "Untitled"}</span>
              </Link>
            ))}
          </div>
        </div>
      )}

      {recent.length > 0 && (
        <div data-testid="recent-section">
          <div className="px-2 pb-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            Recent
          </div>
          <div className="space-y-0.5">
            {recent.map((page) => (
              <Link
                key={`recent-${page.id}`}
                href={`/w/${workspaceId}/${page.id}`}
                className={cn(
                  "flex h-7 items-center gap-2 rounded-md px-2 text-sm hover:bg-accent/60",
                  pathname === `/w/${workspaceId}/${page.id}` && "bg-accent font-medium"
                )}
              >
                <span className="text-xs">{page.icon ?? "📄"}</span>
                <span className="truncate">{page.title || "Untitled"}</span>
              </Link>
            ))}
          </div>
        </div>
      )}

      <div>
        <div className="flex items-center justify-between px-2 pb-1">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            Pages
          </span>
          <div className="flex items-center gap-0.5">
            <button
              type="button"
              aria-label="New database"
              title="New database"
              data-testid="create-root-database"
              onClick={() => void createDatabase(null)}
              className="flex h-5 w-5 items-center justify-center rounded hover:bg-accent cursor-pointer"
            >
              <Database className="h-3.5 w-3.5 text-muted-foreground" />
            </button>
            <button
              type="button"
              aria-label="New page"
              title="New page"
              data-testid="create-root-page"
              onClick={() => void createPage(null)}
              className="flex h-5 w-5 items-center justify-center rounded hover:bg-accent cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5 text-muted-foreground" />
            </button>
          </div>
        </div>

        <DndContext
          id="sidebar-pages-dnd"
          sensors={sensors}
          collisionDetection={pointerWithin}
          onDragStart={handleDragStart}
          onDragEnd={handleDragEnd}
          onDragCancel={() => setActiveDragPage(null)}
        >
          {rootPages.length === 0 ? (
            <button
              type="button"
              onClick={() => void createPage(null)}
              className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-xs text-muted-foreground hover:bg-accent/60 cursor-pointer"
            >
              <FileText className="h-3.5 w-3.5" />
              Create your first page
            </button>
          ) : (
            <div>
              {rootPages.map((page) => (
                <SidebarTreeRow
                  key={page.id}
                  page={page}
                  depth={0}
                  activeDragId={activeDragPage?.id ?? null}
                />
              ))}
            </div>
          )}

          <RootEndDropZone visible={Boolean(activeDragPage)} />

          <DragOverlay>
            {activeDragPage && (
              <div className="flex items-center gap-1.5 rounded-md border border-border bg-background px-2.5 py-1 text-sm shadow-md">
                <span className="text-xs">{activeDragPage.icon ?? "📄"}</span>
                <span>{activeDragPage.title || "Untitled"}</span>
              </div>
            )}
          </DragOverlay>
        </DndContext>
      </div>

      <div className="space-y-0.5 pt-1">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="w-full justify-start text-muted-foreground"
          data-testid="open-ask-ai-button"
          onClick={() => setAskAiOpen(true)}
        >
          <Sparkles className="h-4 w-4 text-primary" />
          Ask AI
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="w-full justify-start text-muted-foreground"
          data-testid="open-import-export-button"
          onClick={() => setImportExportOpen(true)}
        >
          <FolderUp className="h-4 w-4" />
          Import &amp; Export
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="w-full justify-start text-muted-foreground"
          data-testid="open-trash-button"
          onClick={() => setTrashOpen(true)}
        >
          <Trash2 className="h-4 w-4" />
          Trash
        </Button>
      </div>

      <TrashPanel open={trashOpen} onClose={() => setTrashOpen(false)} />
      <ImportExportDialog
        open={importExportOpen}
        onClose={() => setImportExportOpen(false)}
        workspaceId={workspaceId}
      />
      <AskWorkspaceDialog
        open={askAiOpen}
        onClose={() => setAskAiOpen(false)}
        workspaceId={workspaceId}
      />
    </div>
  );
}
