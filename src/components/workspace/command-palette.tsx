"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import {
  ArrowRightLeft,
  Clock,
  FilePlus2,
  Moon,
  Search,
  SlidersHorizontal,
  Sun,
  X,
} from "lucide-react";
import { Input } from "@/components/ui/input";
import { useWorkspacePages } from "@/components/workspace/workspace-pages-context";
import type { SwitcherWorkspace } from "@/components/workspace/workspace-switcher";
import type { SearchFilterKind, SearchHit } from "@/lib/search-provider";
import { cn } from "@/lib/utils";
import type { QuickFindMember, QuickFindPage } from "@/server/services/quick-find";

function renderHighlightedSnippet(snippet: string): React.ReactNode {
  const parts = snippet.split(/(<mark>.*?<\/mark>)/g);
  return parts.map((part, i) => {
    if (part.startsWith("<mark>") && part.endsWith("</mark>")) {
      return (
        <mark
          key={i}
          className="rounded bg-amber-200/70 px-0.5 text-foreground dark:bg-amber-500/30"
        >
          {part.slice(6, -7)}
        </mark>
      );
    }
    return <React.Fragment key={i}>{part}</React.Fragment>;
  });
}

interface PaletteItem {
  id: string;
  title: string;
  subtitle?: string;
  breadcrumb?: string;
  snippet?: string;
  group: "Recent searches" | "Recent pages" | "Pages" | "Actions" | "Switch workspace";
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
  const [searchHits, setSearchHits] = React.useState<SearchHit[]>([]);
  const [members, setMembers] = React.useState<QuickFindMember[]>([]);
  const [filtersOpen, setFiltersOpen] = React.useState(false);
  const [filterKind, setFilterKind] = React.useState<SearchFilterKind>("all");
  const [filterCreatedBy, setFilterCreatedBy] = React.useState("");
  const [filterDateFrom, setFilterDateFrom] = React.useState("");
  const [filterDateTo, setFilterDateTo] = React.useState("");
  const [filterInPageId, setFilterInPageId] = React.useState("");
  const [recentSearches, setRecentSearches] = React.useState<string[]>(() => {
    if (typeof window === "undefined") return [];
    try {
      const raw = window.localStorage.getItem(`recent-searches-${workspaceId}`);
      if (!raw) return [];
      const parsed = JSON.parse(raw) as unknown;
      return Array.isArray(parsed)
        ? parsed.filter((s): s is string => typeof s === "string").slice(0, 5)
        : [];
    } catch {
      return [];
    }
  });
  const [selectedIndex, setSelectedIndex] = React.useState(0);

  const hasActiveFilters =
    filterKind !== "all" ||
    Boolean(filterCreatedBy) ||
    Boolean(filterDateFrom) ||
    Boolean(filterDateTo) ||
    Boolean(filterInPageId);

