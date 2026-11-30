"use client";

import * as React from "react";
import { PanelLeftClose } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface SidebarProps {
  isOpen: boolean;
  onClose: () => void;
}

export function Sidebar({ isOpen, onClose }: SidebarProps) {
  return (
    <>
      {isOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/40 md:hidden"
          onClick={onClose}
          aria-hidden="true"
        />
      )}
      <aside
        data-testid="app-sidebar"
        aria-label="Workspace sidebar"
        className={cn(
          "fixed inset-y-0 left-0 z-40 flex w-64 shrink-0 flex-col border-r border-border bg-sidebar text-sidebar-foreground transition-all duration-200 md:static",
          isOpen ? "translate-x-0" : "-translate-x-full md:hidden"
        )}
      >
        <div className="flex h-12 items-center justify-between border-b border-border px-3">
          <span className="text-sm font-semibold tracking-tight">NotionClone</span>
          <Button
            variant="ghost"
            size="icon"
            type="button"
            aria-label="Collapse sidebar"
            onClick={onClose}
          >
            <PanelLeftClose className="h-4 w-4" />
          </Button>
        </div>
        <div className="flex-1 overflow-y-auto p-3">
          <p className="text-xs text-muted-foreground">
            Sidebar ready. Pages and workspace switcher will appear in upcoming modules.
          </p>
        </div>
      </aside>
    </>
  );
}
