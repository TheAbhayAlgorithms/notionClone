"use client";

import * as React from "react";
import { Menu, PanelLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ThemeToggle } from "@/components/shell/theme-toggle";

interface TopBarProps {
  isSidebarOpen: boolean;
  onOpenSidebar: () => void;
  title?: string;
}

export function TopBar({ isSidebarOpen, onOpenSidebar, title = "Workspace" }: TopBarProps) {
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
      <div className="flex items-center gap-2">
        <ThemeToggle />
      </div>
    </header>
  );
}