  const recordRecentSearch = React.useCallback(
    (term: string) => {
      const clean = term.trim();
      if (!clean || typeof window === "undefined") return;
      setRecentSearches((prev) => {
        const next = [clean, ...prev.filter((x) => x !== clean)].slice(0, 5);
        try {
          window.localStorage.setItem(`recent-searches-${workspaceId}`, JSON.stringify(next));
        } catch {
          // ignore
        }
        return next;
      });
    },
    [workspaceId]
  );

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
      if (query.trim() || hasActiveFilters) {
        const params = new URLSearchParams();
        params.set("q", query);
        if (filterKind !== "all") params.set("type", filterKind);
        if (filterCreatedBy) params.set("createdBy", filterCreatedBy);
        if (filterDateFrom) params.set("dateFrom", filterDateFrom);
        if (filterDateTo) params.set("dateTo", filterDateTo);
        if (filterInPageId) params.set("inPageId", filterInPageId);

        const res = await fetch(`/api/workspaces/${workspaceId}/search?${params.toString()}`);
        if (res.ok && !cancelled) {
          const data = (await res.json()) as { hits: SearchHit[] };
          setSearchHits(data.hits);
        }
      } else {
        const res = await fetch(
          `/api/workspaces/${workspaceId}/quick-find?q=${encodeURIComponent(query)}`
        );
        if (res.ok && !cancelled) {
          const data = (await res.json()) as {
            pages: QuickFindPage[];
            members: QuickFindMember[];
          };
          setSearchPages(data.pages);
          setMembers(data.members);
        }
      }
    }, 60);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [
    open,
    query,
    workspaceId,
    hasActiveFilters,
    filterKind,
    filterCreatedBy,
    filterDateFrom,
    filterDateTo,
    filterInPageId,
  ]);

  const items = React.useMemo<PaletteItem[]>(() => {
    const trimmed = query.trim();
    const qLower = trimmed.toLowerCase();
    const list: PaletteItem[] = [];

    if (!trimmed && !hasActiveFilters) {
      for (const term of recentSearches) {
        list.push({
          id: `recent-search-${term}`,
          title: term,
          subtitle: "Recent search",
          group: "Recent searches",
          icon: <Clock className="h-3.5 w-3.5" />,
          onSelect: () => {
            setQuery(term);
            setSelectedIndex(0);
          },
        });
      }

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
      for (const hit of searchHits) {
        const breadcrumbStr =
          hit.breadcrumb.length > 0
            ? hit.breadcrumb.map((b) => b.title || "Untitled").join(" / ")
            : undefined;
        list.push({
          id: `page-${hit.id}`,
          title: hit.title || "Untitled",
          subtitle: new Date(hit.updatedAt).toLocaleDateString(),
          breadcrumb: breadcrumbStr,
          snippet: hit.snippet,
          group: "Pages",
          icon: (
            <span className="text-sm">{hit.icon ?? (hit.kind === "database" ? "🗃️" : "📄")}</span>
          ),
          onSelect: () => {
            if (trimmed) recordRecentSearch(trimmed);
            onClose();
            router.push(`/w/${workspaceId}/${hit.id}`);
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
    hasActiveFilters,
    recentSearches,
    recent,
    searchPages,
    searchHits,
    workspaces,
    currentWorkspace.id,
    resolvedTheme,
    setTheme,
    createPage,
    recordRecentSearch,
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
            onClick={() => setFiltersOpen((prev) => !prev)}
            aria-label="Toggle search filters"
            data-testid="search-filters-toggle"
            className={cn(
              "flex h-6 w-6 items-center justify-center rounded hover:bg-accent cursor-pointer",
              hasActiveFilters && "bg-accent text-foreground"
            )}
          >
            <SlidersHorizontal className="h-3.5 w-3.5 text-muted-foreground" />
          </button>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close command palette"
            className="flex h-6 w-6 items-center justify-center rounded hover:bg-accent cursor-pointer"
          >
            <X className="h-4 w-4 text-muted-foreground" />
          </button>
        </div>

        {filtersOpen && (
          <div
            data-testid="search-filters-bar"
            className="flex flex-wrap items-center gap-2 border-b border-border bg-muted/30 px-3 py-2 text-xs"
          >
            <select
              aria-label="Filter by type"
              value={filterKind}
              onChange={(e) => setFilterKind(e.target.value as SearchFilterKind)}
              data-testid="search-filter-type"
              className="h-7 rounded border border-border bg-background px-1.5 text-xs"
            >
              <option value="all">All types</option>
              <option value="page">Pages</option>
              <option value="database">Databases</option>
              <option value="row">Database rows</option>
            </select>

            <select
              aria-label="Filter by creator"
              value={filterCreatedBy}
              onChange={(e) => setFilterCreatedBy(e.target.value)}
              data-testid="search-filter-creator"
              className="h-7 rounded border border-border bg-background px-1.5 text-xs"
            >
              <option value="">Created by: Anyone</option>
              {members.map((m) => (
                <option key={m.userId} value={m.userId}>
                  {m.name ?? m.email}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by parent page or database"
              value={filterInPageId}
              onChange={(e) => setFilterInPageId(e.target.value)}
              data-testid="search-filter-in-page"
              className="h-7 max-w-[140px] rounded border border-border bg-background px-1.5 text-xs"
            >
              <option value="">In: Anywhere</option>
              {searchPages.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title || "Untitled"}
                </option>
              ))}
            </select>

            <Input
              type="date"
              aria-label="Updated after"
              value={filterDateFrom}
              onChange={(e) => setFilterDateFrom(e.target.value)}
              className="h-7 w-32 text-xs"
              data-testid="search-filter-date-from"
            />
            <Input
              type="date"
              aria-label="Updated before"
              value={filterDateTo}
              onChange={(e) => setFilterDateTo(e.target.value)}
              className="h-7 w-32 text-xs"
              data-testid="search-filter-date-to"
            />
          </div>
        )}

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
                    <span className="flex min-w-0 flex-col gap-0.5">
                      <span className="flex min-w-0 items-center gap-2.5">
                        <span className="shrink-0 text-muted-foreground">{item.icon}</span>
                        <span className="truncate font-medium">{item.title}</span>
                        {item.breadcrumb && (
                          <span className="truncate text-[11px] text-muted-foreground">
                            {item.breadcrumb}
                          </span>
                        )}
                      </span>
                      {item.snippet && (
                        <span className="truncate pl-6 text-xs text-muted-foreground">
                          {renderHighlightedSnippet(item.snippet)}
                        </span>
                      )}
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
