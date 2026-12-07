"use client";

import * as React from "react";
import Link from "next/link";
import { Home, Menu, PlusCircle, Search } from "lucide-react";
import { Sidebar, type ShellUser } from "@/components/shell/sidebar";
import { TopBar } from "@/components/shell/top-bar";
import { CommandPalette } from "@/components/workspace/command-palette";
import { ShortcutCheatsheetDialog } from "@/components/workspace/shortcut-cheatsheet-dialog";
import type { SwitcherWorkspace } from "@/components/workspace/workspace-switcher";

interface AppShellProps {
  children: React.ReactNode;
  currentWorkspace?: SwitcherWorkspace;
  workspaces?: SwitcherWorkspace[];
  user?: ShellUser;
}

export function AppShell({ children, currentWorkspace, workspaces, user }: AppShellProps) {
  const [isSidebarOpen, setIsSidebarOpen] = React.useState(true);
  const [paletteOpen, setPaletteOpen] = React.useState(false);
  const [shortcutsOpen, setShortcutsOpen] = React.useState(false);
  const touchStartRef = React.useRef<{ x: number; y: number } | null>(null);

  function handleTouchStart(e: React.TouchEvent) {
    const touch = e.touches[0];
    if (!touch) return;
    touchStartRef.current = { x: touch.clientX, y: touch.clientY };
  }

  function handleTouchEnd(e: React.TouchEvent) {
    const start = touchStartRef.current;
    const touch = e.changedTouches[0];
    touchStartRef.current = null;
    if (!start || !touch) return;

    const dx = touch.clientX - start.x;
    const dy = Math.abs(touch.clientY - start.y);
    if (dy > 50) return;

    if (dx > 60 && start.x < 48) {
      setIsSidebarOpen(true);
    } else if (dx < -60 && isSidebarOpen) {
      setIsSidebarOpen(false);
    }
  }

  return (
    <div
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      className="flex min-h-screen w-full bg-background text-foreground"
    >
      <Sidebar
        isOpen={isSidebarOpen}
        onClose={() => setIsSidebarOpen(false)}
        currentWorkspace={currentWorkspace}
        workspaces={workspaces}
        user={user}
      />
      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar
          isSidebarOpen={isSidebarOpen}
          onOpenSidebar={() => setIsSidebarOpen(true)}
          title={
            currentWorkspace
              ? `${currentWorkspace.icon ?? "📝"} ${currentWorkspace.name}`
              : "Workspace"
          }
          hasWorkspace={Boolean(currentWorkspace)}
          onOpenCommandPalette={() => setPaletteOpen(true)}
          onOpenShortcuts={() => setShortcutsOpen(true)}
        />
        <main data-testid="app-main" className="flex-1 overflow-y-auto p-6 pb-20 md:p-10 md:pb-10">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile navigation"
        data-testid="mobile-bottom-nav"
        className="fixed inset-x-0 bottom-0 z-40 flex h-14 items-center justify-around border-t border-border bg-background/95 backdrop-blur md:hidden"
      >
        <button
          type="button"
          onClick={() => setIsSidebarOpen((prev) => !prev)}
          data-testid="mobile-nav-sidebar"
          className="flex flex-col items-center gap-0.5 px-3 py-1 text-[10px] text-muted-foreground"
        >
          <Menu className="h-4 w-4" />
          <span>Pages</span>
        </button>
        {currentWorkspace && (
          <Link
            href={`/w/${currentWorkspace.id}`}
            data-testid="mobile-nav-home"
            className="flex flex-col items-center gap-0.5 px-3 py-1 text-[10px] text-muted-foreground"
          >
            <Home className="h-4 w-4" />
            <span>Home</span>
          </Link>
        )}
        <button
          type="button"
          onClick={() => setPaletteOpen(true)}
          data-testid="mobile-nav-search"
          className="flex flex-col items-center gap-0.5 px-3 py-1 text-[10px] text-muted-foreground"
        >
          <Search className="h-4 w-4" />
          <span>Search</span>
        </button>
        <Link
          href={currentWorkspace ? `/capture?workspaceId=${currentWorkspace.id}` : "/capture"}
          data-testid="mobile-nav-capture"
          className="flex flex-col items-center gap-0.5 px-3 py-1 text-[10px] text-muted-foreground"
        >
          <PlusCircle className="h-4 w-4" />
          <span>Capture</span>
        </Link>
      </nav>

      {currentWorkspace && workspaces && (
        <>
          <CommandPalette
            open={paletteOpen}
            onOpen={() => setPaletteOpen(true)}
            onClose={() => setPaletteOpen(false)}
            currentWorkspace={currentWorkspace}
            workspaces={workspaces}
          />
          <ShortcutCheatsheetDialog
            open={shortcutsOpen}
            onOpen={() => setShortcutsOpen(true)}
            onClose={() => setShortcutsOpen(false)}
          />
        </>
      )}
    </div>
  );
}
