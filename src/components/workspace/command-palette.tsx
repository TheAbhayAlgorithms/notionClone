"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import { ArrowRightLeft, FilePlus2, Moon, Search, Sun, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { useWorkspacePages } from "@/components/workspace/workspace-pages-context";
import type { SwitcherWorkspace } from "@/components/workspace/workspace-switcher";
import { cn } from "@/lib/utils";
import type { QuickFindPage } from "@/server/services/quick-find";

interface PaletteItem {
  id: string;
  title: string;
  subtitle?: string;
  group: "Recent pages" | "Pages" | "Actions" | "Switch workspace";
  icon: React.ReactNode;
  onSelect: () => void;
}

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  onOpen: () => void;
  currentWorkspace: SwitcherWorkspace;
  workspaces: SwitcherWorkspace[];
}

export function CommandPalette({
  open,
  onClose,
  onOpen,
  currentWorkspace,
  workspaces,
}: CommandPaletteProps) {
  const router = useRouter();
  const { resolvedTheme, setTheme } = useTheme();
  const { workspaceId, recent, createPage } = useWorkspacePages();

  const [query, setQuery] = React.useState("");
  const [searchPages, setSearchPages] = React.useState<QuickFindPage[]>([]);
  const [selectedIndex, setSelectedIndex] = React.useState(0);

  const handleClose = React.useCallback(() => {
    setQuery("");
    setSelectedIndex(0);
    onClose();
  }, [onClose]);

  React.useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        if (open) {
          handleClose();
        } else {
          onOpen();
        }
      } else if (e.key === "Escape" && open) {
        e.preventDefault();
        handleClose();
      }
    }
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [open, onOpen, handleClose]);

  React.useEffect(() => {
    if (!open) {
      return;
    }

    let cancelled = false;
    const timer = setTimeout(async () => {
      const res = await fetch(
        `/api/workspaces/${workspaceId}/quick-find?q=${encodeURIComponent(query)}`
      );
      if (res.ok && !cancelled) {
        const data = (await res.json()) as { pages: QuickFindPage[] };
        setSearchPages(data.pages);
      }
    }, 60);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [open, query, workspaceId]);

  const items = React.useMemo<PaletteItem[]>(() => {
    const trimmed = query.trim();
    const qLower = trimmed.toLowerCase();
    const list: PaletteItem[] = [];

    if (!trimmed) {
      // Recent items first
      const seen = new Set<string>();
      for (const p of recent) {
        seen.add(p.id);
        list.push({
          id: `recent-${p.id}`,
          title: p.title || "Untitled",
          subtitle: "Recent",
          group: "Recent pages",
          icon: <span className="text-sm">{p.icon ?? "📄"}</span>,
          onSelect: () => {
            onClose();
            router.push(`/w/${workspaceId}/${p.id}`);
          },
        });
      }
      for (const p of searchPages) {
        if (seen.has(p.id)) continue;
        list.push({
          id: `page-${p.id}`,
          title: p.title || "Untitled",
          group: "Pages",
          icon: <span className="text-sm">{p.icon ?? "📄"}</span>,
          onSelect: () => {
            onClose();
            router.push(`/w/${workspaceId}/${p.id}`);
          },
        });
      }
    } else {
      for (const p of searchPages) {
        list.push({
          id: `page-${p.id}`,
          title: p.title || "Untitled",
          group: "Pages",
          icon: <span className="text-sm">{p.icon ?? "📄"}</span>,
          onSelect: () => {
            onClose();
            router.push(`/w/${workspaceId}/${p.id}`);
          },
        });
      }
    }

    const actions: PaletteItem[] = [
      {
        id: "action-create-page",
        title: trimmed ? `Create new page "${trimmed}"` : "Create new page",
        group: "Actions",
        icon: <FilePlus2 className="h-4 w-4" />,
        onSelect: () => {
          onClose();
          void createPage(null);
        },
      },
      {
        id: "action-toggle-theme",
        title: `Toggle theme (currently ${resolvedTheme === "dark" ? "dark" : "light"})`,
        group: "Actions",
        icon: resolvedTheme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />,
        onSelect: () => {
          setTheme(resolvedTheme === "dark" ? "light" : "dark");
          onClose();
        },
      },
    ];

    for (const action of actions) {
      if (!qLower || action.title.toLowerCase().includes(qLower)) {
        list.push(action);
      }
    }

    for (const ws of workspaces) {
      if (ws.id === currentWorkspace.id) continue;
      if (
        !qLower ||
        ws.name.toLowerCase().includes(qLower) ||
        "switch workspace".includes(qLower)
      ) {
        list.push({
          id: `ws-${ws.id}`,
          title: `Switch to ${ws.icon ?? "📝"} ${ws.name}`,
          subtitle: ws.role,
          group: "Switch workspace",
          icon: <ArrowRightLeft className="h-4 w-4" />,
          onSelect: () => {
            onClose();
            router.push(`/w/${ws.id}`);
          },
        });
      }
    }

    return list;
  }, [
    query,
    recent,
    searchPages,
    workspaces,
    currentWorkspace.id,
    resolvedTheme,
    setTheme,
    createPage,
    onClose,
    router,
    workspaceId,
  ]);

  if (!open) return null;

  const safeSelected = Math.min(selectedIndex, Math.max(0, items.length - 1));

  function handleInputKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setSelectedIndex((prev) => (items.length ? (prev + 1) % items.length : 0));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setSelectedIndex((prev) => (items.length ? (prev + items.length - 1) % items.length : 0));
    } else if (e.key === "Enter") {
      const chosen = items[safeSelected];
      if (chosen) {
        e.preventDefault();
        chosen.onSelect();
      }
    }
  }

  const grouped = new Map<string, Array<{ item: PaletteItem; flatIndex: number }>>();
  items.forEach((item, flatIndex) => {
    const arr = grouped.get(item.group) ?? [];
    arr.push({ item, flatIndex });
    grouped.set(item.group, arr);
  });

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/40 p-4 pt-20"
      onClick={handleClose}
      data-testid="command-palette-backdrop"
    >
      <div
        role="dialog"
        aria-label="Command palette"
        data-testid="command-palette"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg overflow-hidden rounded-xl border border-border bg-background shadow-2xl"
      >
        <div className="flex items-center gap-2 border-b border-border px-3 py-2">
          <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelectedIndex(0);
            }}
            onKeyDown={handleInputKeyDown}
            placeholder="Search pages, create page, switch workspace, toggle theme..."
            autoFocus
            data-testid="command-palette-input"
            className="border-0 shadow-none focus-visible:ring-0"
          />
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close command palette"
            className="flex h-6 w-6 items-center justify-center rounded hover:bg-accent cursor-pointer"
          >
            <X className="h-4 w-4 text-muted-foreground" />
          </button>
        </div>

        <div className="max-h-80 overflow-y-auto p-2">
          {items.length === 0 ? (
            <p className="py-6 text-center text-xs text-muted-foreground">No matching results.</p>
          ) : (
            Array.from(grouped.entries()).map(([groupName, entries]) => (
              <div key={groupName} className="mb-2 last:mb-0">
                <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                  {groupName}
                </div>
                {entries.map(({ item, flatIndex }) => (
                  <button
                    key={item.id}
                    type="button"
                    data-testid={`command-palette-item-${item.id}`}
                    onMouseEnter={() => setSelectedIndex(flatIndex)}
                    onClick={item.onSelect}
                    className={cn(
                      "flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-2 text-left text-sm cursor-pointer",
                      flatIndex === safeSelected
                        ? "bg-accent text-accent-foreground"
                        : "hover:bg-accent/50"
                    )}
                  >
                    <span className="flex min-w-0 items-center gap-2.5">
                      <span className="shrink-0 text-muted-foreground">{item.icon}</span>
                      <span className="truncate">{item.title}</span>
                    </span>
                    {item.subtitle && (
                      <span className="shrink-0 text-xs capitalize text-muted-foreground">
                        {item.subtitle}
                      </span>
                    )}
                  </button>
                ))}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
