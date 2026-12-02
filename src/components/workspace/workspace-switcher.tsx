"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, ChevronsUpDown, Plus, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export interface SwitcherWorkspace {
  id: string;
  name: string;
  icon: string | null;
  role: string;
}

interface WorkspaceSwitcherProps {
  currentWorkspace: SwitcherWorkspace;
  workspaces: SwitcherWorkspace[];
}

export function WorkspaceSwitcher({ currentWorkspace, workspaces }: WorkspaceSwitcherProps) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [creating, setCreating] = React.useState(false);
  const [newName, setNewName] = React.useState("");
  const [newIcon, setNewIcon] = React.useState("🚀");
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const containerRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    function handleOutsideClick(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
        setCreating(false);
      }
    }
    if (open) {
      document.addEventListener("mousedown", handleOutsideClick);
    }
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, [open]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed) return;

    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/workspaces", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: trimmed, icon: newIcon.trim() || "📝" }),
      });

      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(data.error ?? "Failed to create workspace");
      }

      const data = (await res.json()) as { workspace: { id: string } };
      setNewName("");
      setCreating(false);
      setOpen(false);
      router.push(`/w/${data.workspace.id}`);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create workspace");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div ref={containerRef} className="relative min-w-0 flex-1">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        data-testid="workspace-switcher-trigger"
        className="flex w-full items-center justify-between gap-2 rounded-md px-2 py-1 text-left text-sm font-semibold hover:bg-accent cursor-pointer"
      >
        <span className="flex min-w-0 items-center gap-2">
          <span className="shrink-0">{currentWorkspace.icon ?? "📝"}</span>
          <span className="truncate">{currentWorkspace.name}</span>
        </span>
        <ChevronsUpDown className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
      </button>

      {open && (
        <div
          data-testid="workspace-switcher-menu"
          className="absolute left-0 top-full z-50 mt-1 w-64 rounded-lg border border-border bg-background p-2 shadow-lg"
        >
          <div className="mb-1 px-2 py-1 text-xs font-medium text-muted-foreground">Workspaces</div>
          <div className="max-h-52 space-y-0.5 overflow-y-auto">
            {workspaces.map((ws) => (
              <Link
                key={ws.id}
                href={`/w/${ws.id}`}
                onClick={() => setOpen(false)}
                data-testid={`workspace-option-${ws.id}`}
                className="flex items-center justify-between rounded-md px-2 py-1.5 text-sm hover:bg-accent"
              >
                <span className="flex min-w-0 items-center gap-2">
                  <span>{ws.icon ?? "📝"}</span>
                  <span className="truncate">{ws.name}</span>
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="text-[11px] capitalize text-muted-foreground">{ws.role}</span>
                  {ws.id === currentWorkspace.id && <Check className="h-3.5 w-3.5" />}
                </span>
              </Link>
            ))}
          </div>

          <div className="my-1.5 border-t border-border" />

          {!creating ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="w-full justify-start"
              data-testid="new-workspace-button"
              onClick={() => setCreating(true)}
            >
              <Plus className="h-4 w-4" />
              New workspace
            </Button>
          ) : (
            <form onSubmit={handleCreate} className="space-y-2 p-1">
              <div className="flex gap-1.5">
                <Input
                  value={newIcon}
                  onChange={(e) => setNewIcon(e.target.value)}
                  className="w-12 text-center"
                  maxLength={4}
                  aria-label="Workspace icon"
                />
                <Input
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Workspace name"
                  required
                  autoFocus
                  data-testid="switcher-new-workspace-name"
                />
              </div>
              {error && <p className="text-xs text-red-500">{error}</p>}
              <div className="flex justify-end gap-1.5">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setCreating(false);
                    setError(null);
                  }}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  size="sm"
                  disabled={submitting}
                  data-testid="switcher-create-workspace-submit"
                >
                  {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  Create
                </Button>
              </div>
            </form>
          )}
        </div>
      )}
    </div>
  );
}
