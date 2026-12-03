"use client";

import * as React from "react";
import { Check, Plus, Search, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import type { RelatedPageSummary } from "@/server/services/relations";

interface RelationPickerProps {
  workspaceId: string;
  targetDatabaseId: string;
  selectedIds: string[];
  relatedPages: Record<string, RelatedPageSummary>;
  onChange: (nextIds: string[]) => void;
}

export function RelationPicker({
  workspaceId,
  targetDatabaseId,
  selectedIds,
  relatedPages,
  onChange,
}: RelationPickerProps) {
  const [open, setOpen] = React.useState(false);
  const [query, setQuery] = React.useState("");
  const [options, setOptions] = React.useState<RelatedPageSummary[]>([]);
  const [creating, setCreating] = React.useState(false);

  React.useEffect(() => {
    if (!open || !targetDatabaseId) return;
    let cancelled = false;
    void fetch(
      `/api/workspaces/${workspaceId}/databases/${targetDatabaseId}/picker?q=${encodeURIComponent(query)}`
    ).then(async (res) => {
      if (!res.ok || cancelled) return;
      const data = (await res.json()) as { rows: RelatedPageSummary[] };
      if (!cancelled) setOptions(data.rows);
    });
    return () => {
      cancelled = true;
    };
  }, [open, workspaceId, targetDatabaseId, query]);

  function toggleId(id: string) {
    if (selectedIds.includes(id)) {
      onChange(selectedIds.filter((x) => x !== id));
    } else {
      onChange([...selectedIds, id]);
    }
  }

  async function handleCreateNew() {
    const title = query.trim() || "Untitled";
    setCreating(true);
    try {
      const res = await fetch(`/api/workspaces/${workspaceId}/databases/${targetDatabaseId}/rows`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title }),
      });
      if (res.ok) {
        const data = (await res.json()) as {
          row: { id: string; title: string; icon: string | null };
        };
        setOptions((prev) => [
          { id: data.row.id, title: data.row.title, icon: data.row.icon },
          ...prev,
        ]);
        onChange([...selectedIds, data.row.id]);
        setQuery("");
      }
    } finally {
      setCreating(false);
    }
  }

  if (!targetDatabaseId) {
    return <span className="text-[11px] text-muted-foreground">Configure target DB</span>;
  }

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        data-testid="relation-picker-trigger"
        className="flex min-h-7 w-full flex-wrap items-center gap-1 rounded px-1 py-0.5 text-left text-xs hover:bg-accent cursor-pointer"
      >
        {selectedIds.length === 0 ? (
          <span className="text-muted-foreground">Empty</span>
        ) : (
          selectedIds.map((id) => {
            const summary = relatedPages[id] ?? options.find((o) => o.id === id);
            return (
              <span
                key={id}
                className="inline-flex items-center gap-1 rounded bg-muted px-1.5 py-0.5 text-[11px] font-medium"
              >
                <span>{summary?.icon ?? "📄"}</span>
                <span>{summary?.title || "Untitled"}</span>
              </span>
            );
          })
        )}
      </button>

      {open && (
        <div
          data-testid="relation-picker-popover"
          className="absolute left-0 top-full z-40 mt-1 w-64 rounded-lg border border-border bg-background p-2 shadow-xl space-y-2"
        >
          <div className="flex items-center gap-1">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-2 top-1/2 h-3 w-3 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search pages..."
                className="h-7 pl-6 text-xs"
                autoFocus
                data-testid="relation-picker-search"
              />
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="rounded p-1 text-muted-foreground hover:bg-accent"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="max-h-44 overflow-y-auto space-y-0.5">
            {options.map((opt) => {
              const checked = selectedIds.includes(opt.id);
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => toggleId(opt.id)}
                  data-testid={`relation-option-${opt.id}`}
                  className="flex w-full items-center justify-between rounded px-2 py-1 text-left text-xs hover:bg-accent cursor-pointer"
                >
                  <span className="flex items-center gap-1.5 truncate">
                    <span>{opt.icon ?? "📄"}</span>
                    <span className="truncate">{opt.title || "Untitled"}</span>
                  </span>
                  {checked && <Check className="h-3.5 w-3.5 shrink-0 text-primary" />}
                </button>
              );
            })}
            {options.length === 0 && (
              <p className="px-2 py-1 text-[11px] text-muted-foreground">No matching pages.</p>
            )}
          </div>

          <button
            type="button"
            disabled={creating}
            onClick={() => void handleCreateNew()}
            data-testid="relation-picker-create"
            className="flex w-full items-center gap-1.5 rounded border-t border-border px-2 pt-1.5 text-xs text-muted-foreground hover:text-foreground cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Create {query.trim() ? `"${query.trim()}"` : "new page"}</span>
          </button>
        </div>
      )}
    </div>
  );
}
