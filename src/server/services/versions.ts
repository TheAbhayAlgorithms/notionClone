import * as Y from "yjs";
import { MembershipRole } from "@prisma/client";
import { db } from "@/lib/db";
import type { TipTapDocument } from "@/lib/editor-schema";
import {
  ACTIVE_EDIT_SNAPSHOT_INTERVAL_MS,
  computeBlockDiff,
  computeRetentionCutoff,
  DEFAULT_RETENTION_DAYS,
  type BlockDiffItem,
  type VersionReason,
} from "@/lib/versions";
import { NotFoundError } from "@/server/errors";
import { requireMember, requirePageCan } from "@/server/permissions";
import {
  deriveBlocksAndSearchFromYDoc,
  extractTipTapJsonFromYDoc,
  loadOrMigratePageYDoc,
} from "@/server/realtime/ydoc-blocks";
import { recordPageActivity } from "@/server/services/comments";

export interface PageVersionSummaryDTO {
  id: string;
  pageId: string;
  reason: string;
  createdAt: string;
  createdBy: {
    id: string;
    name: string;
    email: string | null;
    avatarUrl: string | null;
  } | null;
}

export interface PageVersionDetailDTO {
  version: PageVersionSummaryDTO;
  doc: TipTapDocument;
  currentDoc: TipTapDocument;
  diff: BlockDiffItem[];
}

export interface RestorePageVersionResult {
  restoredVersionId: string;
  backupVersionId: string;
  doc: TipTapDocument;
}

export interface PurgeResult {
  purgedPagesCount: number;
  purgedVersionsCount: number;
}

function mapVersionSummary(v: {
  id: string;
  pageId: string;
  reason: string;
  createdAt: Date;
  creator: {
    id: string;
    name: string | null;
    email: string;
    avatarUrl: string | null;
  } | null;
}): PageVersionSummaryDTO {
  return {
    id: v.id,
    pageId: v.pageId,
    reason: v.reason,
    createdAt: v.createdAt.toISOString(),
    createdBy: v.creator
      ? {
          id: v.creator.id,
          name: v.creator.name || v.creator.email,
          email: v.creator.email,
          avatarUrl: v.creator.avatarUrl,
        }
      : null,
  };
}

/**
 * Loads the current TipTapDocument and encoded Y.Doc state for a page.
 */
async function loadCurrentPageYDocState(pageId: string): Promise<{
  ydoc: Y.Doc;
  state: Uint8Array<ArrayBuffer>;
  doc: TipTapDocument;
}> {
  const ydoc = new Y.Doc();
  await loadOrMigratePageYDoc(pageId, ydoc);
  const raw = Y.encodeStateAsUpdate(ydoc);
  const state = new Uint8Array(new ArrayBuffer(raw.byteLength));
  state.set(raw);
  const doc = extractTipTapJsonFromYDoc(ydoc);
  return { ydoc, state, doc };
}

/**
 * Creates a PageVersion snapshot from a Y.Doc (or the page's stored Y.Doc/blocks).
 */
export async function createPageVersionSnapshot(
  pageId: string,
  userId: string | null,
  reason: VersionReason = "manual",
  ydocOverride?: Y.Doc
): Promise<PageVersionSummaryDTO> {
  let state: Uint8Array<ArrayBuffer>;
  if (ydocOverride) {
    const raw = Y.encodeStateAsUpdate(ydocOverride);
    state = new Uint8Array(new ArrayBuffer(raw.byteLength));
    state.set(raw);
  } else {
    const loaded = await loadCurrentPageYDocState(pageId);
    state = loaded.state;
  }

  const created = await db.pageVersion.create({
    data: {
      pageId,
      snapshot: state,
      reason,
      createdBy: userId,
    },
    select: {
      id: true,
      pageId: true,
      reason: true,
      createdAt: true,
      creator: {
        select: { id: true, name: true, email: true, avatarUrl: true },
      },
    },
  });

  return mapVersionSummary(created);
}

/**
 * Creates an automatic snapshot if at least `intervalMs` (default 10 minutes) has elapsed
 * since the last snapshot for this page.
 */
export async function maybeCreateActiveEditingSnapshot(
  pageId: string,
  userId: string | null,
  ydoc?: Y.Doc,
  intervalMs: number = ACTIVE_EDIT_SNAPSHOT_INTERVAL_MS
): Promise<PageVersionSummaryDTO | null> {
  const latest = await db.pageVersion.findFirst({
    where: { pageId },
    orderBy: { createdAt: "desc" },
    select: { createdAt: true },
  });

  if (latest && Date.now() - latest.createdAt.getTime() < intervalMs) {
    return null;
  }

  return createPageVersionSnapshot(pageId, userId, "auto", ydoc);
}

/**
 * Lists all saved versions for a page (newest first).
 */
export async function listPageVersions(
  workspaceId: string,
  pageId: string
): Promise<PageVersionSummaryDTO[]> {
  await requirePageCan(pageId, "view");

  const page = await db.page.findFirst({
    where: { id: pageId, workspaceId },
    select: { id: true },
  });
  if (!page) {
    throw new NotFoundError("Page not found");
  }

  const versions = await db.pageVersion.findMany({
    where: { pageId },
    orderBy: { createdAt: "desc" },
    include: {
      creator: {
        select: { id: true, name: true, email: true, avatarUrl: true },
      },
    },
  });

  return versions.map(mapVersionSummary);
}

