import crypto from "node:crypto";
import { MembershipRole, PageKind, Prisma } from "@prisma/client";
import { generateKeyBetween } from "fractional-indexing";
import { db } from "@/lib/db";
import { coerceValue, type PropertyType } from "@/lib/database-properties";
import { CURRENT_DOC_SCHEMA_VERSION } from "@/lib/editor-schema";
import { compareFractionalPositions, computeAppendPosition } from "@/lib/page-tree";
import {
  BUILTIN_STARTER_TEMPLATES,
  computeNextRunAt,
  remapIdsInBlockContent,
  resolveTemplateTokens,
  type RepeatInterval,
  type TemplateBlockSnapshot,
  type TemplateDTO,
  type TemplateKind,
} from "@/lib/templates";
import { BadRequestError, NotFoundError } from "@/server/errors";
import { requireMember } from "@/server/permissions";
import { indexPageForSearch } from "@/server/services/search";

function mapTemplate(t: {
  id: string;
  workspaceId: string;
  kind: string;
  databaseId: string | null;
  sourcePageId: string | null;
  name: string;
  icon: string | null;
  description: string | null;
  isDefault: boolean;
  defaultProperties: unknown;
  blocksSnapshot: unknown;
  repeatInterval: string;
  nextRunAt: Date | null;
  lastRunAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}): TemplateDTO {
  return {
    id: t.id,
    workspaceId: t.workspaceId,
    kind: t.kind as TemplateKind,
    databaseId: t.databaseId,
    sourcePageId: t.sourcePageId,
    name: t.name,
    icon: t.icon,
    description: t.description,
    isDefault: t.isDefault,
    defaultProperties:
      t.defaultProperties && typeof t.defaultProperties === "object"
        ? (t.defaultProperties as Record<string, unknown>)
        : {},
    blocksSnapshot: Array.isArray(t.blocksSnapshot)
      ? (t.blocksSnapshot as TemplateBlockSnapshot[])
      : [],
    repeatInterval: t.repeatInterval as RepeatInterval,
    nextRunAt: t.nextRunAt ? t.nextRunAt.toISOString() : null,
    lastRunAt: t.lastRunAt ? t.lastRunAt.toISOString() : null,
    createdAt: t.createdAt.toISOString(),
    updatedAt: t.updatedAt.toISOString(),
  };
}

export async function listTemplates(
  workspaceId: string,
  options?: { kind?: TemplateKind; databaseId?: string }
): Promise<TemplateDTO[]> {
  await requireMember(workspaceId, MembershipRole.guest);

  const rows = await db.template.findMany({
    where: {
      workspaceId,
      ...(options?.kind ? { kind: options.kind } : {}),
      ...(options?.databaseId ? { databaseId: options.databaseId } : {}),
    },
    orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }],
  });

  return rows.map(mapTemplate);
}

export async function createTemplate(
  workspaceId: string,
  input: {
    kind: TemplateKind;
    databaseId?: string | null;
    sourcePageId?: string | null;
    name: string;
    icon?: string | null;
    description?: string | null;
    isDefault?: boolean;
    defaultProperties?: Record<string, unknown>;
    repeatInterval?: RepeatInterval;
  }
): Promise<TemplateDTO> {
  const actor = await requireMember(workspaceId, MembershipRole.member);

  let blocksSnapshot: TemplateBlockSnapshot[] = [];
  let defaultProperties = input.defaultProperties ?? {};
  let icon = input.icon ?? null;

  if (input.sourcePageId) {
    const sourcePage = await db.page.findFirst({
      where: { id: input.sourcePageId, workspaceId, isArchived: false },
      select: {
        id: true,
        icon: true,
        properties: true,
        blocks: {
          select: { type: true, content: true, position: true },
        },
      },
    });
    if (!sourcePage) throw new NotFoundError("Source page not found");

    icon = icon ?? sourcePage.icon;
    if (
      Object.keys(defaultProperties).length === 0 &&
      sourcePage.properties &&
      typeof sourcePage.properties === "object"
    ) {
      defaultProperties = sourcePage.properties as Record<string, unknown>;
    }
    blocksSnapshot = sourcePage.blocks
      .sort((a, b) => compareFractionalPositions(a.position, b.position))
      .map((b) => ({
        type: b.type,
        content:
          b.content && typeof b.content === "object" ? (b.content as Record<string, unknown>) : {},
        position: b.position,
      }));
  }

  const repeatInterval = input.repeatInterval ?? "none";
  const nextRunAt = computeNextRunAt(repeatInterval);

  const created = await db.$transaction(async (tx) => {
    if (input.isDefault && input.databaseId) {
      await tx.template.updateMany({
        where: { workspaceId, databaseId: input.databaseId, isDefault: true },
        data: { isDefault: false },
      });
    }

    return tx.template.create({
      data: {
        workspaceId,
        kind: input.kind,
        databaseId: input.databaseId ?? null,
        sourcePageId: input.sourcePageId ?? null,
        name: input.name,
        icon,
        description: input.description ?? null,
        isDefault: Boolean(input.isDefault),
        defaultProperties: defaultProperties as Prisma.InputJsonValue,
        blocksSnapshot: blocksSnapshot as unknown as Prisma.InputJsonValue,
        repeatInterval,
        nextRunAt,
        createdBy: actor.userId,
      },
    });
  });

  return mapTemplate(created);
}

