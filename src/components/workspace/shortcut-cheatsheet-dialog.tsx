"use client";

import * as React from "react";
import { Keyboard, X } from "lucide-react";
import { Button } from "@/components/ui/button";

const SHORTCUT_GROUPS: ReadonlyArray<{
  group: string;
  items: ReadonlyArray<{ keys: string; description: string }>;
}> = [
  {
    group: "Navigation & Palette",
    items: [
      { keys: "Cmd / Ctrl + K", description: "Open command palette" },
      { keys: "Cmd / Ctrl + /", description: "Open keyboard shortcuts" },
    ],
  },
  {
    group: "Editor Triggers",
    items: [
      { keys: "/", description: "Open slash block menu" },
      { keys: "@", description: "Mention person, page, or date" },
      { keys: "[[", description: "Link to a page (creates backlink)" },
    ],
  },
  {
    group: "Markdown Shortcuts",
    items: [
      { keys: "# / ## / ###", description: "Heading 1 / 2 / 3" },
      { keys: "-  or  1.", description: "Bulleted or numbered list" },
      { keys: "[] ", description: "To-do checkbox" },
      { keys: "> ", description: "Quote block" },
      { keys: "---", description: "Divider" },
      { keys: "```", description: "Code block" },
    ],
  },
  {
    group: "Editing & Formatting",
    items: [
      { keys: "Cmd / Ctrl + B / I / U", description: "Bold / Italic / Underline" },
      { keys: "Cmd / Ctrl + Enter", description: "Toggle to-do checkbox" },
      { keys: "Tab / Shift + Tab", description: "Indent or outdent block / list" },
      { keys: "Cmd / Ctrl + Z", description: "Undo" },
    ],
  },
];

interface ShortcutCheatsheetDialogProps {
  open: boolean;
  onOpen: () => void;
  onClose: () => void;
}

export function ShortcutCheatsheetDialog({ open, onOpen, onClose }: ShortcutCheatsheetDialogProps) {
  React.useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key === "/") {
        e.preventDefault();
        if (open) {
          onClose();
        } else {
          onOpen();
        }
      } else if (e.key === "Escape" && open) {
        e.preventDefault();
        onClose();
      }
    }
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [open, onOpen, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      onClick={onClose}
      data-testid="shortcut-cheatsheet-backdrop"
    >
      <div
        role="dialog"
        aria-label="Keyboard shortcuts"
        data-testid="shortcut-cheatsheet-dialog"
        onClick={(e) => e.stopPropagation()}
        className="max-h-[85vh] w-full max-w-lg overflow-y-auto rounded-xl border border-border bg-background p-5 shadow-2xl space-y-5"
      >
        <div className="flex items-center justify-between border-b border-border pb-3">
          <div className="flex items-center gap-2">
            <Keyboard className="h-4 w-4 text-muted-foreground" />
            <h2 className="text-base font-semibold">Keyboard shortcuts</h2>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Close keyboard shortcuts"
            onClick={onClose}
          >
            <X className="h-4 w-4" />
          </Button>
        </div>

        <div className="space-y-4">
          {SHORTCUT_GROUPS.map((section) => (
            <div key={section.group} className="space-y-1.5">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                {section.group}
              </h3>
              <div className="divide-y divide-border/60 rounded-lg border border-border">
                {section.items.map((item) => (
                  <div
                    key={item.keys}
                    className="flex items-center justify-between px-3 py-2 text-sm"
                  >
                    <span>{item.description}</span>
                    <kbd className="rounded border border-border bg-muted px-2 py-0.5 font-mono text-xs">
                      {item.keys}
                    </kbd>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