/**
 * Decodes a specific version snapshot for read-only preview and computes its diff against current content.
 */
export async function getPageVersionDetail(
  workspaceId: string,
  pageId: string,
  versionId: string
): Promise<PageVersionDetailDTO> {
  await requirePageCan(pageId, "view");

  const version = await db.pageVersion.findFirst({
    where: {
      id: versionId,
      pageId,
      page: { workspaceId },
    },
    include: {
      creator: {
        select: { id: true, name: true, email: true, avatarUrl: true },
      },
    },
  });
  if (!version) {
    throw new NotFoundError("Version not found");
  }

  const snapshotYDoc = new Y.Doc();
  Y.applyUpdate(snapshotYDoc, new Uint8Array(version.snapshot));
  const doc = extractTipTapJsonFromYDoc(snapshotYDoc);

  const current = await loadCurrentPageYDocState(pageId);
  const diff = computeBlockDiff(doc, current.doc);

  return {
    version: mapVersionSummary(version),
    doc,
    currentDoc: current.doc,
    diff,
  };
}

/**
 * Restores a page to a specific version.
 * Always creates a `"before_restore"` snapshot of the current state first so restore is reversible.
 */
export async function restorePageVersion(
  workspaceId: string,
  pageId: string,
  versionId: string
): Promise<RestorePageVersionResult> {
  const actor = await requirePageCan(pageId, "edit");

  const version = await db.pageVersion.findFirst({
    where: {
      id: versionId,
      pageId,
      page: { workspaceId },
    },
    select: { id: true, snapshot: true, createdAt: true },
  });
  if (!version) {
    throw new NotFoundError("Version not found");
  }

  // 1. Save current state as a reversible backup snapshot first
  const backup = await createPageVersionSnapshot(pageId, actor.userId, "before_restore");

  // 2. Decode target version snapshot into a Y.Doc
  const targetYDoc = new Y.Doc();
  Y.applyUpdate(targetYDoc, new Uint8Array(version.snapshot));
  const rawRestored = Y.encodeStateAsUpdate(targetYDoc);
  const restoredState = new Uint8Array(new ArrayBuffer(rawRestored.byteLength));
  restoredState.set(rawRestored);
  const doc = extractTipTapJsonFromYDoc(targetYDoc);

  // 3. Persist restored Y.Doc state and derive blocks + search index
  await db.pageYdoc.upsert({
    where: { pageId },
    create: { pageId, state: restoredState },
    update: { state: restoredState },
  });
  await deriveBlocksAndSearchFromYDoc(pageId, targetYDoc);

  await recordPageActivity(
    workspaceId,
    pageId,
    actor.userId,
    "edit",
    `Restored version from ${version.createdAt.toISOString()}`
  );

  return {
    restoredVersionId: version.id,
    backupVersionId: backup.id,
    doc,
  };
}

/**
 * Purges expired archived pages/rows (in Trash) and expired page versions older than retentionDays.
 */
export async function purgeExpiredTrashAndVersions(options?: {
  workspaceId?: string;
  now?: Date;
  trashRetentionDays?: number;
}): Promise<PurgeResult> {
  const now = options?.now ?? new Date();
  const trashDays = options?.trashRetentionDays ?? DEFAULT_RETENTION_DAYS;
  const trashCutoff = computeRetentionCutoff(now, trashDays);

  let purgedPagesCount = 0;
  let purgedVersionsCount = 0;

  if (options?.workspaceId) {
    await requireMember(options.workspaceId, MembershipRole.admin);
    const ws = await db.workspace.findUnique({
      where: { id: options.workspaceId },
      select: { versionRetentionDays: true },
    });
    const versionCutoff = computeRetentionCutoff(
      now,
      ws?.versionRetentionDays ?? DEFAULT_RETENTION_DAYS
    );

    const deletedPages = await db.page.deleteMany({
      where: {
        workspaceId: options.workspaceId,
        isArchived: true,
        archivedAt: { lt: trashCutoff },
      },
    });
    purgedPagesCount += deletedPages.count;

    const deletedVersions = await db.pageVersion.deleteMany({
      where: {
        page: { workspaceId: options.workspaceId },
        createdAt: { lt: versionCutoff },
      },
    });
    purgedVersionsCount += deletedVersions.count;
  } else {
    const deletedPages = await db.page.deleteMany({
      where: {
        isArchived: true,
        archivedAt: { lt: trashCutoff },
      },
    });
    purgedPagesCount += deletedPages.count;

    const workspaces = await db.workspace.findMany({
      select: { id: true, versionRetentionDays: true },
    });
    for (const ws of workspaces) {
      const versionCutoff = computeRetentionCutoff(now, ws.versionRetentionDays);
      const deletedVersions = await db.pageVersion.deleteMany({
        where: {
          page: { workspaceId: ws.id },
          createdAt: { lt: versionCutoff },
        },
      });
      purgedVersionsCount += deletedVersions.count;
    }
  }

  return { purgedPagesCount, purgedVersionsCount };
}
