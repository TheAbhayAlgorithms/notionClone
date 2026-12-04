import JSZip from "jszip";
import { MembershipRole, PageKind, Prisma } from "@prisma/client";
import { generateKeyBetween } from "fractional-indexing";
import * as Y from "yjs";
import { db } from "@/lib/db";
import {
  CURRENT_DOC_SCHEMA_VERSION,
  type TipTapDocument,
  type TipTapNode,
} from "@/lib/editor-schema";
import {
  blocksToHtml,
  blocksToMarkdown,
  buildSimplePdfBuffer,
  htmlToBlocks,
  markdownToBlocks,
  type ConversionIssue,
} from "@/lib/import-export/converters";
import {
  databaseToCsv,
  iterateMappedCsvRows,
  type CsvColumnMapping,
} from "@/lib/import-export/csv";
import { NotFoundError } from "@/server/errors";
import { requireMember, requirePageCan } from "@/server/permissions";
import { extractTipTapJsonFromYDoc, loadOrMigratePageYDoc } from "@/server/realtime/ydoc-blocks";
import { getObjectFromS3, uploadTransferArtifactToS3 } from "@/server/s3";
import { indexPageForSearch } from "@/server/services/search";

export interface TransferJobDTO {
  id: string;
  workspaceId: string;
  direction: string;
  format: string;
  status: string;
  progress: number;
  totalItems: number;
  processed: number;
  fileName: string | null;
  mimeType: string | null;
  errors: ConversionIssue[];
  resultMeta: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}

export interface StreamPageInput {
  tempId?: string;
  parentTempId?: string | null;
  title: string;
  icon?: string | null;
  doc: TipTapDocument;
}

export interface StreamImportResult {
  createdCount: number;
  idMap: Map<string, string>;
  errors: ConversionIssue[];
}

