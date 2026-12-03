"use client";

import * as React from "react";
import { RotateCcw, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useWorkspacePages } from "@/components/workspace/workspace-pages-context";

interface TrashPanelProps {
  open: boolean;
  onClose: () => void;
}

export function TrashPanel({ open, onClose }: TrashPanelProps) {
  const { trash, loadTrash, restorePage, deletePageForever } = useWorkspacePages();
  const [query, setQuery] = React.useState("");

  React.useEffect(() => {
    if (open) {
      void loadTrash();
    }
  }, [open, loadTrash]);

  if (!open) return null;

  const filtered = trash.filter((item) =>
    (item.title || "Untitled").toLowerCase().includes(query.trim().toLowerCase())
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      onClick={onClose}
      data-testid="trash-panel-backdrop"
    >
      <div
        role="dialog"
        aria-label="Trash"
        data-testid="trash-panel"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg rounded-lg border border-border bg-background shadow-xl"
      >
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <div className="flex items-center gap-2">
            <Trash2 className="h-4 w-4 text-muted-foreground" />
            <h2 className="text-sm font-semibold">Trash</h2>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Close trash"
            onClick={onClose}
          >
            <X className="h-4 w-4" />
          </Button>
        </div>

        <div className="p-3">
          <Input
            placeholder="Search pages in Trash..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            data-testid="trash-search-input"
          />
        </div>

        <div className="max-h-72 divide-y divide-border overflow-y-auto px-3 pb-3">
          {filtered.length === 0 ? (
            <p className="py-8 text-center text-xs text-muted-foreground">
              {trash.length === 0 ? "Trash is empty." : "No matching pages in Trash."}
            </p>
          ) : (
            filtered.map((item) => (
              <div
                key={item.id}
                data-testid={`trash-item-${item.id}`}
                className="flex items-center justify-between gap-2 py-2"
              >
                <div className="flex min-w-0 items-center gap-2">
                  <span className="shrink-0">{item.icon ?? "📄"}</span>
                  <div className="min-w-0">
                    <span className="block truncate text-sm">{item.title || "Untitled"}</span>
                    {item.databaseTitle && (
                      <span className="block truncate text-[11px] text-muted-foreground">
                        Row in {item.databaseTitle}
                      </span>
                    )}
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    aria-label={`Restore ${item.title || "Untitled"}`}
                    data-testid={`trash-restore-${item.id}`}
                    onClick={() => void restorePage(item.id)}
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Restore
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={`Delete forever ${item.title || "Untitled"}`}
                    data-testid={`trash-delete-${item.id}`}
                    onClick={() => void deletePageForever(item.id)}
                  >
                    <Trash2 className="h-3.5 w-3.5 text-red-500" />
                  </Button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
