"use client";

import * as React from "react";
import { HelpCircle, Menu, PanelLeft, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { OfflineSyncBadge } from "@/components/pwa/pwa-provider";
import { NotificationsInbox } from "@/components/shell/notifications-inbox";
import { ThemeToggle } from "@/components/shell/theme-toggle";

interface TopBarProps {
  isSidebarOpen: boolean;
  onOpenSidebar: () => void;
  title?: string;
  hasWorkspace?: boolean;
  onOpenCommandPalette?: () => void;
  onOpenShortcuts?: () => void;
}

export function TopBar({
  isSidebarOpen,
  onOpenSidebar,
  title = "Workspace",
  hasWorkspace = false,
  onOpenCommandPalette,
  onOpenShortcuts,
}: TopBarProps) {
  return (
    <header
      data-testid="app-topbar"
      className="flex h-12 shrink-0 items-center justify-between border-b border-border bg-background px-4"
    >
      <div className="flex items-center gap-2">
        {!isSidebarOpen && (
          <Button
            variant="ghost"
            size="icon"
            type="button"
            aria-label="Open sidebar"
            onClick={onOpenSidebar}
          >
            <PanelLeft className="hidden h-4 w-4 md:block" />
            <Menu className="h-4 w-4 md:hidden" />
          </Button>
        )}
        <span className="text-sm font-medium text-muted-foreground">{title}</span>
      </div>
      <div className="flex items-center gap-1.5">
        {hasWorkspace && onOpenCommandPalette && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onOpenCommandPalette}
            data-testid="open-command-palette"
            className="h-8 gap-2 text-xs text-muted-foreground"
          >
            <Search className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Search</span>
            <kbd className="rounded bg-muted px-1.5 py-0.5 font-mono text-[10px]">⌘K</kbd>
          </Button>
        )}
        {hasWorkspace && onOpenShortcuts && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Keyboard shortcuts"
            onClick={onOpenShortcuts}
            data-testid="open-shortcuts-dialog"
          >
            <HelpCircle className="h-4 w-4" />
          </Button>
        )}
        {hasWorkspace && <OfflineSyncBadge />}
        {hasWorkspace && <NotificationsInbox />}
        <ThemeToggle />
      </div>
    </header>
  );
}
