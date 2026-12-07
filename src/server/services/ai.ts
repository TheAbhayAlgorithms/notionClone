import { MembershipRole, PageKind, Prisma } from "@prisma/client";
import {
  chunkPageText,
  computeDeterministicEmbedding,
  cosineSimilarity,
  estimateAutofillCost,
  interpolatePromptTemplate,
  type AiEditorAction,
} from "@/lib/ai";
import type { PropertyValue } from "@/lib/database-properties";
import { db } from "@/lib/db";
import { NotFoundError } from "@/server/errors";
import { can, requireMember, requirePageCan } from "@/server/permissions";
import { generateAiText, streamAiText, type LlmProvider } from "@/server/ai/llm";

function buildActionPrompt(
  action: AiEditorAction,
  text: string,
  extra?: { tone?: string; language?: string; instruction?: string }
): string {
  switch (action) {
    case "improve":
      return `Improve writing: ${text}`;
    case "fix_grammar":
      return `Fix grammar: ${text}`;
    case "shorten":
      return `Shorten: ${text}`;
    case "expand":
      return `Expand: ${text}`;
    case "change_tone":
      return `Change tone to ${extra?.tone ?? "professional"}: ${text}`;
    case "translate":
      return `Translate to ${extra?.language ?? "Spanish"}: ${text}`;
    case "summarize":
      return `Summarize page: ${text}`;
    case "action_items":
      return `Extract action items as to-dos: ${text}`;
    case "outline":
      return `Generate outline: ${text}`;
    case "continue_writing":
      return `Continue writing: ${text}`;
    case "ask_ai":
      return `${extra?.instruction ?? "Answer"}: ${text}`;
  }
}

export async function* streamEditorAiAction(
  workspaceId: string,
  pageId: string,
  input: {
    action: AiEditorAction;
    text: string;
    tone?: string;
    language?: string;
    instruction?: string;
  },
  provider?: LlmProvider
): AsyncGenerator<string> {
  const perm = await requirePageCan(pageId, "view");
  const prompt = buildActionPrompt(input.action, input.text, {
    tone: input.tone,
    language: input.language,
    instruction: input.instruction,
  });

  yield* streamAiText(workspaceId, perm.userId, input.action, { prompt }, provider);
}

/**
 * Re-indexes a page's text into chunks + embeddings for Ask Your Workspace Q&A.
 */
export async function reindexPageEmbeddings(
  workspaceId: string,
  pageId: string,
  plainText: string
): Promise<number> {
  const chunks = chunkPageText(plainText);
  await db.pageEmbeddingChunk.deleteMany({ where: { pageId } });
  if (chunks.length === 0) return 0;

  await db.pageEmbeddingChunk.createMany({
    data: chunks.map((content, chunkIndex) => ({
      workspaceId,
      pageId,
      chunkIndex,
      content,
      embedding: computeDeterministicEmbedding(content),
    })),
  });
  return chunks.length;
}

export interface RetrievedChunk {
  pageId: string;
  pageTitle: string;
  content: string;
  score: number;
}

/**
 * Retrieves top semantic chunks strictly filtered by `can(userId, "view", pageId)`.
 * Never returns or exposes chunks from pages the user cannot access.
 */
export async function retrieveAllowedChunks(
  workspaceId: string,
  userId: string,
  question: string,
  topK: number = 5
): Promise<RetrievedChunk[]> {
  const queryVec = computeDeterministicEmbedding(question);
  const allChunks = await db.pageEmbeddingChunk.findMany({
    where: { workspaceId },
    select: { pageId: true, content: true, embedding: true },
  });

  if (allChunks.length === 0) return [];

  const uniquePageIds = Array.from(new Set(allChunks.map((c) => c.pageId)));
  const accessMap = new Map<string, { allowed: boolean; title: string }>();

  const pages = await db.page.findMany({
    where: { id: { in: uniquePageIds }, workspaceId, isArchived: false },
    select: { id: true, title: true },
  });
  const titleById = new Map(pages.map((p) => [p.id, p.title || "Untitled"]));

  for (const pid of uniquePageIds) {
    if (!titleById.has(pid)) {
      accessMap.set(pid, { allowed: false, title: "" });
      continue;
    }
    const perm = await can(userId, "view", pid);
    accessMap.set(pid, { allowed: perm.allowed, title: titleById.get(pid) ?? "Untitled" });
  }

  const scored: RetrievedChunk[] = [];
  for (const chunk of allChunks) {
    const access = accessMap.get(chunk.pageId);
    if (!access?.allowed) continue;
    const score = cosineSimilarity(queryVec, chunk.embedding);
    scored.push({
      pageId: chunk.pageId,
      pageTitle: access.title,
      content: chunk.content,
      score,
    });
  }

  return scored.sort((a, b) => b.score - a.score).slice(0, topK);
}