export async function updateTemplate(
  workspaceId: string,
  templateId: string,
  input: {
    name?: string;
    icon?: string | null;
    description?: string | null;
    isDefault?: boolean;
    defaultProperties?: Record<string, unknown>;
    repeatInterval?: RepeatInterval;
  }
): Promise<TemplateDTO> {
  await requireMember(workspaceId, MembershipRole.member);

  const existing = await db.template.findFirst({
    where: { id: templateId, workspaceId },
  });
  if (!existing) throw new NotFoundError("Template not found");

  const nextRunAt =
    input.repeatInterval !== undefined
      ? computeNextRunAt(input.repeatInterval)
      : existing.nextRunAt;

  const updated = await db.$transaction(async (tx) => {
    if (input.isDefault && existing.databaseId) {
      await tx.template.updateMany({
        where: { workspaceId, databaseId: existing.databaseId, isDefault: true },
        data: { isDefault: false },
      });
    }

    return tx.template.update({
      where: { id: templateId },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.icon !== undefined ? { icon: input.icon } : {}),
        ...(input.description !== undefined ? { description: input.description } : {}),
        ...(input.isDefault !== undefined ? { isDefault: input.isDefault } : {}),
        ...(input.defaultProperties !== undefined
          ? { defaultProperties: input.defaultProperties as Prisma.InputJsonValue }
          : {}),
        ...(input.repeatInterval !== undefined
          ? { repeatInterval: input.repeatInterval, nextRunAt }
          : {}),
      },
    });
  });

  return mapTemplate(updated);
}

export async function deleteTemplate(workspaceId: string, templateId: string): Promise<void> {
  await requireMember(workspaceId, MembershipRole.member);

  const existing = await db.template.findFirst({
    where: { id: templateId, workspaceId },
    select: { id: true },
  });
  if (!existing) throw new NotFoundError("Template not found");

  await db.template.delete({ where: { id: templateId } });
}

