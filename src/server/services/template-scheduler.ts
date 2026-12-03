import { PageKind, Prisma } from "@prisma/client";
import { PgBoss } from "pg-boss";
import { db } from "@/lib/db";
import { coerceValue, type PropertyType } from "@/lib/database-properties";
import { computeAppendPosition } from "@/lib/page-tree";
import {
  computeNextRunAt,
  resolveTemplateTokens,
  type RepeatInterval,
  type TemplateBlockSnapshot,
} from "@/lib/templates";

export const REPEATING_TEMPLATE_QUEUE = "repeating-database-templates";

export interface SchedulerResult {
  processedCount: number;
  createdPageIds: string[];
}

/**
 * Processes all due repeating database templates (`nextRunAt <= now`) by creating
 * rows with resolved `{{today}}`, `{{now}}`, and `{{me}}` tokens and advancing `nextRunAt`.
 * Deterministic with an injected `now` date for fake-clock testing.
 */
export async function processDueRepeatingTemplates(
  now: Date = new Date()
): Promise<SchedulerResult> {
  const dueTemplates = await db.template.findMany({
    where: {
      repeatInterval: { in: ["daily", "weekly", "monthly"] },
      nextRunAt: { lte: now },
      databaseId: { not: null },
    },
    orderBy: { nextRunAt: "asc" },
  });

  const createdPageIds: string[] = [];

  for (const tpl of dueTemplates) {
    if (!tpl.databaseId) continue;

    const creator = tpl.createdBy
      ? await db.user.findUnique({
          where: { id: tpl.createdBy },
          select: { name: true, email: true },
        })
      : null;

    const tokenCtx = {
      now,
      userName: creator?.name ?? creator?.email ?? "Scheduler",
    };

    const resolvedTitle = resolveTemplateTokens(tpl.name, tokenCtx);
    const rawProps =
      tpl.defaultProperties && typeof tpl.defaultProperties === "object"
        ? (tpl.defaultProperties as Record<string, unknown>)
        : {};
    const resolvedPropsRaw = resolveTemplateTokens(rawProps, tokenCtx);
    const blocksSnapshot = Array.isArray(tpl.blocksSnapshot)
      ? resolveTemplateTokens(tpl.blocksSnapshot as unknown as TemplateBlockSnapshot[], tokenCtx)
      : [];

    const [dbProps, siblings] = await Promise.all([
      db.dbProperty.findMany({
        where: { databaseId: tpl.databaseId },
        select: { id: true, type: true },
      }),
      db.page.findMany({
        where: { workspaceId: tpl.workspaceId, databaseId: tpl.databaseId, isArchived: false },
        select: { position: true },
      }),
    ]);

    const coercedProps: Record<string, unknown> = {};
    for (const p of dbProps) {
      if (p.type === "title") continue;
      coercedProps[p.id] = coerceValue(
        p.type as PropertyType,
        p.id in resolvedPropsRaw ? resolvedPropsRaw[p.id] : null
      );
    }

    const position = computeAppendPosition(siblings);
    const nextRunAt = computeNextRunAt(tpl.repeatInterval as RepeatInterval, now);

    const createdRow = await db.$transaction(async (tx) => {
      const page = await tx.page.create({
        data: {
          workspaceId: tpl.workspaceId,
          databaseId: tpl.databaseId,
          kind: PageKind.page,
          title: resolvedTitle,
          icon: tpl.icon,
          properties: coercedProps as Prisma.InputJsonValue,
          position,
          createdBy: tpl.createdBy,
        },
        select: { id: true },
      });

      if (blocksSnapshot.length > 0) {
        await tx.block.createMany({
          data: blocksSnapshot.map((b) => ({
            pageId: page.id,
            type: b.type,
            content: b.content as Prisma.InputJsonValue,
            position: b.position,
          })),
        });
      }

      await tx.template.update({
        where: { id: tpl.id },
        data: {
          lastRunAt: now,
          nextRunAt,
        },
      });

      return page;
    });

    createdPageIds.push(createdRow.id);
  }

  return {
    processedCount: createdPageIds.length,
    createdPageIds,
  };
}

/**
 * Registers the pg-boss worker & recurring schedule when running in a long-lived worker process.
 */
export async function startRepeatingTemplateWorker(connectionString: string): Promise<PgBoss> {
  const boss = new PgBoss(connectionString);
  await boss.start();
  await boss.createQueue(REPEATING_TEMPLATE_QUEUE);
  await boss.work(REPEATING_TEMPLATE_QUEUE, async () => {
    await processDueRepeatingTemplates(new Date());
  });
  await boss.schedule(REPEATING_TEMPLATE_QUEUE, "*/15 * * * *");
  return boss;
}
