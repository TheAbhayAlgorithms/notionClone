"use client";

import * as React from "react";
import {
  Calendar,
  Copy,
  GanttChart,
  Kanban,
  LayoutGrid,
  List,
  MoreHorizontal,
  MoveLeft,
  MoveRight,
  Pencil,
  Plus,
  Table2,
  Trash2,
} from "lucide-react";
import { Input } from "@/components/ui/input";
import { DB_VIEW_TYPES, type DbViewType } from "@/lib/database-views";
import type { RowQueryClient } from "@/lib/row-query";
import { cn } from "@/lib/utils";

const VIEW_ICONS: Record<DbViewType, React.ReactNode> = {
  table: <Table2 className="h-3.5 w-3.5" />,
  board: <Kanban className="h-3.5 w-3.5" />,
  calendar: <Calendar className="h-3.5 w-3.5" />,
  gallery: <LayoutGrid className="h-3.5 w-3.5" />,
  list: <List className="h-3.5 w-3.5" />,
  timeline: <GanttChart className="h-3.5 w-3.5" />,
};

export function ViewTabs({ rowQuery }: { rowQuery: RowQueryClient }) {
  const {
    views,
    activeView,
    setActiveViewId,
    addView,
    renameView,
    duplicateView,
    deleteView,
    reorderView,
  } = rowQuery;

  const [addOpen, setAddOpen] = React.useState(false);
  const [menuViewId, setMenuViewId] = React.useState<string | null>(null);
  const [renamingId, setRenamingId] = React.useState<string | null>(null);
  const [draftName, setDraftName] = React.useState("");

  async function commitRename(viewId: string) {
    const trimmed = draftName.trim();
    setRenamingId(null);
    if (trimmed) {
      await renameView(viewId, trimmed);
    }
  }

  return (
    <div
      data-testid="database-view-tabs"
      className="flex flex-wrap items-center gap-1 border-b border-border pb-2"
    >
      {views.map((view, idx) => {
        const isActive = activeView?.id === view.id;
        return (
          <div key={view.id} className="relative flex items-center">
            {renamingId === view.id ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void commitRename(view.id);
                }}
              >
                <Input
                  value={draftName}
                  onChange={(e) => setDraftName(e.target.value)}
                  onBlur={() => void commitRename(view.id)}
                  autoFocus
                  className="h-7 w-28 text-xs"
                />
              </form>
            ) : (
              <div
                className={cn(
                  "flex items-center gap-1 rounded-md px-2 py-1 text-xs transition-colors",
                  isActive
                    ? "bg-accent font-medium text-accent-foreground"
                    : "text-muted-foreground hover:bg-accent/60 hover:text-foreground"
                )}
              >
                <button
                  type="button"
                  onClick={() => setActiveViewId(view.id)}
                  data-testid={`view-tab-${view.type}-${view.name}`}
                  className="flex items-center gap-1.5 cursor-pointer"
                >
                  {VIEW_ICONS[view.type]}
                  <span>{view.name}</span>
                </button>
                {isActive && (
                  <button
                    type="button"
                    aria-label={`View options for ${view.name}`}
                    data-testid={`view-menu-trigger-${view.id}`}
                    onClick={() => setMenuViewId((prev) => (prev === view.id ? null : view.id))}
                    className="ml-0.5 rounded p-0.5 hover:bg-background/60 cursor-pointer"
                  >
                    <MoreHorizontal className="h-3 w-3" />
                  </button>
                )}
              </div>
            )}

            {menuViewId === view.id && (
              <div className="absolute left-0 top-full z-50 mt-1 w-40 rounded-lg border border-border bg-background p-1 shadow-xl">
                <button
                  type="button"
                  onClick={() => {
                    setMenuViewId(null);
                    setDraftName(view.name);
                    setRenamingId(view.id);
                  }}
                  className="flex w-full items-center gap-2 rounded px-2 py-1 text-xs hover:bg-accent cursor-pointer"
                >
                  <Pencil className="h-3 w-3" />
                  Rename
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMenuViewId(null);
                    void duplicateView(view.id);
                  }}
                  className="flex w-full items-center gap-2 rounded px-2 py-1 text-xs hover:bg-accent cursor-pointer"
                >
                  <Copy className="h-3 w-3" />
                  Duplicate
                </button>
                {idx > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setMenuViewId(null);
                      const targetAfter = idx >= 2 ? (views[idx - 2]?.id ?? null) : null;
                      void reorderView(view.id, targetAfter);
                    }}
                    className="flex w-full items-center gap-2 rounded px-2 py-1 text-xs hover:bg-accent cursor-pointer"
                  >
                    <MoveLeft className="h-3 w-3" />
                    Move left
                  </button>
                )}
                {idx < views.length - 1 && (
                  <button
                    type="button"
                    onClick={() => {
                      setMenuViewId(null);
                      const nextView = views[idx + 1];
                      if (nextView) void reorderView(view.id, nextView.id);
                    }}
                    className="flex w-full items-center gap-2 rounded px-2 py-1 text-xs hover:bg-accent cursor-pointer"
                  >
                    <MoveRight className="h-3 w-3" />
                    Move right
                  </button>
                )}
                {views.length > 1 && (
                  <button
                    type="button"
                    onClick={() => {
                      setMenuViewId(null);
                      void deleteView(view.id);
                    }}
                    className="flex w-full items-center gap-2 rounded px-2 py-1 text-xs text-red-600 hover:bg-red-500/10 cursor-pointer"
                  >
                    <Trash2 className="h-3 w-3" />
                    Delete
                  </button>
                )}
              </div>
            )}
          </div>
        );
      })}

      <div className="relative">
        <button
          type="button"
          onClick={() => setAddOpen((prev) => !prev)}
          data-testid="add-view-button"
          className="flex h-7 items-center gap-1 rounded-md px-2 text-xs text-muted-foreground hover:bg-accent hover:text-foreground cursor-pointer"
        >
          <Plus className="h-3.5 w-3.5" />
          Add view
        </button>

        {addOpen && (
          <div
            data-testid="add-view-menu"
            className="absolute left-0 top-full z-50 mt-1 w-40 rounded-lg border border-border bg-background p-1 shadow-xl"
          >
            {DB_VIEW_TYPES.map((type) => (
              <button
                key={type}
                type="button"
                data-testid={`add-view-type-${type}`}
                onClick={() => {
                  setAddOpen(false);
                  void addView(type);
                }}
                className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-xs capitalize hover:bg-accent cursor-pointer"
              >
                {VIEW_ICONS[type]}
                <span>{type}</span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
