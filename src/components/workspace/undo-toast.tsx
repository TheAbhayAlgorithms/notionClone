"use client";

import * as React from "react";
import { RotateCcw, X } from "lucide-react";
import { Button } from "@/components/ui/button";

export interface UndoToastItem {
  id: string;
  message: string;
  onUndo: () => Promise<void> | void;
}

interface UndoToastProps {
  toast: UndoToastItem | null;
  onDismiss: () => void;
}

export function UndoToast({ toast, onDismiss }: UndoToastProps) {
  const [undoing, setUndoing] = React.useState(false);

  React.useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => {
      onDismiss();
    }, 10_000);
    return () => window.clearTimeout(timer);
  }, [toast, onDismiss]);

  if (!toast) return null;

  async function handleUndo() {
    if (!toast || undoing) return;
    setUndoing(true);
    try {
      await toast.onUndo();
    } finally {
      setUndoing(false);
      onDismiss();
    }
  }

  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="undo-toast"
      className="fixed bottom-4 right-4 z-50 flex items-center gap-3 rounded-lg border border-border bg-background px-4 py-2.5 text-sm shadow-lg"
    >
      <span className="max-w-xs truncate text-foreground">{toast.message}</span>
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={undoing}
        data-testid="undo-toast-action"
        onClick={() => void handleUndo()}
      >
        <RotateCcw className="h-3.5 w-3.5" />
        Undo
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        aria-label="Dismiss notification"
        onClick={onDismiss}
      >
        <X className="h-3.5 w-3.5" />
      </Button>
    </div>
  );
}
