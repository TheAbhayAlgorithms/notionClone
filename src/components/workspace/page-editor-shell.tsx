"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ChevronRight,
  Copy,
  Download,
  History,
  ImageIcon,
  LayoutTemplate,
  Share2,
  Smile,
  Star,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { RowPropertiesPanel } from "@/components/database/row-properties-panel";
import { CommentsPanel } from "@/components/workspace/comments-panel";
import { HistoryPanel } from "@/components/workspace/history-panel";
import { ShareDialog } from "@/components/workspace/share-dialog";

const BlockEditor = dynamic(
  () => import("@/components/editor/block-editor").then((m) => m.BlockEditor),
  {
    ssr: false,
    loading: () => <div className="py-6 text-xs text-muted-foreground">Loading editor...</div>,
  }
);
import { Button } from "@/components/ui/button";
import { useWorkspacePages } from "@/components/workspace/workspace-pages-context";
import type { TipTapDocument, VersionedPageDocument } from "@/lib/editor-schema";
import { cn } from "@/lib/utils";
import type { BacklinkItem } from "@/server/services/blocks";
import type { DatabaseDetailDTO } from "@/server/services/databases";
import type { PageDetail } from "@/server/services/pages";

const EMOJI_OPTIONS = ["📄", "📝", "🚀", "📚", "💡", "🎯", "🧠", "✅", "🔥", "🌿", "⚡", "🎨"];

const COVER_PRESETS = [
  "linear-gradient(120deg, #a1c4fd 0%, #c2e9fb 100%)",
  "linear-gradient(120deg, #fbc2eb 0%, #a6c1ee 100%)",
  "linear-gradient(120deg, #84fab0 0%, #8fd3f4 100%)",
  "linear-gradient(120deg, #f6d365 0%, #fda085 100%)",
];

