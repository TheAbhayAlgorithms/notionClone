"use client";

import * as React from "react";
import { Camera, History, RotateCcw, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { TipTapDocument } from "@/lib/editor-schema";
import { extractBlockSummaries, type BlockDiffItem } from "@/lib/versions";
import { cn } from "@/lib/utils";
import type { PageVersionSummaryDTO } from "@/server/services/versions";

interface HistoryPanelProps {
  open: boolean;
  onClose: () => void;
  workspaceId: string;
  pageId: string;
  onRestored: (doc: TipTapDocument) => void;
}

interface VersionDetailState {
  version: PageVersionSummaryDTO;
  doc: TipTapDocument;
  diff: BlockDiffItem[];
}

export function HistoryPanel({
  open,
  onClose,
  workspaceId,
  pageId,
  onRestored,
}: HistoryPanelProps) {
  const [versions, setVersions] = React.useState<PageVersionSummaryDTO[]>([]);
  const [loading, setLoading] = React.useState(false);
  const [creating, setCreating] = React.useState(false);
  const [selectedId, setSelectedId] = React.useState<string | null>(null);
  const [detail, setDetail] = React.useState<VersionDetailState | null>(null);
  const [detailLoading, setDetailLoading] = React.useState(false);
  const [viewMode, setViewMode] = React.useState<"diff" | "preview">("diff");
  const [restoring, setRestoring] = React.useState(false);

  const loadVersions = React.useCallback(async () => {
    const res = await fetch(`/api/workspaces/${workspaceId}/pages/${pageId}/versions`);
    if (res.ok) {
      const data = (await res.json()) as { versions: PageVersionSummaryDTO[] };
      setVersions(data.versions);
      const firstVersion = data.versions[0];
      if (firstVersion && !selectedId) {
        setSelectedId(firstVersion.id);
      }
    }
    setLoading(false);
  }, [workspaceId, pageId, selectedId]);

  React.useEffect(() => {
    if (!open) return;
    let cancelled = false;
    void fetch(`/api/workspaces/${workspaceId}/pages/${pageId}/versions`)
      .then(async (res) => {
        if (!res.ok || cancelled) return;
        const data = (await res.json()) as { versions: PageVersionSummaryDTO[] };
        if (cancelled) return;
        setVersions(data.versions);
        const firstVersion = data.versions[0];
        if (firstVersion) {
          setSelectedId((prev) => prev ?? firstVersion.id);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, workspaceId, pageId]);

  React.useEffect(() => {
    if (!open || !selectedId) {
      return;
    }
    let cancelled = false;
    void fetch(`/api/workspaces/${workspaceId}/pages/${pageId}/versions/${selectedId}`)
      .then(async (res) => {
        if (!res.ok || cancelled) return;
        const data = (await res.json()) as VersionDetailState;
        if (!cancelled) {
          setDetail(data);
        }
      })
      .finally(() => {
        if (!cancelled) setDetailLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, selectedId, workspaceId, pageId]);

  async function handleSaveSnapshot() {
    setCreating(true);
    try {
      const res = await fetch(`/api/workspaces/${workspaceId}/pages/${pageId}/versions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: "manual" }),
      });
      if (res.ok) {
        const data = (await res.json()) as { version: PageVersionSummaryDTO };
        setVersions((prev) => [data.version, ...prev]);
        setSelectedId(data.version.id);
      }
    } finally {
      setCreating(false);
    }
  }

  async function handleRestore() {
    if (!selectedId || restoring) return;
    setRestoring(true);
    try {
      const res = await fetch(
        `/api/workspaces/${workspaceId}/pages/${pageId}/versions/${selectedId}/restore`,
        { method: "POST" }
      );
      if (res.ok) {
        const data = (await res.json()) as { doc: TipTapDocument };
        onRestored(data.doc);
        await loadVersions();
      }
    } finally {
      setRestoring(false);
    }
  }

  if (!open) return null;

  const activeDetail = open && selectedId && detail?.version.id === selectedId ? detail : null;
  const previewBlocks = activeDetail ? extractBlockSummaries(activeDetail.doc) : [];

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/40"
      onClick={onClose}
      data-testid="history-panel-backdrop"
    >
      <div
        role="dialog"
        aria-label="Version history"
        data-testid="history-panel"
        onClick={(e) => e.stopPropagation()}
        className="flex h-full w-full max-w-3xl flex-col border-l border-border bg-background shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <div className="flex items-center gap-2">
            <History className="h-4 w-4 text-muted-foreground" />
            <h2 className="text-sm font-semibold">Version history</h2>
          </div>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={creating}
              data-testid="create-version-snapshot-button"
              onClick={() => void handleSaveSnapshot()}
            >
              <Camera className="h-3.5 w-3.5" />
              Save snapshot
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="Close version history"
              onClick={onClose}
            >
              <X className="h-4 w-4" />
            </Button>
          </div>
        </div>

        <div className="grid min-h-0 flex-1 grid-cols-1 md:grid-cols-3">
          {/* Version list */}
          <div className="overflow-y-auto border-b border-border p-2 md:border-b-0 md:border-r">
            {loading && versions.length === 0 ? (
              <p className="p-4 text-xs text-muted-foreground">Loading versions...</p>
            ) : versions.length === 0 ? (
              <p className="p-4 text-xs text-muted-foreground">
                No versions saved yet. Click Save snapshot to create one.
              </p>
            ) : (
              <div className="space-y-1">
                {versions.map((v) => {
                  const authorName = v.createdBy?.name ?? "System";
                  const initial = authorName.charAt(0).toUpperCase();
                  const isSelected = v.id === selectedId;
                  return (
                    <button
                      key={v.id}
                      type="button"
                      data-testid={`version-item-${v.id}`}
                      onClick={() => setSelectedId(v.id)}
                      className={cn(
                        "flex w-full items-start gap-2.5 rounded-md px-2.5 py-2 text-left text-xs transition-colors cursor-pointer",
                        isSelected ? "bg-accent text-accent-foreground" : "hover:bg-accent/50"
                      )}
                    >
                      {v.createdBy?.avatarUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={v.createdBy.avatarUrl}
                          alt={authorName}
                          className="mt-0.5 h-6 w-6 shrink-0 rounded-full object-cover"
                        />
                      ) : (
                        <span className="mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary/15 text-[11px] font-semibold text-primary">
                          {initial}
                        </span>
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-1">
                          <span className="truncate font-medium">{authorName}</span>
                          <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">
                            {v.reason}
                          </span>
                        </div>
                        <p className="mt-0.5 text-[11px] text-muted-foreground">
                          {new Date(v.createdAt).toLocaleString()}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Preview & Diff pane */}
          <div className="flex min-h-0 flex-col md:col-span-2">
            {detailLoading && !activeDetail ? (
              <div className="p-6 text-xs text-muted-foreground">Loading snapshot...</div>
            ) : !activeDetail ? (
              <div className="p-6 text-xs text-muted-foreground">
                Select a version on the left to preview or restore.
              </div>
            ) : (
              <>
                <div className="flex items-center justify-between border-b border-border px-4 py-2">
                  <div className="flex items-center gap-1">
                    <Button
                      type="button"
                      variant={viewMode === "diff" ? "outline" : "ghost"}
                      size="sm"
                      data-testid="version-mode-diff"
                      onClick={() => setViewMode("diff")}
                    >
                      Diff
                    </Button>
                    <Button
                      type="button"
                      variant={viewMode === "preview" ? "outline" : "ghost"}
                      size="sm"
                      data-testid="version-mode-preview"
                      onClick={() => setViewMode("preview")}
                    >
                      Preview
                    </Button>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    disabled={restoring}
                    data-testid="restore-version-button"
                    onClick={() => void handleRestore()}
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    {restoring ? "Restoring..." : "Restore this version"}
                  </Button>
                </div>

                <div className="flex-1 overflow-y-auto p-4">
                  {viewMode === "diff" ? (
                    <div className="space-y-1.5" data-testid="version-diff-view">
                      {activeDetail.diff.map((item, idx) => (
                        <div
                          key={idx}
                          data-diff-kind={item.kind}
                          className={cn(
                            "rounded border px-3 py-1.5 text-sm",
                            item.kind === "added" &&
                              "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
                            item.kind === "removed" &&
                              "border-red-500/40 bg-red-500/10 text-red-700 dark:text-red-300 line-through",
                            item.kind === "unchanged" && "border-transparent text-foreground"
                          )}
                        >
                          <span className="mr-2 font-mono text-[11px] uppercase text-muted-foreground">
                            {item.kind === "added" ? "+" : item.kind === "removed" ? "-" : " "}
                            {item.type}
                          </span>
                          <span>{item.text || "(empty)"}</span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="space-y-2" data-testid="version-preview-view">
                      {previewBlocks.map((block, idx) => (
                        <div
                          key={idx}
                          className="rounded border border-border/50 px-3 py-2 text-sm"
                        >
                          <span className="mr-2 font-mono text-[10px] uppercase text-muted-foreground">
                            {block.type}
                          </span>
                          <span>{block.text || "(empty)"}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
