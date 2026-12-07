"use client";

import * as React from "react";
import Link from "next/link";
import { Copy, ExternalLink, Key, Link2, Trash2, Webhook } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { WEBHOOK_EVENTS, type WebhookEventType } from "@/lib/webhooks";
import type { IntegrationConnectionDTO, IntegrationProvider } from "@/server/integrations/adapter";
import type { ApiTokenDTO } from "@/server/services/public-api";
import type { WebhookDeliveryDTO, WebhookEndpointDTO } from "@/server/services/webhooks";

interface IntegrationsPanelProps {
  workspaceId: string;
  canManage: boolean;
}

export function IntegrationsPanel({ workspaceId, canManage }: IntegrationsPanelProps) {
  const [tokens, setTokens] = React.useState<ApiTokenDTO[]>([]);
  const [tokenName, setTokenName] = React.useState("");
  const [tokenScopes, setTokenScopes] = React.useState<Array<"read" | "write">>(["read"]);
  const [allowedPageIdsText, setAllowedPageIdsText] = React.useState("");
  const [createdPlaintextToken, setCreatedPlaintextToken] = React.useState<string | null>(null);

  const [webhooks, setWebhooks] = React.useState<WebhookEndpointDTO[]>([]);
  const [deliveries, setDeliveries] = React.useState<WebhookDeliveryDTO[]>([]);
  const [webhookUrl, setWebhookUrl] = React.useState("");
  const [webhookEvents, setWebhookEvents] = React.useState<WebhookEventType[]>(["page.created"]);
  const [createdWebhookSecret, setCreatedWebhookSecret] = React.useState<string | null>(null);

  const [connections, setConnections] = React.useState<IntegrationConnectionDTO[]>([]);
  const [provider, setProvider] = React.useState<IntegrationProvider>("slack");
  const [connName, setConnName] = React.useState("");
  const [connTarget, setConnTarget] = React.useState("");

  React.useEffect(() => {
    if (!canManage) return;
    let cancelled = false;
    void Promise.all([
      fetch(`/api/workspaces/${workspaceId}/integrations/tokens`),
      fetch(`/api/workspaces/${workspaceId}/integrations/webhooks`),
      fetch(`/api/workspaces/${workspaceId}/integrations/connections`),
    ]).then(async ([tRes, wRes, cRes]) => {
      if (cancelled) return;
      if (tRes.ok) {
        const d = (await tRes.json()) as { tokens: ApiTokenDTO[] };
        setTokens(d.tokens);
      }
      if (wRes.ok) {
        const d = (await wRes.json()) as {
          webhooks: WebhookEndpointDTO[];
          deliveries: WebhookDeliveryDTO[];
        };
        setWebhooks(d.webhooks);
        setDeliveries(d.deliveries);
      }
      if (cRes.ok) {
        const d = (await cRes.json()) as { connections: IntegrationConnectionDTO[] };
        setConnections(d.connections);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [workspaceId, canManage]);

  if (!canManage) {
    return null;
  }

  async function handleCreateToken(e: React.FormEvent) {
    e.preventDefault();
    if (!tokenName.trim()) return;
    const allowedPageIds = allowedPageIdsText
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const res = await fetch(`/api/workspaces/${workspaceId}/integrations/tokens`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: tokenName.trim(),
        scopes: tokenScopes.length > 0 ? tokenScopes : ["read"],
        allowedPageIds,
      }),
    });
    if (res.ok) {
      const data = (await res.json()) as { token: ApiTokenDTO; plaintextToken: string };
      setTokens((prev) => [data.token, ...prev]);
      setCreatedPlaintextToken(data.plaintextToken);
      setTokenName("");
      setAllowedPageIdsText("");
    }
  }

  async function handleRevokeToken(tokenId: string) {
    const res = await fetch(`/api/workspaces/${workspaceId}/integrations/tokens/${tokenId}`, {
      method: "DELETE",
    });
    if (res.ok) {
      setTokens((prev) => prev.filter((t) => t.id !== tokenId));
    }
  }

  async function handleCreateWebhook(e: React.FormEvent) {
    e.preventDefault();
    if (!webhookUrl.trim()) return;
    const res = await fetch(`/api/workspaces/${workspaceId}/integrations/webhooks`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        url: webhookUrl.trim(),
        events: webhookEvents.length > 0 ? webhookEvents : ["page.created"],
      }),
    });
    if (res.ok) {
      const data = (await res.json()) as { webhook: WebhookEndpointDTO; secret: string };
      setWebhooks((prev) => [data.webhook, ...prev]);
      setCreatedWebhookSecret(data.secret);
      setWebhookUrl("");
    }
  }

  async function handleDeleteWebhook(webhookId: string) {
    const res = await fetch(`/api/workspaces/${workspaceId}/integrations/webhooks/${webhookId}`, {
      method: "DELETE",
    });
    if (res.ok) {
      setWebhooks((prev) => prev.filter((w) => w.id !== webhookId));
    }
  }

  async function handleCreateConnection(e: React.FormEvent) {
    e.preventDefault();
    if (!connName.trim()) return;
    const config: Record<string, unknown> =
      provider === "slack"
        ? { webhookUrl: connTarget.trim(), channel: "#general" }
        : provider === "google_calendar"
          ? { calendarId: connTarget.trim() || "primary" }
          : { repo: connTarget.trim() };

    const res = await fetch(`/api/workspaces/${workspaceId}/integrations/connections`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ provider, name: connName.trim(), config }),
    });
    if (res.ok) {
      const data = (await res.json()) as { connection: IntegrationConnectionDTO };
      setConnections((prev) => [data.connection, ...prev]);
      setConnName("");
      setConnTarget("");
    }
  }

  async function handleDeleteConnection(id: string) {
    const res = await fetch(
      `/api/workspaces/${workspaceId}/integrations/connections?id=${encodeURIComponent(id)}`,
      { method: "DELETE" }
    );
    if (res.ok) {
      setConnections((prev) => prev.filter((c) => c.id !== id));
    }
  }

  return (
    <Card data-testid="integrations-settings-card">
      <CardHeader>
        <div className="flex items-center justify-between gap-2">
          <div>
            <CardTitle>Integrations &amp; Public API</CardTitle>
            <CardDescription>
              Manage Bearer tokens, webhooks, and external integrations (Slack, Google Calendar,
              GitHub).
            </CardDescription>
          </div>
          <Link
            href="/docs"
            data-testid="developer-docs-link"
            className="inline-flex items-center gap-1 rounded-md border border-border px-2.5 py-1.5 text-xs font-medium hover:bg-accent"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            API Docs
          </Link>
        </div>
      </CardHeader>
      <CardContent className="space-y-6">
        {/* Bearer API Tokens */}
        <section className="space-y-3">
          <div className="flex items-center gap-2 text-sm font-semibold">
            <Key className="h-4 w-4 text-muted-foreground" />
            API Bearer Tokens
          </div>
          <form onSubmit={handleCreateToken} className="flex flex-wrap items-center gap-2">
            <Input
              placeholder="Token name (e.g. CI Script)"
              value={tokenName}
              onChange={(e) => setTokenName(e.target.value)}
              data-testid="api-token-name-input"
              className="w-48"
            />
            <select
              value={tokenScopes.includes("write") ? "read_write" : "read"}
              onChange={(e) =>
                setTokenScopes(e.target.value === "read_write" ? ["read", "write"] : ["read"])
              }
              data-testid="api-token-scope-select"
              className="h-9 rounded-md border border-border bg-background px-2 text-xs"
            >
              <option value="read">Read only</option>
              <option value="read_write">Read &amp; Write</option>
            </select>
            <Input
              placeholder="Optional allowed page IDs (comma-separated)"
              value={allowedPageIdsText}
              onChange={(e) => setAllowedPageIdsText(e.target.value)}
              data-testid="api-token-pages-input"
              className="w-56"
            />
            <Button type="submit" size="sm" data-testid="create-api-token-button">
              Create token
            </Button>
          </form>

          {createdPlaintextToken && (
            <div
              data-testid="created-api-token-banner"
              className="flex items-center justify-between gap-2 rounded-md border border-emerald-500/40 bg-emerald-500/10 p-2.5 text-xs"
            >
              <code className="break-all font-mono">{createdPlaintextToken}</code>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => void navigator.clipboard.writeText(createdPlaintextToken)}
              >
                <Copy className="h-3.5 w-3.5" />
              </Button>
            </div>
          )}

          <div className="space-y-1.5">
            {tokens.map((t) => (
              <div
                key={t.id}
                data-testid={`api-token-row-${t.id}`}
                className="flex items-center justify-between rounded border border-border px-3 py-1.5 text-xs"
              >
                <div>
                  <span className="font-medium">{t.name}</span>{" "}
                  <span className="font-mono text-muted-foreground">({t.tokenPrefix}...)</span>{" "}
                  <span className="rounded bg-muted px-1.5 py-0.5 text-[10px]">
                    {t.scopes.join(", ")}
                  </span>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={() => void handleRevokeToken(t.id)}
                >
                  <Trash2 className="h-3.5 w-3.5 text-red-500" />
                </Button>
              </div>
            ))}
          </div>
        </section>

        {/* Webhooks */}
        <section className="space-y-3 border-t border-border pt-4">
          <div className="flex items-center gap-2 text-sm font-semibold">
            <Webhook className="h-4 w-4 text-muted-foreground" />
            Webhooks (HMAC Signed)
          </div>
          <form onSubmit={handleCreateWebhook} className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <Input
                placeholder="https://example.com/webhook"
                value={webhookUrl}
                onChange={(e) => setWebhookUrl(e.target.value)}
                data-testid="webhook-url-input"
                className="w-72"
              />
              <Button type="submit" size="sm" data-testid="create-webhook-button">
                Add webhook
              </Button>
            </div>
            <div className="flex flex-wrap gap-2 text-xs">
              {WEBHOOK_EVENTS.map((ev) => {
                const checked = webhookEvents.includes(ev);
                return (
                  <label key={ev} className="flex items-center gap-1">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        setWebhookEvents((prev) =>
                          checked ? prev.filter((x) => x !== ev) : [...prev, ev]
                        )
                      }
                    />
                    <span>{ev}</span>
                  </label>
                );
              })}
            </div>
          </form>

          {createdWebhookSecret && (
            <div
              data-testid="created-webhook-secret"
              className="rounded border border-emerald-500/40 bg-emerald-500/10 p-2 text-xs font-mono"
            >
              Signing secret: {createdWebhookSecret}
            </div>
          )}

          <div className="space-y-1.5">
            {webhooks.map((w) => (
              <div
                key={w.id}
                data-testid={`webhook-row-${w.id}`}
                className="flex items-center justify-between rounded border border-border px-3 py-1.5 text-xs"
              >
                <div className="min-w-0">
                  <span className="block truncate font-medium">{w.url}</span>
                  <span className="text-[11px] text-muted-foreground">{w.events.join(", ")}</span>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={() => void handleDeleteWebhook(w.id)}
                >
                  <Trash2 className="h-3.5 w-3.5 text-red-500" />
                </Button>
              </div>
            ))}
          </div>

          {deliveries.length > 0 && (
            <div className="space-y-1 text-xs">
              <p className="font-medium text-muted-foreground">Recent deliveries</p>
              {deliveries.slice(0, 5).map((d) => (
                <div key={d.id} className="flex justify-between rounded bg-muted/40 px-2 py-1">
                  <span>
                    {d.event} ({d.status}, attempt {d.attempt})
                  </span>
                  <span className="text-muted-foreground">HTTP {d.httpStatus ?? "-"}</span>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* External Integrations */}
        <section className="space-y-3 border-t border-border pt-4">
          <div className="flex items-center gap-2 text-sm font-semibold">
            <Link2 className="h-4 w-4 text-muted-foreground" />
            Connected Apps (Slack, Google Calendar, GitHub)
          </div>
          <form onSubmit={handleCreateConnection} className="flex flex-wrap items-center gap-2">
            <select
              value={provider}
              onChange={(e) => setProvider(e.target.value as IntegrationProvider)}
              data-testid="integration-provider-select"
              className="h-9 rounded-md border border-border bg-background px-2 text-xs"
            >
              <option value="slack">Slack (Channel Updates)</option>
              <option value="google_calendar">Google Calendar (Two-way Dates)</option>
              <option value="github">GitHub (Issue Links)</option>
            </select>
            <Input
              placeholder="Connection name"
              value={connName}
              onChange={(e) => setConnName(e.target.value)}
              data-testid="integration-name-input"
              className="w-40"
            />
            <Input
              placeholder={
                provider === "slack"
                  ? "https://hooks.slack.com/services/..."
                  : provider === "google_calendar"
                    ? "Calendar ID (e.g. primary)"
                    : "owner/repo"
              }
              value={connTarget}
              onChange={(e) => setConnTarget(e.target.value)}
              data-testid="integration-target-input"
              className="w-56"
            />
            <Button type="submit" size="sm" data-testid="add-integration-button">
              Connect
            </Button>
          </form>

          <div className="space-y-1.5">
            {connections.map((c) => (
              <div
                key={c.id}
                className="flex items-center justify-between rounded border border-border px-3 py-1.5 text-xs"
              >
                <span>
                  <strong>{c.name}</strong> ({c.provider})
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={() => void handleDeleteConnection(c.id)}
                >
                  <Trash2 className="h-3.5 w-3.5 text-red-500" />
                </Button>
              </div>
            ))}
          </div>
        </section>
      </CardContent>
    </Card>
  );
}