export function PageEditorShell({
  initialPage,
  initialContent,
  initialBacklinks = [],
  parentDatabase = null,
}: {
  initialPage: PageDetail;
  initialContent: VersionedPageDocument;
  initialBacklinks?: BacklinkItem[];
  parentDatabase?: DatabaseDetailDTO | null;
}) {
  const router = useRouter();
  const { workspaceId, updatePageLocal, savePageMeta, toggleFavorite, archivePage } =
    useWorkspacePages();
  const [templateSaved, setTemplateSaved] = React.useState(false);
  const [shareOpen, setShareOpen] = React.useState(false);
  const [historyOpen, setHistoryOpen] = React.useState(false);
  const [exportMenuOpen, setExportMenuOpen] = React.useState(false);
  const [restoredContent, setRestoredContent] = React.useState<{
    key: number;
    doc: TipTapDocument;
  } | null>(null);
  const [quotedCommentText, setQuotedCommentText] = React.useState<string | null>(null);

  async function handleSaveAsTemplate() {
    const res = await fetch(`/api/workspaces/${workspaceId}/templates`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: "page",
        sourcePageId: initialPage.id,
        name: title.trim() || "Untitled Template",
        icon,
      }),
    });
    if (res.ok) {
      setTemplateSaved(true);
      window.setTimeout(() => setTemplateSaved(false), 2000);
    }
  }

  async function handleDuplicatePage() {
    const res = await fetch(`/api/workspaces/${workspaceId}/pages/${initialPage.id}/duplicate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ includeDatabaseRows: true }),
    });
    if (res.ok) {
      const data = (await res.json()) as { id: string };
      router.push(`/w/${workspaceId}/${data.id}`);
      router.refresh();
    }
  }

  const [title, setTitle] = React.useState(initialPage.title);
  const [icon, setIcon] = React.useState<string | null>(initialPage.icon);
  const [coverUrl, setCoverUrl] = React.useState<string | null>(initialPage.coverUrl);
  const [isFavorite, setIsFavorite] = React.useState(initialPage.isFavorite);
  const [saveState, setSaveState] = React.useState<"idle" | "saving" | "saved">("idle");
  const [emojiOpen, setEmojiOpen] = React.useState(false);
  const [coverMenuOpen, setCoverMenuOpen] = React.useState(false);
  const [uploadingCover, setUploadingCover] = React.useState(false);

  const debounceRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  React.useEffect(() => {
    return () => {
      if (debounceRef.current) {
        clearTimeout(debounceRef.current);
      }
    };
  }, []);

  function handleTitleChange(nextTitle: string) {
    setTitle(nextTitle);
    setSaveState("saving");
    updatePageLocal(initialPage.id, { title: nextTitle });

    if (debounceRef.current) {
      clearTimeout(debounceRef.current);
    }
    debounceRef.current = setTimeout(async () => {
      const ok = await savePageMeta(initialPage.id, { title: nextTitle });
      setSaveState(ok ? "saved" : "idle");
    }, 400);
  }

  async function handleSelectIcon(nextIcon: string | null) {
    setIcon(nextIcon);
    setEmojiOpen(false);
    setSaveState("saving");
    const ok = await savePageMeta(initialPage.id, { icon: nextIcon });
    setSaveState(ok ? "saved" : "idle");
  }

  async function handleSelectCover(nextCover: string | null) {
    setCoverUrl(nextCover);
    setCoverMenuOpen(false);
    setSaveState("saving");
    const ok = await savePageMeta(initialPage.id, { coverUrl: nextCover });
    setSaveState(ok ? "saved" : "idle");
  }

  async function handleCoverUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploadingCover(true);
    setCoverMenuOpen(false);
    try {
      const formData = new FormData();
      formData.append("cover", file);
      const res = await fetch(`/api/workspaces/${workspaceId}/pages/${initialPage.id}/cover`, {
        method: "POST",
        body: formData,
      });
      if (res.ok) {
        const data = (await res.json()) as { coverUrl: string };
        setCoverUrl(data.coverUrl);
        setSaveState("saved");
      }
    } finally {
      setUploadingCover(false);
    }
  }

  async function handleToggleFavorite() {
    setIsFavorite((prev) => !prev);
    await toggleFavorite(initialPage.id);
  }

  const isGradientCover = coverUrl?.startsWith("linear-gradient(") ?? false;

  return (
    <div className="mx-auto max-w-4xl space-y-6" data-page-id={initialPage.id}>
      {/* Breadcrumbs & Page Actions */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
        <nav
          aria-label="Breadcrumbs"
          data-testid="page-breadcrumbs"
          className="flex flex-wrap items-center gap-1 text-xs text-muted-foreground"
        >
          <Link href={`/w/${workspaceId}`} className="hover:text-foreground">
            Workspace
          </Link>
          {initialPage.breadcrumbs.map((crumb, idx) => {
            const isLast = idx === initialPage.breadcrumbs.length - 1;
            const label = isLast ? title || "Untitled" : crumb.title || "Untitled";
            const crumbIcon = isLast ? icon : crumb.icon;
            return (
              <React.Fragment key={crumb.id}>
                <ChevronRight className="h-3.5 w-3.5 shrink-0" />
                {isLast ? (
                  <span className="font-medium text-foreground">
                    {crumbIcon ? `${crumbIcon} ` : ""}
                    {label}
                  </span>
                ) : (
                  <Link href={`/w/${workspaceId}/${crumb.id}`} className="hover:text-foreground">
                    {crumbIcon ? `${crumbIcon} ` : ""}
                    {label}
                  </Link>
                )}
              </React.Fragment>
            );
          })}
        </nav>

        <div className="flex items-center gap-2">
          {saveState !== "idle" && (
            <span className="text-xs text-muted-foreground" data-testid="page-save-status">
              {saveState === "saving" ? "Saving..." : "Saved"}
            </span>
          )}
          <div className="relative">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setExportMenuOpen((prev) => !prev)}
              data-testid="page-export-button"
            >
              <Download className="h-4 w-4 text-muted-foreground" />
              Export
            </Button>
            {exportMenuOpen && (
              <div
                data-testid="page-export-menu"
                className="absolute right-0 top-full z-40 mt-1 w-40 rounded-md border border-border bg-background p-1 shadow-lg"
              >
                {(["markdown", "html", "pdf", "json"] as const).map((fmt) => (
                  <a
                    key={fmt}
                    href={`/api/workspaces/${workspaceId}/pages/${initialPage.id}/export?format=${fmt}`}
                    data-testid={`export-page-${fmt}`}
                    onClick={() => setExportMenuOpen(false)}
                    className="block rounded px-2.5 py-1.5 text-xs hover:bg-accent"
                  >
                    Export as {fmt.toUpperCase()}
                  </a>
                ))}
              </div>
            )}
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setHistoryOpen(true)}
            data-testid="page-history-button"
          >
            <History className="h-4 w-4 text-muted-foreground" />
            History
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setShareOpen(true)}
            data-testid="page-share-button"
          >
            <Share2 className="h-4 w-4 text-muted-foreground" />
            Share
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => void handleSaveAsTemplate()}
            data-testid="save-as-template-button"
          >
            <LayoutTemplate className="h-4 w-4 text-muted-foreground" />
            {templateSaved ? "Template saved" : "Save as template"}
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => void handleDuplicatePage()}
            data-testid="duplicate-page-button"
          >
            <Copy className="h-4 w-4 text-muted-foreground" />
            Duplicate
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => void handleToggleFavorite()}
            data-testid="page-favorite-toggle"
          >
            <Star
              className={cn(
                "h-4 w-4",
                isFavorite ? "fill-amber-400 text-amber-400" : "text-muted-foreground"
              )}
            />
            {isFavorite ? "Favorited" : "Favorite"}
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Move page to Trash"
            data-testid="page-archive-button"
            onClick={() => void archivePage(initialPage.id)}
          >
            <Trash2 className="h-4 w-4 text-muted-foreground hover:text-red-500" />
          </Button>
        </div>
      </div>

      {/* Cover Banner */}
      {coverUrl && (
        <div
          data-testid="page-cover-banner"
          className="relative h-40 w-full overflow-hidden rounded-lg border border-border"
          style={isGradientCover ? { background: coverUrl } : undefined}
        >
          {!isGradientCover && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={coverUrl} alt="Page cover" className="h-full w-full object-cover" />
          )}
          <div className="absolute bottom-2 right-2 flex gap-1.5">
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="bg-background/90"
              onClick={() => setCoverMenuOpen((prev) => !prev)}
            >
              Change cover
            </Button>
            <Button
              type="button"
              size="icon"
              variant="outline"
              className="bg-background/90"
              aria-label="Remove cover"
              onClick={() => void handleSelectCover(null)}
            >
              <X className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
      )}

      {/* Icon & Cover Controls */}
      <div className="relative space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setEmojiOpen((prev) => !prev)}
              data-testid="page-icon-trigger"
            >
              {icon ? (
                <span className="text-xl">{icon}</span>
              ) : (
                <>
                  <Smile className="h-4 w-4 text-muted-foreground" />
                  <span className="text-xs text-muted-foreground">Add icon</span>
                </>
              )}
            </Button>

            {emojiOpen && (
              <div
                data-testid="emoji-picker-popover"
                className="absolute left-0 top-full z-40 mt-1 w-56 rounded-lg border border-border bg-background p-2 shadow-lg"
              >
                <div className="grid grid-cols-6 gap-1">
                  {EMOJI_OPTIONS.map((emoji) => (
                    <button
                      key={emoji}
                      type="button"
                      onClick={() => void handleSelectIcon(emoji)}
                      className="flex h-8 w-8 items-center justify-center rounded text-lg hover:bg-accent cursor-pointer"
                    >
                      {emoji}
                    </button>
                  ))}
                </div>
                {icon && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="mt-2 w-full text-xs"
                    onClick={() => void handleSelectIcon(null)}
                  >
                    Remove icon
                  </Button>
                )}
              </div>
            )}
          </div>

          {!coverUrl && (
            <div className="relative">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setCoverMenuOpen((prev) => !prev)}
                data-testid="add-cover-button"
              >
                <ImageIcon className="h-4 w-4 text-muted-foreground" />
                <span className="text-xs text-muted-foreground">Add cover</span>
              </Button>
            </div>
          )}

          {coverMenuOpen && (
            <div
              data-testid="cover-picker-popover"
              className="absolute left-0 top-10 z-40 w-64 rounded-lg border border-border bg-background p-3 shadow-lg space-y-3"
            >
              <div className="text-xs font-medium text-muted-foreground">Cover presets</div>
              <div className="grid grid-cols-4 gap-2">
                {COVER_PRESETS.map((gradient, idx) => (
                  <button
                    key={gradient}
                    type="button"
                    aria-label={`Cover preset ${idx + 1}`}
                    onClick={() => void handleSelectCover(gradient)}
                    className="h-8 rounded border border-border cursor-pointer"
                    style={{ background: gradient }}
                  />
                ))}
              </div>
              <div className="border-t border-border pt-2">
                <label
                  htmlFor="cover-upload-input"
                  className="inline-flex h-8 w-full cursor-pointer items-center justify-center gap-2 rounded-md border border-border px-3 text-xs font-medium hover:bg-accent"
                >
                  <Upload className="h-3.5 w-3.5" />
                  {uploadingCover ? "Uploading..." : "Upload image"}
                </label>
                <input
                  id="cover-upload-input"
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  className="hidden"
                  onChange={handleCoverUpload}
                />
              </div>
            </div>
          )}
        </div>

        {/* Auto-saving Title */}
        <input
          type="text"
          value={title}
          onChange={(e) => handleTitleChange(e.target.value)}
          placeholder="Untitled"
          aria-label="Page title"
          data-testid="page-title-input"
          className="w-full bg-transparent text-4xl font-bold tracking-tight placeholder:text-muted-foreground/50 focus:outline-none"
        />
      </div>

      {/* Database Row Properties Panel */}
      {parentDatabase && (
        <RowPropertiesPanel
          workspaceId={workspaceId}
          rowId={initialPage.id}
          initialDatabase={parentDatabase}
        />
      )}

      {/* TipTap Block Editor */}
      <BlockEditor
        workspaceId={workspaceId}
        pageId={initialPage.id}
        initialContent={initialContent}
        onRequestComment={(quoted) => setQuotedCommentText(quoted)}
        restoredContent={restoredContent}
      />

      <CommentsPanel
        workspaceId={workspaceId}
        pageId={initialPage.id}
        initialQuotedText={quotedCommentText}
        onClearQuotedText={() => setQuotedCommentText(null)}
      />

      <HistoryPanel
        open={historyOpen}
        onClose={() => setHistoryOpen(false)}
        workspaceId={workspaceId}
        pageId={initialPage.id}
        onRestored={(doc) => {
          setRestoredContent({ key: Date.now(), doc });
          router.refresh();
        }}
      />

      <ShareDialog
        workspaceId={workspaceId}
        pageId={initialPage.id}
        open={shareOpen}
        onClose={() => setShareOpen(false)}
      />

      {initialBacklinks.length > 0 && (
        <section data-testid="page-backlinks" className="border-t border-border pt-4 space-y-2">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Backlinks ({initialBacklinks.length})
          </h2>
          <div className="flex flex-wrap gap-2">
            {initialBacklinks.map((link) => (
              <Link
                key={link.pageId}
                href={`/w/${workspaceId}/${link.pageId}`}
                data-testid={`backlink-${link.pageId}`}
                className="inline-flex items-center gap-1.5 rounded-md border border-border bg-muted/40 px-2.5 py-1 text-xs font-medium hover:bg-accent"
              >
                <span>{link.icon ?? "📄"}</span>
                <span>{link.title || "Untitled"}</span>
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