export async function instantiateTemplate(
  workspaceId: string,
  input: {
    templateId?: string;
    builtinId?: string;
    parentId?: string | null;
    databaseId?: string | null;
    title?: string;
  }
): Promise<{ id: string; title: string; icon: string | null }> {
  const actor = await requireMember(workspaceId, MembershipRole.member);
  const user = await db.user.findUnique({
    where: { id: actor.userId },
    select: { name: true, email: true },
  });
  const tokenCtx = {
    now: new Date(),
    userName: user?.name ?? user?.email ?? "Unknown",
  };

  let rawName = input.title ?? "Untitled";
  let icon: string | null = null;
  let blocksToCreate: Array<{ type: string; content: Record<string, unknown>; position: string }> =
    [];
  let rawDefaultProps: Record<string, unknown> = {};
  const targetDbId = input.databaseId ?? null;

  if (input.builtinId) {
    const starter = BUILTIN_STARTER_TEMPLATES.find((s) => s.id === input.builtinId);
    if (!starter) throw new NotFoundError("Starter template not found");
    rawName = input.title ?? starter.name;
    icon = starter.icon;
    let prevPos: string | null = null;
    blocksToCreate = starter.blocks.map((node) => {
      prevPos = generateKeyBetween(prevPos, null);
      return {
        type: String(node.type ?? "paragraph"),
        content: {
          schemaVersion: CURRENT_DOC_SCHEMA_VERSION,
          node,
        } as Record<string, unknown>,
        position: prevPos,
      };
    });
  } else if (input.templateId) {
    const tpl = await db.template.findFirst({
      where: { id: input.templateId, workspaceId },
    });
    if (!tpl) throw new NotFoundError("Template not found");
    rawName = input.title ?? tpl.name;
    icon = tpl.icon;
    rawDefaultProps =
      tpl.defaultProperties && typeof tpl.defaultProperties === "object"
        ? (tpl.defaultProperties as Record<string, unknown>)
        : {};
    blocksToCreate = Array.isArray(tpl.blocksSnapshot)
      ? (tpl.blocksSnapshot as unknown as TemplateBlockSnapshot[])
      : [];
  } else {
    throw new BadRequestError("Either templateId or builtinId is required");
  }

  const resolvedTitle = resolveTemplateTokens(rawName, tokenCtx);
  const resolvedPropsRaw = resolveTemplateTokens(rawDefaultProps, tokenCtx);
  const resolvedBlocks = resolveTemplateTokens(blocksToCreate, tokenCtx);

  const siblings = await db.page.findMany({
    where: {
      workspaceId,
      parentId: targetDbId ? null : (input.parentId ?? null),
      databaseId: targetDbId,
      isArchived: false,
    },
    select: { position: true },
  });
  const position = computeAppendPosition(siblings);

  let coercedProps: Record<string, unknown> = {};
  if (targetDbId) {
    const dbProps = await db.dbProperty.findMany({
      where: { databaseId: targetDbId },
      select: { id: true, type: true },
    });
    for (const p of dbProps) {
      if (p.type === "title") continue;
      if (p.id in resolvedPropsRaw) {
        coercedProps[p.id] = coerceValue(p.type as PropertyType, resolvedPropsRaw[p.id]);
      } else {
        coercedProps[p.id] = coerceValue(p.type as PropertyType, null);
      }
    }
  } else {
    coercedProps = resolvedPropsRaw;
  }

  const created = await db.$transaction(async (tx) => {
    const page = await tx.page.create({
      data: {
        workspaceId,
        parentId: targetDbId ? null : (input.parentId ?? null),
        databaseId: targetDbId,
        kind: PageKind.page,
        title: resolvedTitle,
        icon,
        properties: coercedProps as Prisma.InputJsonValue,
        position,
        createdBy: actor.userId,
      },
      select: { id: true, title: true, icon: true },
    });

    if (resolvedBlocks.length > 0) {
      await tx.block.createMany({
        data: resolvedBlocks.map((b) => ({
          pageId: page.id,
          type: b.type,
          content: b.content as Prisma.InputJsonValue,
          position: b.position,
        })),
      });
    }

    return page;
  });

  await indexPageForSearch(created.id);

  return created;
}

/**
 * Deep-copies a page (and all descendant child pages, blocks, and optionally database
 * properties/views/rows), remapping all internal page IDs in parent links, relations,
 * and block mentions/links to point to the newly duplicated copies.
 */
