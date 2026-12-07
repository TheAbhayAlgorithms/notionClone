"use client";

import * as React from "react";
import { Loader2, Sparkles, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { AiEditorAction } from "@/lib/ai";

interface AiAssistantPopoverProps {
  workspaceId: string;
  pageId: string;
  initialAction: AiEditorAction | null;
  selectedText: string;
  onInsert: (text: string) => void;
  onReplace: (text: string) => void;
  onClose: () => void;
}

export function AiAssistantPopover({
  workspaceId,
  pageId,
  initialAction,
  selectedText,
  onInsert,
  onReplace,
  onClose,
}: AiAssistantPopoverProps) {
  const [instruction, setInstruction] = React.useState("");
  const [output, setOutput] = React.useState("");
  const [streaming, setStreaming] = React.useState(
    Boolean(initialAction && initialAction !== "ask_ai")
  );
  const [error, setError] = React.useState<string | null>(null);

  const runStream = React.useCallback(
    async (action: AiEditorAction, text: string, customInstruction?: string) => {
      setStreaming(true);
      setOutput("");
      setError(null);
      try {
        const res = await fetch(`/api/workspaces/${workspaceId}/ai/generate`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            pageId,
            action,
            text,
            instruction: customInstruction,
          }),
        });
        if (!res.ok) {
          const errData = (await res.json().catch(() => ({}))) as { error?: string };
          throw new Error(errData.error ?? `HTTP ${res.status}`);
        }
        const reader = res.body?.getReader();
        if (!reader) return;
        const decoder = new TextDecoder();
        let buffer = "";
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split("\n\n");
          buffer = lines.pop() ?? "";
          for (const line of lines) {
            const trimmed = line.trim();
            if (!trimmed.startsWith("data:")) continue;
            const parsed = JSON.parse(trimmed.slice(5).trim()) as {
              chunk?: string;
              error?: string;
            };
            if (parsed.error) throw new Error(parsed.error);
            if (parsed.chunk) {
              setOutput((prev) => prev + parsed.chunk);
            }
          }
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : "AI request failed");
      } finally {
        setStreaming(false);
      }
    },
    [workspaceId, pageId]
  );

  React.useEffect(() => {
    if (!initialAction || initialAction === "ask_ai") return;
    let cancelled = false;
    void (async () => {
      try {
        const res = await fetch(`/api/workspaces/${workspaceId}/ai/generate`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            pageId,
            action: initialAction,
            text: selectedText,
          }),
        });
        if (!res.ok) {
          const errData = (await res.json().catch(() => ({}))) as { error?: string };
          throw new Error(errData.error ?? `HTTP ${res.status}`);
        }
        const reader = res.body?.getReader();
        if (!reader) return;
        const decoder = new TextDecoder();
        let buffer = "";
        while (!cancelled) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split("\n\n");
          buffer = lines.pop() ?? "";
          for (const line of lines) {
            const trimmed = line.trim();
            if (!trimmed.startsWith("data:")) continue;
            const parsed = JSON.parse(trimmed.slice(5).trim()) as {
              chunk?: string;
              error?: string;
            };
            if (parsed.error) throw new Error(parsed.error);
            if (parsed.chunk && !cancelled) {
              setOutput((prev) => prev + parsed.chunk);
            }
          }
        }
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : "AI request failed");
      } finally {
        if (!cancelled) setStreaming(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [initialAction, selectedText, workspaceId, pageId]);

  if (!initialAction) return null;

  return (
    <div
      data-testid="ai-assistant-popover"
      className="my-2 space-y-2.5 rounded-lg border border-primary/30 bg-background p-3 shadow-md"
    >
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-1.5 text-xs font-semibold">
          <Sparkles className="h-3.5 w-3.5 text-primary" />
          <span>Ask AI</span>
          <span
            data-testid="ai-generated-badge"
            className="rounded bg-primary/15 px-1.5 py-0.5 text-[10px] font-medium text-primary"
          >
            AI-generated
          </span>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label="Close AI assistant"
          onClick={onClose}
        >
          <X className="h-3.5 w-3.5" />
        </Button>
      </div>

      {initialAction === "ask_ai" && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (instruction.trim()) {
              void runStream("ask_ai", selectedText, instruction.trim());
            }
          }}
          className="flex gap-2"
        >
          <Input
            placeholder="Ask AI to write, brainstorm, or edit..."
            value={instruction}
            onChange={(e) => setInstruction(e.target.value)}
            data-testid="ask-ai-prompt-input"
          />
          <Button type="submit" size="sm" disabled={streaming} data-testid="ask-ai-submit">
            {streaming ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : "Generate"}
          </Button>
        </form>
      )}

      {streaming && !output && (
        <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
          Generating...
        </p>
      )}

      {error && <p className="text-xs text-red-500">{error}</p>}

      {output && (
        <div className="space-y-2">
          <div
            data-testid="ai-stream-output"
            className="whitespace-pre-wrap rounded border border-border bg-muted/30 p-2.5 text-sm"
          >
            {output}
          </div>
          <div className="flex flex-wrap gap-1.5">
            <Button
              type="button"
              size="sm"
              data-testid="ai-insert-button"
              onClick={() => onInsert(output)}
            >
              Insert
            </Button>
            {selectedText && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                data-testid="ai-replace-button"
                onClick={() => onReplace(output)}
              >
                Replace selection
              </Button>
            )}
            <Button
              type="button"
              size="sm"
              variant="ghost"
              data-testid="ai-discard-button"
              onClick={onClose}
            >
              Discard
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
