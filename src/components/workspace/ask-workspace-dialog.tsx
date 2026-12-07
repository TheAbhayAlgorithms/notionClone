"use client";

import * as React from "react";
import Link from "next/link";
import { Loader2, Sparkles, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

interface AskWorkspaceDialogProps {
  open: boolean;
  onClose: () => void;
  workspaceId: string;
}

export function AskWorkspaceDialog({ open, onClose, workspaceId }: AskWorkspaceDialogProps) {
  const [question, setQuestion] = React.useState("");
  const [loading, setLoading] = React.useState(false);
  const [answer, setAnswer] = React.useState<string | null>(null);
  const [sources, setSources] = React.useState<Array<{ pageId: string; title: string }>>([]);
  const [error, setError] = React.useState<string | null>(null);

  if (!open) return null;

  async function handleAsk(e: React.FormEvent) {
    e.preventDefault();
    if (!question.trim()) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/workspaces/${workspaceId}/ai/ask`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: question.trim() }),
      });
      const data = (await res.json()) as {
        answer?: string;
        sources?: Array<{ pageId: string; title: string }>;
        error?: string;
      };
      if (!res.ok) throw new Error(data.error ?? "Failed to ask workspace");
      setAnswer(data.answer ?? "");
      setSources(data.sources ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to ask workspace");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      onClick={onClose}
      data-testid="ask-workspace-backdrop"
    >
      <div
        role="dialog"
        aria-label="Ask your workspace"
        data-testid="ask-workspace-dialog"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg rounded-lg border border-border bg-background p-4 shadow-xl space-y-3"
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm font-semibold">
            <Sparkles className="h-4 w-4 text-primary" />
            <span>Ask your workspace</span>
            <span className="rounded bg-primary/15 px-1.5 py-0.5 text-[10px] font-medium text-primary">
              AI-generated
            </span>
          </div>
          <Button type="button" variant="ghost" size="icon" onClick={onClose}>
            <X className="h-4 w-4" />
          </Button>
        </div>

        <form onSubmit={handleAsk} className="flex gap-2">
          <Input
            placeholder="Ask a question across your accessible pages..."
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            data-testid="ask-workspace-input"
          />
          <Button type="submit" disabled={loading} data-testid="ask-workspace-submit">
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : "Ask"}
          </Button>
        </form>

        {error && <p className="text-xs text-red-500">{error}</p>}

        {answer !== null && (
          <div className="space-y-2 rounded-md border border-border bg-muted/30 p-3 text-sm">
            <p data-testid="ask-workspace-answer" className="whitespace-pre-wrap">
              {answer}
            </p>
            {sources.length > 0 && (
              <div className="space-y-1 border-t border-border pt-2 text-xs">
                <span className="font-medium text-muted-foreground">Sources:</span>
                <div className="flex flex-wrap gap-1.5">
                  {sources.map((s) => (
                    <Link
                      key={s.pageId}
                      href={`/w/${workspaceId}/${s.pageId}`}
                      onClick={onClose}
                      data-testid={`ask-source-${s.pageId}`}
                      className="rounded border border-border bg-background px-2 py-0.5 hover:bg-accent"
                    >
                      📄 {s.title}
                    </Link>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
