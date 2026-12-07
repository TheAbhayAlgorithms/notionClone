"use client";

import * as React from "react";
import { Download, RefreshCw, Wifi, WifiOff, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { flushOfflineMutations, listOfflineMutations } from "@/lib/offline/sync-queue";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

interface OfflineSyncContextValue {
  isOnline: boolean;
  syncStatus: "synced" | "syncing" | "offline";
  pendingCount: number;
  refreshQueueCount: () => Promise<void>;
  syncNow: () => Promise<void>;
}

const OfflineSyncContext = React.createContext<OfflineSyncContextValue>({
  isOnline: true,
  syncStatus: "synced",
  pendingCount: 0,
  refreshQueueCount: async () => {},
  syncNow: async () => {},
});

export function useOfflineSync() {
  return React.useContext(OfflineSyncContext);
}

function subscribeOnlineStatus(callback: () => void) {
  window.addEventListener("online", callback);
  window.addEventListener("offline", callback);
  return () => {
    window.removeEventListener("online", callback);
    window.removeEventListener("offline", callback);
  };
}

export function PwaProvider({ children }: { children: React.ReactNode }) {
  const isOnline = React.useSyncExternalStore(
    subscribeOnlineStatus,
    () => (typeof navigator !== "undefined" ? navigator.onLine : true),
    () => true
  );
  const [syncing, setSyncing] = React.useState(false);
  const [pendingCount, setPendingCount] = React.useState(0);
  const [installPrompt, setInstallPrompt] = React.useState<BeforeInstallPromptEvent | null>(null);

  const refreshQueueCount = React.useCallback(async () => {
    const items = await listOfflineMutations();
    setPendingCount(items.length);
  }, []);

  const syncNow = React.useCallback(async () => {
    if (typeof navigator !== "undefined" && !navigator.onLine) return;
    setSyncing(true);
    try {
      await flushOfflineMutations();
      await refreshQueueCount();
    } finally {
      setSyncing(false);
    }
  }, [refreshQueueCount]);

  React.useEffect(() => {
    if (typeof window === "undefined") return;
    let cancelled = false;
    void listOfflineMutations().then((items) => {
      if (!cancelled) setPendingCount(items.length);
    });

    if ("serviceWorker" in navigator) {
      void navigator.serviceWorker.register("/sw.js").catch(() => undefined);
    }

    function onOnline() {
      void syncNow();
    }
    function onBeforeInstall(e: Event) {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    }

    window.addEventListener("online", onOnline);
    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    return () => {
      cancelled = true;
      window.removeEventListener("online", onOnline);
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
    };
  }, [syncNow]);

  const syncStatus: "synced" | "syncing" | "offline" = !isOnline
    ? "offline"
    : syncing
      ? "syncing"
      : "synced";

  return (
    <OfflineSyncContext.Provider
      value={{ isOnline, syncStatus, pendingCount, refreshQueueCount, syncNow }}
    >
      {children}
      {installPrompt && (
        <div
          data-testid="pwa-install-banner"
          className="fixed bottom-16 right-4 z-50 flex items-center gap-2 rounded-lg border border-border bg-background px-3 py-2 text-xs shadow-lg md:bottom-4"
        >
          <Download className="h-3.5 w-3.5 text-primary" />
          <span>Install NotionClone app</span>
          <Button
            type="button"
            size="sm"
            onClick={() => {
              void installPrompt.prompt();
              setInstallPrompt(null);
            }}
          >
            Install
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Dismiss install prompt"
            onClick={() => setInstallPrompt(null)}
          >
            <X className="h-3.5 w-3.5" />
          </Button>
        </div>
      )}
    </OfflineSyncContext.Provider>
  );
}

export function OfflineSyncBadge() {
  const { syncStatus, pendingCount, syncNow } = useOfflineSync();

  return (
    <button
      type="button"
      onClick={() => void syncNow()}
      data-testid="offline-sync-indicator"
      className="inline-flex items-center gap-1 rounded-md border border-border px-2 py-1 text-[11px] text-muted-foreground hover:bg-accent cursor-pointer"
      title="Sync status"
    >
      {syncStatus === "offline" ? (
        <>
          <WifiOff className="h-3 w-3 text-amber-500" />
          <span>Offline{pendingCount > 0 ? ` (${pendingCount} queued)` : ""}</span>
        </>
      ) : syncStatus === "syncing" ? (
        <>
          <RefreshCw className="h-3 w-3 animate-spin text-primary" />
          <span>Syncing...</span>
        </>
      ) : (
        <>
          <Wifi className="h-3 w-3 text-emerald-500" />
          <span className="hidden sm:inline">Synced</span>
        </>
      )}
    </button>
  );
}