/**
 * Answers a workspace Q&A question using only chunks the user is permitted to view.
 */
export async function askWorkspaceQuestion(
  workspaceId: string,
  question: string,
  provider?: LlmProvider
): Promise<{
  answer: string;
  sources: Array<{ pageId: string; title: string }>;
  aiGenerated: true;
}> {
  const member = await requireMember(workspaceId, MembershipRole.guest);
  const chunks = await retrieveAllowedChunks(workspaceId, member.userId, question, 5);

  const contextLines = chunks.map((c) => `- [${c.pageTitle}] ${c.content}`).join("\n");
  const prompt = `Question: ${question}\nContext:\n${contextLines}`;
  const res = await generateAiText(
    workspaceId,
    member.userId,
    "ask_workspace",
    { prompt },
    provider
  );

  const seen = new Set<string>();
  const sources: Array<{ pageId: string; title: string }> = [];
  for (const c of chunks) {
    if (!seen.has(c.pageId)) {
      seen.add(c.pageId);
      sources.push({ pageId: c.pageId, title: c.pageTitle });
    }
  }

  return {
    answer: res.text,
    sources,
    aiGenerated: true,
  };
}

/**
 * Estimates cost or runs `ai_autofill` across all active rows of a database.
 */
export async function runDatabaseAiAutofill(
  workspaceId: string,
  databaseId: string,
  propertyId: string,
  options?: { estimateOnly?: boolean; provider?: LlmProvider }
): Promise<{
  updatedCount: number;
  estimatedTokens: number;
  estimatedUsd: string;
}> {
  const actor = await requirePageCan(databaseId, "edit");

  const prop = await db.dbProperty.findFirst({
    where: { id: propertyId, databaseId },
    select: { id: true, name: true, type: true, config: true },
  });
  if (!prop) {
    throw new NotFoundError("Property not found");
  }

  const config =
    prop.config && typeof prop.config === "object" && !Array.isArray(prop.config)
      ? (prop.config as { aiPromptTemplate?: string })
      : {};
  const template = config.aiPromptTemplate?.trim() || "Summarize {{Title}}";

  const [allProps, rows] = await Promise.all([
    db.dbProperty.findMany({
      where: { databaseId },
      select: { id: true, name: true },
    }),
    db.page.findMany({
      where: { workspaceId, databaseId, isArchived: false, kind: PageKind.page },
      select: { id: true, title: true, properties: true },
    }),
  ]);

  const estimate = estimateAutofillCost(rows.length, template.length + 40);
  if (options?.estimateOnly) {
    return {
      updatedCount: 0,
      ...estimate,
    };
  }

  let updatedCount = 0;
  for (const row of rows) {
    const propsObj =
      row.properties && typeof row.properties === "object" && !Array.isArray(row.properties)
        ? (row.properties as Record<string, PropertyValue>)
        : {};

    const byName: Record<string, string> = {};
    for (const p of allProps) {
      const val = propsObj[p.id]?.value;
      byName[p.name] =
        val === null || val === undefined
          ? ""
          : Array.isArray(val)
            ? val.join(", ")
            : typeof val === "object"
              ? JSON.stringify(val)
              : String(val);
    }

    const prompt = interpolatePromptTemplate(template, row.title, byName);
    const res = await generateAiText(
      workspaceId,
      actor.userId,
      "ai_autofill",
      { prompt },
      options?.provider
    );

    const nextProps: Record<string, PropertyValue> = {
      ...propsObj,
      [propertyId]: { type: "ai_autofill", value: res.text },
    };

    await db.page.update({
      where: { id: row.id },
      data: { properties: nextProps as unknown as Prisma.InputJsonValue },
    });
    updatedCount++;
  }

  return {
    updatedCount,
    ...estimate,
  };
}

export async function updateWorkspaceAiSettings(
  workspaceId: string,
  aiEnabled: boolean
): Promise<{ aiEnabled: boolean }> {
  await requireMember(workspaceId, MembershipRole.admin);
  const updated = await db.workspace.update({
    where: { id: workspaceId },
    data: { aiEnabled },
    select: { aiEnabled: true },
  });
  return updated;
}
