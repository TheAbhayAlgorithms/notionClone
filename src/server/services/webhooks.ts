import crypto from "node:crypto";
import { MembershipRole, Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { computeBackoffMs, signWebhookPayload, type WebhookEventType } from "@/lib/webhooks";
import { NotFoundError } from "@/server/errors";
import { requireMember } from "@/server/permissions";

export interface WebhookEndpointDTO {
  id: string;
  url: string;
  events: string[];
  isActive: boolean;
  createdAt: string;
}

export interface WebhookDeliveryDTO {
  id: string;
  webhookId: string;
  event: string;
  status: string;
  httpStatus: number | null;
  attempt: number;
  responseBody: string | null;
  createdAt: string;
}

export async function listWebhooks(workspaceId: string): Promise<{
  webhooks: WebhookEndpointDTO[];
  deliveries: WebhookDeliveryDTO[];
}> {
  await requireMember(workspaceId, MembershipRole.admin);
  const [webhooks, deliveries] = await Promise.all([
    db.webhookEndpoint.findMany({
      where: { workspaceId },
      orderBy: { createdAt: "desc" },
      select: { id: true, url: true, events: true, isActive: true, createdAt: true },
    }),
    db.webhookDelivery.findMany({
      where: { webhook: { workspaceId } },
      orderBy: { createdAt: "desc" },
      take: 30,
      select: {
        id: true,
        webhookId: true,
        event: true,
        status: true,
        httpStatus: true,
        attempt: true,
        responseBody: true,
        createdAt: true,
      },
    }),
  ]);

  return {
    webhooks: webhooks.map((w) => ({
      id: w.id,
      url: w.url,
      events: w.events,
      isActive: w.isActive,
      createdAt: w.createdAt.toISOString(),
    })),
    deliveries: deliveries.map((d) => ({
      id: d.id,
      webhookId: d.webhookId,
      event: d.event,
      status: d.status,
      httpStatus: d.httpStatus,
      attempt: d.attempt,
      responseBody: d.responseBody,
      createdAt: d.createdAt.toISOString(),
    })),
  };
}

export async function createWebhook(
  workspaceId: string,
  input: { url: string; events: WebhookEventType[] }
): Promise<{ webhook: WebhookEndpointDTO; secret: string }> {
  await requireMember(workspaceId, MembershipRole.admin);
  const secret = `whsec_${crypto.randomBytes(24).toString("hex")}`;
  const created = await db.webhookEndpoint.create({
    data: {
      workspaceId,
      url: input.url.trim(),
      secret,
      events: input.events,
      isActive: true,
    },
  });
  return {
    webhook: {
      id: created.id,
      url: created.url,
      events: created.events,
      isActive: created.isActive,
      createdAt: created.createdAt.toISOString(),
    },
    secret,
  };
}

export async function deleteWebhook(workspaceId: string, webhookId: string): Promise<void> {
  await requireMember(workspaceId, MembershipRole.admin);
  const existing = await db.webhookEndpoint.findFirst({
    where: { id: webhookId, workspaceId },
    select: { id: true },
  });
  if (!existing) {
    throw new NotFoundError("Webhook not found");
  }
  await db.webhookEndpoint.delete({ where: { id: webhookId } });
}

/**
 * Delivers a single webhook payload with HMAC signature and exponential backoff retries.
 */
export async function deliverWebhookWithRetry(
  webhook: { id: string; url: string; secret: string },
  event: WebhookEventType,
  payload: Record<string, unknown>,
  options?: {
    maxAttempts?: number;
    baseBackoffMs?: number;
    fetchImpl?: typeof fetch;
  }
): Promise<{ delivered: boolean; attempts: number; httpStatus: number | null }> {
  const maxAttempts = options?.maxAttempts ?? 3;
  const baseBackoffMs = options?.baseBackoffMs ?? 200;
  const fetchFn = options?.fetchImpl ?? fetch;
  const body = JSON.stringify({ event, timestamp: new Date().toISOString(), data: payload });

  let lastStatus: number | null = null;
  let lastResponse = "";

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const signature = signWebhookPayload(webhook.secret, body);
    try {
      const res = await fetchFn(webhook.url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Webhook-Event": event,
          "X-Webhook-Signature": signature,
        },
        body,
      });
      lastStatus = res.status;
      lastResponse = (await res.text().catch(() => "")).slice(0, 500);

      if (res.ok) {
        await db.webhookDelivery.create({
          data: {
            webhookId: webhook.id,
            event,
            payload: payload as Prisma.InputJsonValue,
            status: "delivered",
            httpStatus: res.status,
            attempt,
            responseBody: lastResponse,
          },
        });
        return { delivered: true, attempts: attempt, httpStatus: res.status };
      }
    } catch (err) {
      lastResponse = err instanceof Error ? err.message : "Network error";
    }

    if (attempt < maxAttempts) {
      const delayMs = computeBackoffMs(attempt, baseBackoffMs);
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }

  await db.webhookDelivery.create({
    data: {
      webhookId: webhook.id,
      event,
      payload: payload as Prisma.InputJsonValue,
      status: "failed",
      httpStatus: lastStatus,
      attempt: maxAttempts,
      responseBody: lastResponse,
    },
  });

  return { delivered: false, attempts: maxAttempts, httpStatus: lastStatus };
}

/**
 * Emits a webhook event to all active workspace webhooks subscribed to `event`.
 */
export async function emitWebhookEvent(
  workspaceId: string,
  event: WebhookEventType,
  payload: Record<string, unknown>
): Promise<void> {
  try {
    const endpoints = await db.webhookEndpoint.findMany({
      where: {
        workspaceId,
        isActive: true,
        events: { has: event },
      },
      select: { id: true, url: true, secret: true },
    });

    for (const ep of endpoints) {
      setImmediate(() => {
        void deliverWebhookWithRetry(ep, event, payload).catch((err) => {
          console.error("[webhooks] Delivery failed:", err);
        });
      });
    }
  } catch (err) {
    console.error("[webhooks] Failed to query endpoints:", err);
  }
}