export async function duplicatePageTree(
  workspaceId: string,
  rootPageId: string,
  options?: { includeDatabaseRows?: boolean }
): Promise<{ id: string; title: string; duplicatedCount: number; idMap: Record<string, string> }> {
  const actor = await requireMember(workspaceId, MembershipRole.member);
  const includeDatabaseRows = options?.includeDatabaseRows ?? true;

  const allWorkspacePages = await db.page.findMany({
    where: { workspaceId, isArchived: false },
    select: {
      id: true,
      workspaceId: true,
      parentId: true,
      databaseId: true,
      kind: true,
      title: true,
      icon: true,
      coverUrl: true,
      properties: true,
      position: true,
    },
  });

  const pageById = new Map(allWorkspacePages.map((p) => [p.id, p]));
  const root = pageById.get(rootPageId);
  if (!root) throw new NotFoundError("Page not found");

  // BFS collect root + descendants (+ database rows if root or descendant is a database)
  const collected: typeof allWorkspacePages = [];
  const queue = [root];
  const seen = new Set<string>([root.id]);

  while (queue.length > 0) {
    const current = queue.shift()!;
    collected.push(current);

    for (const candidate of allWorkspacePages) {
      if (seen.has(candidate.id)) continue;
      const isChild = candidate.parentId === current.id;
      const isDbRow = includeDatabaseRows && candidate.databaseId === current.id;
      if (isChild || isDbRow) {
        seen.add(candidate.id);
        queue.push(candidate);
      }
    }
  }

  const idMap = new Map<string, string>();
  for (const p of collected) {
    idMap.set(p.id, crypto.randomUUID());
  }

  const collectedIds = collected.map((p) => p.id);
  const [allBlocks, allDbProps, allDbViews, allRelations] = await Promise.all([
    db.block.findMany({
      where: { pageId: { in: collectedIds } },
      select: {
        id: true,
        pageId: true,
        parentBlockId: true,
        type: true,
        content: true,
        position: true,
      },
    }),
    db.dbProperty.findMany({
      where: { databaseId: { in: collectedIds } },
      select: { id: true, databaseId: true, name: true, type: true, config: true, position: true },
    }),
    db.dbView.findMany({
      where: { databaseId: { in: collectedIds } },
      select: { id: true, databaseId: true, name: true, type: true, config: true, position: true },
    }),
    db.pageRelation.findMany({
      where: { fromPageId: { in: collectedIds } },
      select: { propertyId: true, fromPageId: true, toPageId: true },
    }),
  ]);

  const propIdMap = new Map<string, string>();
  for (const prop of allDbProps) {
    propIdMap.set(prop.id, crypto.randomUUID());
  }

  const siblings = allWorkspacePages.filter(
    (p) => p.parentId === root.parentId && p.databaseId === root.databaseId
  );
  const rootPosition = computeAppendPosition(siblings);

  await db.$transaction(async (tx) => {
    for (const p of collected) {
      const newId = idMap.get(p.id)!;
      const isRoot = p.id === root.id;
      const newParentId = isRoot
        ? root.parentId
        : p.parentId
          ? (idMap.get(p.parentId) ?? p.parentId)
          : null;
      const newDbId = isRoot
        ? root.databaseId
        : p.databaseId
          ? (idMap.get(p.databaseId) ?? p.databaseId)
          : null;

      // Remap property keys if database row
      const rawProps =
        p.properties && typeof p.properties === "object"
          ? (p.properties as Record<string, unknown>)
          : {};
      const remappedProps: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(rawProps)) {
        const newKey = propIdMap.get(k) ?? k;
        remappedProps[newKey] = remapIdsInBlockContent(v, idMap);
      }

      await tx.page.create({
        data: {
          id: newId,
          workspaceId,
          parentId: newParentId,
          databaseId: newDbId,
          kind: p.kind,
          title: isRoot ? `${p.title || "Untitled"} (Copy)` : p.title,
          icon: p.icon,
          coverUrl: p.coverUrl,
          properties: remappedProps as Prisma.InputJsonValue,
          position: isRoot ? rootPosition : p.position,
          createdBy: actor.userId,
        },
      });
    }

    if (allDbProps.length > 0) {
      await tx.dbProperty.createMany({
        data: allDbProps.map((prop) => ({
          id: propIdMap.get(prop.id)!,
          databaseId: idMap.get(prop.databaseId)!,
          name: prop.name,
          type: prop.type,
          config: remapIdsInBlockContent(prop.config, idMap) as Prisma.InputJsonValue,
          position: prop.position,
        })),
      });
    }

    if (allDbViews.length > 0) {
      await tx.dbView.createMany({
        data: allDbViews.map((v) => ({
          databaseId: idMap.get(v.databaseId)!,
          name: v.name,
          type: v.type,
          config: v.config as Prisma.InputJsonValue,
          position: v.position,
        })),
      });
    }

    if (allBlocks.length > 0) {
      await tx.block.createMany({
        data: allBlocks.map((b) => ({
          pageId: idMap.get(b.pageId)!,
          type: b.type,
          content: remapIdsInBlockContent(b.content, idMap) as Prisma.InputJsonValue,
          position: b.position,
        })),
      });
    }

    if (allRelations.length > 0) {
      await tx.pageRelation.createMany({
        data: allRelations.map((r) => ({
          propertyId: propIdMap.get(r.propertyId) ?? r.propertyId,
          fromPageId: idMap.get(r.fromPageId) ?? r.fromPageId,
          toPageId: idMap.get(r.toPageId) ?? r.toPageId,
        })),
        skipDuplicates: true,
      });
    }
  });

  const newRootId = idMap.get(root.id)!;
  return {
    id: newRootId,
    title: `${root.title || "Untitled"} (Copy)`,
    duplicatedCount: collected.length,
    idMap: Object.fromEntries(idMap.entries()),
  };
}