function sanitizeFileName(name: string): string {
  const cleaned = name.replace(/[<>:"/\\|?*\x00-\x1F]/g, "_").trim();
  return cleaned.length > 0 ? cleaned.slice(0, 80) : "Untitled";
}

function mapJobDto(job: {
  id: string;
  workspaceId: string;
  direction: string;
  format: string;
  status: string;
  progress: number;
  totalItems: number;
  processed: number;
  fileName: string | null;
  mimeType: string | null;
  errors: Prisma.JsonValue;
  resultMeta: Prisma.JsonValue;
  createdAt: Date;
  updatedAt: Date;
}): TransferJobDTO {
  return {
    id: job.id,
    workspaceId: job.workspaceId,
    direction: job.direction,
    format: job.format,
    status: job.status,
    progress: job.progress,
    totalItems: job.totalItems,
    processed: job.processed,
    fileName: job.fileName,
    mimeType: job.mimeType,
    errors: Array.isArray(job.errors) ? (job.errors as unknown as ConversionIssue[]) : [],
    resultMeta:
      job.resultMeta && typeof job.resultMeta === "object" && !Array.isArray(job.resultMeta)
        ? (job.resultMeta as Record<string, unknown>)
        : {},
    createdAt: job.createdAt.toISOString(),
    updatedAt: job.updatedAt.toISOString(),
  };
}

async function loadPageTipTapDoc(pageId: string): Promise<TipTapDocument> {
  const ydoc = new Y.Doc();
  await loadOrMigratePageYDoc(pageId, ydoc);
  return extractTipTapJsonFromYDoc(ydoc);
}

function collectImageSources(nodes: TipTapNode[]): string[] {
  const srcs: string[] = [];
  for (const n of nodes) {
    if (n.type === "imageBlock" && typeof n.attrs?.src === "string" && n.attrs.src.length > 0) {
      srcs.push(n.attrs.src);
    }
    if (Array.isArray(n.content)) {
      srcs.push(...collectImageSources(n.content));
    }
  }
  return srcs;
}

function remapPageLinksInDoc(doc: TipTapDocument, idMap: Map<string, string>): TipTapDocument {
  function walk(node: TipTapNode): TipTapNode {
    const next: TipTapNode = { ...node };
    if (node.type === "pageLink" && typeof node.attrs?.pageId === "string") {
      const mapped = idMap.get(node.attrs.pageId);
      if (mapped) {
        next.attrs = { ...node.attrs, pageId: mapped };
      }
    }
    if (Array.isArray(node.content)) {
      next.content = node.content.map(walk);
    }
    return next;
  }
  return { type: "doc", content: (doc.content ?? []).map(walk) };
}

/**
 * Exports a single page (and optionally its child pages as nested folders in a zip).
 */
export async function exportSinglePage(
  workspaceId: string,
  pageId: string,
  format: "markdown" | "html" | "pdf" | "json" | "zip"
): Promise<{ body: Buffer; fileName: string; mimeType: string }> {
  await requirePageCan(pageId, "view");

  const page = await db.page.findFirst({
    where: { id: pageId, workspaceId, isArchived: false },
    select: { id: true, title: true, icon: true, kind: true, properties: true },
  });
  if (!page) {
    throw new NotFoundError("Page not found");
  }

  const baseName = sanitizeFileName(page.title || "Untitled");
  const doc = await loadPageTipTapDoc(page.id);

  if (format === "markdown") {
    const md = `# ${page.title || "Untitled"}\n\n${blocksToMarkdown(doc).output}`;
    return {
      body: Buffer.from(md, "utf8"),
      fileName: `${baseName}.md`,
      mimeType: "text/markdown; charset=utf-8",
    };
  }

  if (format === "html") {
    const html = blocksToHtml(doc, { title: page.title || "Untitled", standalone: true }).output;
    return {
      body: Buffer.from(html, "utf8"),
      fileName: `${baseName}.html`,
      mimeType: "text/html; charset=utf-8",
    };
  }

  if (format === "pdf") {
    const pdf = buildSimplePdfBuffer(page.title || "Untitled", doc);
    return {
      body: pdf,
      fileName: `${baseName}.pdf`,
      mimeType: "application/pdf",
    };
  }

  if (format === "json") {
    const payload = JSON.stringify(
      {
        schemaVersion: CURRENT_DOC_SCHEMA_VERSION,
        page: {
          id: page.id,
          title: page.title,
          icon: page.icon,
          kind: page.kind,
          properties: page.properties,
        },
        doc,
      },
      null,
      2
    );
    return {
      body: Buffer.from(payload, "utf8"),
      fileName: `${baseName}.json`,
      mimeType: "application/json; charset=utf-8",
    };
  }

  // format === "zip": include child pages as nested folders + images
  const zip = await buildPagesZipArchive(workspaceId, "markdown", page.id);
  return {
    body: zip.buffer,
    fileName: `${baseName}.zip`,
    mimeType: "application/zip",
  };
}

/**
 * Exports a database to CSV or full-fidelity JSON.
 */
export async function exportDatabase(
  workspaceId: string,
  databaseId: string,
  format: "csv" | "json"
): Promise<{ body: Buffer; fileName: string; mimeType: string }> {
  await requirePageCan(databaseId, "view");

  const database = await db.page.findFirst({
    where: { id: databaseId, workspaceId, kind: PageKind.database, isArchived: false },
    select: { id: true, title: true },
  });
  if (!database) {
    throw new NotFoundError("Database not found");
  }

  const [properties, rows] = await Promise.all([
    db.dbProperty.findMany({
      where: { databaseId },
      orderBy: { position: "asc" },
      select: { id: true, name: true, type: true, config: true },
    }),
    db.page.findMany({
      where: { workspaceId, databaseId, isArchived: false },
      orderBy: { position: "asc" },
      select: { id: true, title: true, properties: true },
    }),
  ]);

  const baseName = sanitizeFileName(database.title || "Database");

  if (format === "csv") {
    const csv = databaseToCsv(
      properties,
      rows.map((r) => ({
        title: r.title,
        properties: (r.properties ?? {}) as Record<string, unknown>,
      }))
    );
    return {
      body: Buffer.from(csv, "utf8"),
      fileName: `${baseName}.csv`,
      mimeType: "text/csv; charset=utf-8",
    };
  }

  const payload = JSON.stringify(
    {
      database: { id: database.id, title: database.title },
      properties,
      rows,
    },
    null,
    2
  );
  return {
    body: Buffer.from(payload, "utf8"),
    fileName: `${baseName}.json`,
    mimeType: "application/json; charset=utf-8",
  };
}

async function buildPagesZipArchive(
  workspaceId: string,
  format: "markdown" | "html" | "pdf" | "json",
  rootPageId?: string,
  onProgress?: (processed: number, total: number) => Promise<void>
): Promise<{ buffer: Buffer; issues: ConversionIssue[]; total: number }> {
  const allPages = await db.page.findMany({
    where: { workspaceId, databaseId: null, isArchived: false },
    orderBy: { position: "asc" },
    select: { id: true, parentId: true, title: true, kind: true, icon: true, properties: true },
  });

  const childrenByParent = new Map<string | null, typeof allPages>();
  for (const p of allPages) {
    const key = p.parentId ?? null;
    const list = childrenByParent.get(key) ?? [];
    list.push(p);
    childrenByParent.set(key, list);
  }

  const targetRoots = rootPageId
    ? allPages.filter((p) => p.id === rootPageId)
    : (childrenByParent.get(null) ?? []);

  const ordered: Array<{ page: (typeof allPages)[number]; folderPath: string }> = [];
  function collect(list: typeof allPages, prefix: string) {
    for (const p of list) {
      const safe = sanitizeFileName(p.title || "Untitled");
      ordered.push({ page: p, folderPath: prefix });
      const kids = childrenByParent.get(p.id) ?? [];
      if (kids.length > 0) {
        collect(kids, prefix ? `${prefix}/${safe}` : safe);
      }
    }
  }
  collect(targetRoots, "");

  const zip = new JSZip();
  const imagesFolder = zip.folder("images");
  const issues: ConversionIssue[] = [];
  let processed = 0;

  for (const item of ordered) {
    const { page, folderPath } = item;
    const safeTitle = sanitizeFileName(page.title || "Untitled");
    const prefix = folderPath ? `${folderPath}/` : "";

    if (page.kind === PageKind.database) {
      const exported = await exportDatabase(
        workspaceId,
        page.id,
        format === "json" ? "json" : "csv"
      );
      zip.file(`${prefix}${safeTitle}.${format === "json" ? "json" : "csv"}`, exported.body);
    } else {
      const doc = await loadPageTipTapDoc(page.id);
      const imageSources = collectImageSources(doc.content ?? []);
      const imageRewriteMap = new Map<string, string>();

      for (const src of imageSources) {
        if (src.startsWith("/api/files/")) {
          const storageKey = decodeURIComponent(src.replace("/api/files/", ""));
          const obj = await getObjectFromS3(storageKey);
          if (obj) {
            const imgName = sanitizeFileName(storageKey.split("/").pop() ?? "image.png");
            imagesFolder?.file(imgName, obj.body);
            const depth = folderPath ? folderPath.split("/").length : 0;
            const relPrefix = "../".repeat(depth);
            imageRewriteMap.set(src, `${relPrefix}images/${imgName}`);
          }
        }
      }

      const rewrite = (s: string) => imageRewriteMap.get(s) ?? s;

      if (format === "markdown") {
        const res = blocksToMarkdown(doc, { imageRewrite: rewrite });
        issues.push(...res.issues);
        zip.file(`${prefix}${safeTitle}.md`, `# ${page.title || "Untitled"}\n\n${res.output}`);
      } else if (format === "html") {
        const res = blocksToHtml(doc, {
          title: page.title || "Untitled",
          standalone: true,
          imageRewrite: rewrite,
        });
        issues.push(...res.issues);
        zip.file(`${prefix}${safeTitle}.html`, res.output);
      } else if (format === "pdf") {
        const pdf = buildSimplePdfBuffer(page.title || "Untitled", doc);
        zip.file(`${prefix}${safeTitle}.pdf`, pdf);
      } else {
        zip.file(
          `${prefix}${safeTitle}.json`,
          JSON.stringify({ id: page.id, title: page.title, icon: page.icon, doc }, null, 2)
        );
      }
    }

    processed++;
    if (onProgress && processed % 10 === 0) {
      await onProgress(processed, ordered.length);
    }
  }

  if (onProgress) {
    await onProgress(ordered.length, ordered.length);
  }

  const buffer = await zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
  return { buffer, issues, total: ordered.length };
}

/**
 * Starts a background workspace export job and returns its TransferJobDTO immediately.
 */
export async function startWorkspaceExportJob(
  workspaceId: string,
  format: "markdown" | "html" | "pdf" | "json"
): Promise<TransferJobDTO> {
  const actor = await requireMember(workspaceId, MembershipRole.member);

  const job = await db.transferJob.create({
    data: {
      workspaceId,
      userId: actor.userId,
      direction: "export",
      format,
      status: "running",
      progress: 0,
    },
  });

  setImmediate(() => {
    void (async () => {
      try {
        const archive = await buildPagesZipArchive(
          workspaceId,
          format,
          undefined,
          async (processed, total) => {
            const progress = total > 0 ? Math.round((processed / total) * 90) : 90;
            await db.transferJob.update({
              where: { id: job.id },
              data: { processed, totalItems: total, progress },
            });
          }
        );

        const fileName = `workspace-export-${format}.zip`;
        const storageKey = await uploadTransferArtifactToS3(
          workspaceId,
          job.id,
          fileName,
          archive.buffer,
          "application/zip"
        );

        await db.transferJob.update({
          where: { id: job.id },
          data: {
            status: "completed",
            progress: 100,
            processed: archive.total,
            totalItems: archive.total,
            storageKey,
            fileName,
            mimeType: "application/zip",
            errors: archive.issues as unknown as Prisma.InputJsonValue,
          },
        });
      } catch (err) {
        await db.transferJob.update({
          where: { id: job.id },
          data: {
            status: "failed",
            errors: [
              { item: "workspace", reason: err instanceof Error ? err.message : "Export failed" },
            ] as unknown as Prisma.InputJsonValue,
          },
        });
      }
    })();
  });

  return mapJobDto(job);
}

/**
 * Streams/batches page creation so large imports (5k+ pages) do not exhaust memory.
 */
export async function streamImportPages(
  workspaceId: string,
  userId: string,
  source: AsyncIterable<StreamPageInput> | Iterable<StreamPageInput>,
  options?: {
    batchSize?: number;
    onBatch?: (createdSoFar: number) => Promise<void>;
  }
): Promise<StreamImportResult> {
  const batchSize = options?.batchSize ?? 50;
  const idMap = new Map<string, string>();
  const errors: ConversionIssue[] = [];
  let createdCount = 0;
  let lastPos: string | null = null;
  let batch: StreamPageInput[] = [];

  const flushBatch = async (items: StreamPageInput[]) => {
    if (items.length === 0) return;

    const rowsToCreate: Array<{
      id: string;
      workspaceId: string;
      parentId: string | null;
      title: string;
      icon: string | null;
      position: string;
      createdBy: string;
      doc: TipTapDocument;
    }> = [];

    for (const item of items) {
      const newId = crypto.randomUUID();
      if (item.tempId) {
        idMap.set(item.tempId, newId);
      }
      const parentId = item.parentTempId ? (idMap.get(item.parentTempId) ?? null) : null;
      lastPos = generateKeyBetween(lastPos, null);
      rowsToCreate.push({
        id: newId,
        workspaceId,
        parentId,
        title: item.title || "Untitled",
        icon: item.icon ?? null,
        position: lastPos,
        createdBy: userId,
        doc: remapPageLinksInDoc(item.doc, idMap),
      });
    }

    await db.page.createMany({
      data: rowsToCreate.map((r) => ({
        id: r.id,
        workspaceId: r.workspaceId,
        parentId: r.parentId,
        title: r.title,
        icon: r.icon,
        position: r.position,
        createdBy: r.createdBy,
      })),
    });

    const blockRows: Array<{
      pageId: string;
      type: string;
      content: Prisma.InputJsonValue;
      position: string;
    }> = [];

    for (const r of rowsToCreate) {
      let bPos: string | null = null;
      for (const node of r.doc.content ?? []) {
        bPos = generateKeyBetween(bPos, null);
        blockRows.push({
          pageId: r.id,
          type: node.type,
          content: {
            schemaVersion: CURRENT_DOC_SCHEMA_VERSION,
            node,
          } as unknown as Prisma.InputJsonValue,
          position: bPos,
        });
      }
    }

    if (blockRows.length > 0) {
      await db.block.createMany({ data: blockRows });
    }

    createdCount += rowsToCreate.length;
    if (options?.onBatch) {
      await options.onBatch(createdCount);
    }
  };

  for await (const item of source) {
    batch.push(item);
    if (batch.length >= batchSize) {
      await flushBatch(batch);
      batch = [];
    }
  }
  await flushBatch(batch);

  return { createdCount, idMap, errors };
}

/**
 * Imports Markdown, HTML, CSV (with column mapping), or Notion export zip into the workspace.
 */
export async function startImportJob(
  workspaceId: string,
  input: {
    format: "markdown" | "html" | "csv" | "notion_zip";
    fileName: string;
    contentText?: string;
    zipBuffer?: Buffer;
    csvMappings?: CsvColumnMapping[];
    databaseTitle?: string;
  }
): Promise<TransferJobDTO> {
  const actor = await requireMember(workspaceId, MembershipRole.member);

  const job = await db.transferJob.create({
    data: {
      workspaceId,
      userId: actor.userId,
      direction: "import",
      format: input.format,
      status: "running",
      progress: 10,
      fileName: input.fileName,
    },
  });

  try {
    const errors: ConversionIssue[] = [];
    let createdPageIds: string[] = [];
    let createdDatabaseId: string | null = null;

    if (input.format === "markdown" && input.contentText !== undefined) {
      const title = input.fileName.replace(/\.md$/i, "") || "Imported Page";
      const parsed = markdownToBlocks(input.contentText);
      errors.push(...parsed.issues);
      const res = await streamImportPages(workspaceId, actor.userId, [
        { tempId: "single", title, doc: parsed.output },
      ]);
      createdPageIds = Array.from(res.idMap.values());
      for (const pid of createdPageIds) {
        await indexPageForSearch(pid);
      }
    } else if (input.format === "html" && input.contentText !== undefined) {
      const titleMatch = /<title>([^<]+)<\/title>/i.exec(input.contentText);
      const title =
        titleMatch?.[1]?.trim() || input.fileName.replace(/\.html?$/i, "") || "Imported HTML";
      const parsed = htmlToBlocks(input.contentText);
      errors.push(...parsed.issues);
      const res = await streamImportPages(workspaceId, actor.userId, [
        { tempId: "single", title, doc: parsed.output },
      ]);
      createdPageIds = Array.from(res.idMap.values());
      for (const pid of createdPageIds) {
        await indexPageForSearch(pid);
      }
    } else if (input.format === "csv" && input.contentText !== undefined) {
      const mappings = input.csvMappings ?? [];
      const dbTitle =
        input.databaseTitle?.trim() || input.fileName.replace(/\.csv$/i, "") || "Imported Database";
      const createdDb = await importCsvAsDatabase(
        workspaceId,
        actor.userId,
        dbTitle,
        input.contentText,
        mappings,
        errors
      );
      createdDatabaseId = createdDb.databaseId;
    } else if (input.format === "notion_zip" && input.zipBuffer) {
      const zip = await JSZip.loadAsync(input.zipBuffer);
      const entries = Object.values(zip.files).filter((f) => !f.dir);
      const pageInputs: StreamPageInput[] = [];
      const folderMap = new Map<string, string>();

      for (const entry of entries) {
        if (entry.name.endsWith(".md")) {
          const text = await entry.async("string");
          const parts = entry.name.split("/");
          const fileBase = parts.pop()!.replace(/\.md$/i, "");
          const folder = parts.join("/");
          const parsed = markdownToBlocks(text);
          errors.push(...parsed.issues);
          const tempId = entry.name;
          const parentTempId = folder ? (folderMap.get(folder) ?? null) : null;
          folderMap.set(folder ? `${folder}/${fileBase}` : fileBase, tempId);
          pageInputs.push({ tempId, parentTempId, title: fileBase, doc: parsed.output });
        } else if (entry.name.endsWith(".html")) {
          const text = await entry.async("string");
          const fileBase = entry.name
            .split("/")
            .pop()!
            .replace(/\.html?$/i, "");
          const parsed = htmlToBlocks(text);
          errors.push(...parsed.issues);
          pageInputs.push({ tempId: entry.name, title: fileBase, doc: parsed.output });
        } else if (entry.name.endsWith(".csv")) {
          const csvText = await entry.async("string");
          const dbTitle = entry.name
            .split("/")
            .pop()!
            .replace(/\.csv$/i, "");
          const res = await importCsvAsDatabase(
            workspaceId,
            actor.userId,
            dbTitle,
            csvText,
            [],
            errors
          );
          if (!createdDatabaseId) createdDatabaseId = res.databaseId;
        }
      }

      const res = await streamImportPages(workspaceId, actor.userId, pageInputs);
      createdPageIds = Array.from(res.idMap.values());
    }

    const updated = await db.transferJob.update({
      where: { id: job.id },
      data: {
        status: "completed",
        progress: 100,
        processed: createdPageIds.length || 1,
        totalItems: createdPageIds.length || 1,
        errors: errors as unknown as Prisma.InputJsonValue,
        resultMeta: {
          createdPageIds,
          createdDatabaseId,
        } as unknown as Prisma.InputJsonValue,
      },
    });
    return mapJobDto(updated);
  } catch (err) {
    const failed = await db.transferJob.update({
      where: { id: job.id },
      data: {
        status: "failed",
        errors: [
          { item: input.fileName, reason: err instanceof Error ? err.message : "Import failed" },
        ] as unknown as Prisma.InputJsonValue,
      },
    });
    return mapJobDto(failed);
  }
}

async function importCsvAsDatabase(
  workspaceId: string,
  userId: string,
  title: string,
  csvText: string,
  mappings: CsvColumnMapping[],
  errors: ConversionIssue[]
): Promise<{ databaseId: string; rowCount: number }> {
  const pos = generateKeyBetween(null, null);
  const database = await db.page.create({
    data: {
      workspaceId,
      kind: PageKind.database,
      title,
      position: pos,
      createdBy: userId,
    },
  });

  await db.dbView.create({
    data: {
      databaseId: database.id,
      name: "Table",
      type: "table",
      position: generateKeyBetween(null, null),
    },
  });

  const nonTitleMappings = mappings.filter((m) => !m.isTitle && m.type !== "title");
  const propertyIdByName = new Map<string, string>();
  let propPos: string | null = null;

  for (const m of nonTitleMappings) {
    propPos = generateKeyBetween(propPos, null);
    const prop = await db.dbProperty.create({
      data: {
        databaseId: database.id,
        name: m.propertyName || m.column,
        type: m.type,
        position: propPos,
      },
    });
    propertyIdByName.set(m.propertyName, prop.id);
  }

  let rowPos: string | null = null;
  let rowCount = 0;
  let batch: Array<{
    workspaceId: string;
    databaseId: string;
    title: string;
    properties: Prisma.InputJsonValue;
    position: string;
    createdBy: string;
  }> = [];

  for (const row of iterateMappedCsvRows(csvText, mappings, propertyIdByName)) {
    rowPos = generateKeyBetween(rowPos, null);
    for (const w of row.warnings) {
      errors.push({ item: row.title, reason: w });
    }
    batch.push({
      workspaceId,
      databaseId: database.id,
      title: row.title,
      properties: row.properties as unknown as Prisma.InputJsonValue,
      position: rowPos,
      createdBy: userId,
    });
    rowCount++;

    if (batch.length >= 50) {
      await db.page.createMany({ data: batch });
      batch = [];
    }
  }

  if (batch.length > 0) {
    await db.page.createMany({ data: batch });
  }

  return { databaseId: database.id, rowCount };
}

export async function getTransferJob(workspaceId: string, jobId: string): Promise<TransferJobDTO> {
  await requireMember(workspaceId, MembershipRole.guest);
  const job = await db.transferJob.findFirst({
    where: { id: jobId, workspaceId },
  });
  if (!job) {
    throw new NotFoundError("Transfer job not found");
  }
  return mapJobDto(job);
}

export async function getTransferDownload(
  workspaceId: string,
  jobId: string
): Promise<{ body: Uint8Array; fileName: string; mimeType: string }> {
  await requireMember(workspaceId, MembershipRole.guest);
  const job = await db.transferJob.findFirst({
    where: { id: jobId, workspaceId },
  });
  if (!job || !job.storageKey) {
    throw new NotFoundError("Export file not found");
  }
  const obj = await getObjectFromS3(job.storageKey);
  if (!obj) {
    throw new NotFoundError("Export artifact missing");
  }
  return {
    body: obj.body,
    fileName: job.fileName ?? "export.zip",
    mimeType: job.mimeType ?? obj.contentType,
  };
}
