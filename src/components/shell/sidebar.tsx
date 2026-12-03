"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut } from "next-auth/react";
import {
  Home,
  LayoutTemplate,
  LogOut,
  PanelLeftClose,
  Search,
  Settings,
  Users,
} from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  WorkspaceSwitcher,
  type SwitcherWorkspace,
} from "@/components/workspace/workspace-switcher";
import { SidebarPageTree } from "@/components/workspace/sidebar-page-tree";
import { cn } from "@/lib/utils";

export interface ShellUser {
  id: string;
  name: string | null;
  email: string;
  avatarUrl: string | null;
}

interface SidebarProps {
  isOpen: boolean;
  onClose: () => void;
  currentWorkspace?: SwitcherWorkspace;
  workspaces?: SwitcherWorkspace[];
  user?: ShellUser;
}

export function Sidebar({ isOpen, onClose, currentWorkspace, workspaces, user }: SidebarProps) {
  const pathname = usePathname();

  const navItems = currentWorkspace
    ? [
        {
          href: `/w/${currentWorkspace.id}`,
          label: "Overview",
          icon: Home,
          active: pathname === `/w/${currentWorkspace.id}`,
        },
        {
          href: `/w/${currentWorkspace.id}/templates`,
          label: "Templates",
          icon: LayoutTemplate,
          active: pathname.startsWith(`/w/${currentWorkspace.id}/templates`),
        },
        {
          href: `/w/${currentWorkspace.id}/members`,
          label: "Members",
          icon: Users,
          active: pathname.startsWith(`/w/${currentWorkspace.id}/members`),
        },
        {
          href: `/w/${currentWorkspace.id}/settings`,
          label: "Settings",
          icon: Settings,
          active: pathname.startsWith(`/w/${currentWorkspace.id}/settings`),
        },
      ]
    : [];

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
        <div className="flex h-12 items-center justify-between gap-1 border-b border-border px-2">
          {currentWorkspace && workspaces ? (
            <WorkspaceSwitcher currentWorkspace={currentWorkspace} workspaces={workspaces} />
          ) : (
            <span className="px-1 text-sm font-semibold tracking-tight">NotionClone</span>
          )}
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

        <div className="flex-1 overflow-y-auto p-2 space-y-4">
          {navItems.length > 0 ? (
            <nav className="space-y-0.5" aria-label="Workspace navigation">
              {currentWorkspace && (
                <button
                  type="button"
                  onClick={() =>
                    document.dispatchEvent(
                      new KeyboardEvent("keydown", { key: "k", metaKey: true })
                    )
                  }
                  data-testid="sidebar-search-button"
                  className="flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-sm text-sidebar-foreground/80 transition-colors hover:bg-accent/60 hover:text-accent-foreground cursor-pointer"
                >
                  <span className="flex items-center gap-2">
                    <Search className="h-4 w-4 shrink-0" />
                    <span>Search</span>
                  </span>
                  <kbd className="rounded bg-muted px-1 py-0.5 text-[10px]">⌘K</kbd>
                </button>
              )}
              {navItems.map((item) => {
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={cn(
                      "flex items-center gap-2 rounded-md px-2.5 py-1.5 text-sm transition-colors",
                      item.active
                        ? "bg-accent font-medium text-accent-foreground"
                        : "text-sidebar-foreground/80 hover:bg-accent/60 hover:text-accent-foreground"
                    )}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </nav>
          ) : (
            <p className="p-1 text-xs text-muted-foreground">
              Sign in to access your workspaces, members, and settings.
            </p>
          )}
          {currentWorkspace && <SidebarPageTree />}
        </div>

        {user && (
          <div className="flex items-center justify-between gap-2 border-t border-border p-2.5">
            <div className="flex min-w-0 items-center gap-2">
              <Avatar src={user.avatarUrl} fallback={user.name ?? user.email} className="h-7 w-7" />
              <div className="min-w-0">
                <p className="truncate text-xs font-medium">{user.name ?? user.email}</p>
                {user.name && (
                  <p className="truncate text-[11px] text-muted-foreground">{user.email}</p>
                )}
              </div>
            </div>
            <Button
              variant="ghost"
              size="icon"
              type="button"
              aria-label="Sign out"
              data-testid="sign-out-button"
              onClick={() => signOut({ callbackUrl: "/sign-in" })}
            >
              <LogOut className="h-4 w-4" />
            </Button>
          </div>
        )}
      </aside>
    </>
  );
}
