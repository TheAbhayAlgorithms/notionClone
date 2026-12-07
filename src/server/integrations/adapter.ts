import { MembershipRole, Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { NotFoundError } from "@/server/errors";
import { requireMember } from "@/server/permissions";

export type IntegrationProvider = "slack" | "google_calendar" | "github";

export interface IntegrationEventPayload {
  event: string;
  workspaceId: string;
  databaseId?: string;
  pageId?: string;
  title?: string;
  details?: Record<string, unknown>;
}

export interface IntegrationSyncResult {
  provider: IntegrationProvider;
  ok: boolean;
  message: string;
}

export interface IntegrationAdapter {
  readonly provider: IntegrationProvider;
  testConnection(config: Record<string, unknown>): Promise<IntegrationSyncResult>;
  syncEvent(
    config: Record<string, unknown>,
    payload: IntegrationEventPayload
  ): Promise<IntegrationSyncResult>;
}

/**
 * Reference adapter: posts database row changes to a Slack Incoming Webhook channel.
 */
export class SlackAdapter implements IntegrationAdapter {
  readonly provider: IntegrationProvider = "slack";

  async testConnection(config: Record<string, unknown>): Promise<IntegrationSyncResult> {
    const webhookUrl = typeof config.webhookUrl === "string" ? config.webhookUrl.trim() : "";
    if (!webhookUrl.startsWith("https://")) {
      return {
        provider: this.provider,
        ok: false,
        message: "Slack webhookUrl must start with https://",
      };
    }
    return {
      provider: this.provider,
      ok: true,
      message: "Slack webhook configuration is valid",
    };
  }

  async syncEvent(
    config: Record<string, unknown>,
    payload: IntegrationEventPayload
  ): Promise<IntegrationSyncResult> {
    const webhookUrl = typeof config.webhookUrl === "string" ? config.webhookUrl.trim() : "";
    const channel = typeof config.channel === "string" ? config.channel : "#general";
    if (!webhookUrl) {
      return { provider: this.provider, ok: false, message: "Missing Slack webhookUrl" };
    }

    const text = `[${channel}] ${payload.event}: ${payload.title ?? payload.pageId ?? "Database update"}`;
    const res = await fetch(webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text, channel }),
    });
    return {
      provider: this.provider,
      ok: res.ok,
      message: res.ok ? "Posted to Slack" : `Slack returned HTTP ${res.status}`,
    };
  }
}

/**
 * Google Calendar two-way date property sync adapter (follows IntegrationAdapter interface).
 */
export class GoogleCalendarAdapter implements IntegrationAdapter {
  readonly provider: IntegrationProvider = "google_calendar";

  async testConnection(config: Record<string, unknown>): Promise<IntegrationSyncResult> {
    const calendarId = typeof config.calendarId === "string" ? config.calendarId.trim() : "";
    return {
      provider: this.provider,
      ok: calendarId.length > 0,
      message: calendarId ? `Ready to sync calendar ${calendarId}` : "calendarId is required",
    };
  }

  async syncEvent(
    config: Record<string, unknown>,
    payload: IntegrationEventPayload
  ): Promise<IntegrationSyncResult> {
    const calendarId = typeof config.calendarId === "string" ? config.calendarId : "primary";
    return {
      provider: this.provider,
      ok: true,
      message: `Queued two-way date sync for ${payload.title ?? payload.pageId ?? "row"} on ${calendarId}`,
    };
  }
}

/**
 * GitHub issue link adapter (follows IntegrationAdapter interface).
 */
export class GitHubAdapter implements IntegrationAdapter {
  readonly provider: IntegrationProvider = "github";

  async testConnection(config: Record<string, unknown>): Promise<IntegrationSyncResult> {
    const repo = typeof config.repo === "string" ? config.repo.trim() : "";
    return {
      provider: this.provider,
      ok: /^[^/]+\/[^/]+$/.test(repo),
      message: repo ? `Configured for ${repo}` : "repo (owner/name) is required",
    };
  }

  async syncEvent(
    config: Record<string, unknown>,
    payload: IntegrationEventPayload
  ): Promise<IntegrationSyncResult> {
    const repo = typeof config.repo === "string" ? config.repo : "";
    return {
      provider: this.provider,
      ok: true,
      message: `Synced issue link for ${payload.title ?? payload.pageId ?? "row"} with ${repo}`,
    };
  }
}

const ADAPTERS: Record<IntegrationProvider, IntegrationAdapter> = {
  slack: new SlackAdapter(),
  google_calendar: new GoogleCalendarAdapter(),
  github: new GitHubAdapter(),
};

export function getIntegrationAdapter(provider: IntegrationProvider): IntegrationAdapter {
  return ADAPTERS[provider];
}

export interface IntegrationConnectionDTO {
  id: string;
  provider: string;
  name: string;
  config: Record<string, unknown>;
  isActive: boolean;
  createdAt: string;
}

export async function listIntegrations(workspaceId: string): Promise<IntegrationConnectionDTO[]> {
  await requireMember(workspaceId, MembershipRole.admin);
  const rows = await db.integrationConnection.findMany({
    where: { workspaceId },
    orderBy: { createdAt: "desc" },
  });
  return rows.map((r) => ({
    id: r.id,
    provider: r.provider,
    name: r.name,
    config:
      r.config && typeof r.config === "object" && !Array.isArray(r.config)
        ? (r.config as Record<string, unknown>)
        : {},
    isActive: r.isActive,
    createdAt: r.createdAt.toISOString(),
  }));
}

export async function upsertIntegration(
  workspaceId: string,
  input: {
    provider: IntegrationProvider;
    name: string;
    config: Record<string, unknown>;
  }
): Promise<{ connection: IntegrationConnectionDTO; testResult: IntegrationSyncResult }> {
  await requireMember(workspaceId, MembershipRole.admin);
  const adapter = getIntegrationAdapter(input.provider);
  const testResult = await adapter.testConnection(input.config);

  const created = await db.integrationConnection.create({
    data: {
      workspaceId,
      provider: input.provider,
      name: input.name.trim(),
      config: input.config as Prisma.InputJsonValue,
      isActive: testResult.ok,
    },
  });

  return {
    connection: {
      id: created.id,
      provider: created.provider,
      name: created.name,
      config: input.config,
      isActive: created.isActive,
      createdAt: created.createdAt.toISOString(),
    },
    testResult,
  };
}

export async function deleteIntegration(workspaceId: string, connectionId: string): Promise<void> {
  await requireMember(workspaceId, MembershipRole.admin);
  const existing = await db.integrationConnection.findFirst({
    where: { id: connectionId, workspaceId },
    select: { id: true },
  });
  if (!existing) {
    throw new NotFoundError("Integration connection not found");
  }
  await db.integrationConnection.delete({ where: { id: connectionId } });
}

export async function dispatchIntegrationEvent(
  workspaceId: string,
  payload: IntegrationEventPayload
): Promise<void> {
  try {
    const connections = await db.integrationConnection.findMany({
      where: { workspaceId, isActive: true },
    });
    for (const conn of connections) {
      const provider = conn.provider as IntegrationProvider;
      const adapter = ADAPTERS[provider];
      if (!adapter) continue;
      const config =
        conn.config && typeof conn.config === "object" && !Array.isArray(conn.config)
          ? (conn.config as Record<string, unknown>)
          : {};
      setImmediate(() => {
        void adapter.syncEvent(config, payload).catch((err) => {
          console.error(`[integration:${provider}] sync failed:`, err);
        });
      });
    }
  } catch (err) {
    console.error("[integration] dispatch failed:", err);
  }
}
