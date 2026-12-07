"use client";

import * as React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Camera, CheckCircle2, Link2, StickyNote } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { enqueueOfflineMutation } from "@/lib/offline/sync-queue";

function QuickCaptureForm() {
  const searchParams = useSearchParams();
  const initialUrl = searchParams.get("url") ?? "";
  const [workspaceId] = React.useState<string | undefined>(
    searchParams.get("workspaceId") ?? undefined
  );
  const [kind, setKind] = React.useState<"note" | "link" | "photo">(initialUrl ? "link" : "note");
  const [title, setTitle] = React.useState(searchParams.get("title") ?? "");
  const [text, setText] = React.useState(searchParams.get("text") ?? "");
  const [url, setUrl] = React.useState(initialUrl);
  const [imageUrl, setImageUrl] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);
  const [result, setResult] = React.useState<{
    inboxPageId?: string;
    workspaceId?: string;
    queuedOffline?: boolean;
  } | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    setResult(null);

    const payload = {
      workspaceId,
      kind,
      title: title.trim() || undefined,
      text: text.trim() || undefined,
      url: url.trim() || undefined,
      imageUrl: imageUrl.trim() || undefined,
    };

    try {
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        await enqueueOfflineMutation({
          url: "/api/capture",
          method: "POST",
          body: payload,
        });
        setResult({ queuedOffline: true });
        return;
      }

      const res = await fetch("/api/capture", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as {
        workspaceId?: string;
        inboxPageId?: string;
        error?: string;
      };
      if (!res.ok) {
        throw new Error(data.error ?? "Failed to save capture");
      }
      setResult({ workspaceId: data.workspaceId, inboxPageId: data.inboxPageId });
      setTitle("");
      setText("");
      setUrl("");
      setImageUrl("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to capture");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-md flex-col justify-center px-4 py-8">
      <div className="space-y-4 rounded-xl border border-border bg-background p-5 shadow-sm">
        <header className="space-y-1">
          <h1 className="text-lg font-semibold">Quick Capture</h1>
          <p className="text-xs text-muted-foreground">
            Save a note, link, or photo straight to your workspace Inbox page.
          </p>
        </header>

        <div className="flex gap-1.5">
          <Button
            type="button"
            size="sm"
            variant={kind === "note" ? "outline" : "ghost"}
            data-testid="capture-kind-note"
            onClick={() => setKind("note")}
          >
            <StickyNote className="h-3.5 w-3.5" />
            Note
          </Button>
          <Button
            type="button"
            size="sm"
            variant={kind === "link" ? "outline" : "ghost"}
            data-testid="capture-kind-link"
            onClick={() => setKind("link")}
          >
            <Link2 className="h-3.5 w-3.5" />
            Link
          </Button>
          <Button
            type="button"
            size="sm"
            variant={kind === "photo" ? "outline" : "ghost"}
            data-testid="capture-kind-photo"
            onClick={() => setKind("photo")}
          >
            <Camera className="h-3.5 w-3.5" />
            Photo
          </Button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <Input
            placeholder="Title (optional)"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            data-testid="capture-title-input"
          />

          {kind === "link" && (
            <Input
              type="url"
              required
              placeholder="https://example.com"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              data-testid="capture-url-input"
            />
          )}

          {kind === "photo" && (
            <Input
              placeholder="Image URL (e.g. https://... or /api/files/...)"
              required
              value={imageUrl}
              onChange={(e) => setImageUrl(e.target.value)}
              data-testid="capture-image-input"
            />
          )}

          <textarea
            rows={4}
            placeholder="Write a quick note or description..."
            value={text}
            onChange={(e) => setText(e.target.value)}
            data-testid="capture-text-input"
            className="w-full rounded-md border border-border bg-background p-2.5 text-sm"
          />

          <Button
            type="submit"
            disabled={submitting}
            data-testid="capture-submit-button"
            className="w-full"
          >
            {submitting ? "Saving..." : "Save to Inbox"}
          </Button>
        </form>

        {error && <p className="text-xs text-red-500">{error}</p>}

        {result && (
          <div
            data-testid="capture-success-banner"
            className="flex items-center justify-between rounded-md border border-emerald-500/40 bg-emerald-500/10 p-3 text-xs"
          >
            <span className="flex items-center gap-1.5">
              <CheckCircle2 className="h-4 w-4 text-emerald-500" />
              {result.queuedOffline ? "Queued offline — will sync when online" : "Saved to Inbox!"}
            </span>
            {result.workspaceId && result.inboxPageId && (
              <Link
                href={`/w/${result.workspaceId}/${result.inboxPageId}`}
                data-testid="capture-open-inbox-link"
                className="font-medium text-primary underline"
              >
                Open Inbox
              </Link>
            )}
          </div>
        )}
      </div>
    </main>
  );
}

export default function CapturePage() {
  return (
    <React.Suspense fallback={<div className="p-6 text-sm text-muted-foreground">Loading...</div>}>
      <QuickCaptureForm />
    </React.Suspense>
  );
}
