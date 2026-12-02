"use client";

import * as React from "react";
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

  return (
    <div className="flex min-h-screen w-full bg-background text-foreground">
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
        <main data-testid="app-main" className="flex-1 overflow-y-auto p-6 md:p-10">
          {children}
        </main>
      </div>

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
