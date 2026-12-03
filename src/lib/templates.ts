import { z } from "zod";

export const TEMPLATE_KINDS = ["page", "database_row"] as const;
export type TemplateKind = (typeof TEMPLATE_KINDS)[number];

export const REPEAT_INTERVALS = ["none", "daily", "weekly", "monthly"] as const;
export type RepeatInterval = (typeof REPEAT_INTERVALS)[number];

export interface TemplateBlockSnapshot {
  type: string;
  content: Record<string, unknown>;
  position: string;
}

export interface TemplateDTO {
  id: string;
  workspaceId: string;
  kind: TemplateKind;
  databaseId: string | null;
  sourcePageId: string | null;
  name: string;
  icon: string | null;
  description: string | null;
  isDefault: boolean;
  defaultProperties: Record<string, unknown>;
  blocksSnapshot: TemplateBlockSnapshot[];
  repeatInterval: RepeatInterval;
  nextRunAt: string | null;
  lastRunAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface BuiltinStarterTemplate {
  id: string;
  name: string;
  icon: string;
  description: string;
  blocks: Array<Record<string, unknown>>;
}

export const BUILTIN_STARTER_TEMPLATES: BuiltinStarterTemplate[] = [
  {
    id: "starter-meeting-notes",
    name: "Meeting notes",
    icon: "📝",
    description: "Agenda, attendees, discussion notes, and action items.",
    blocks: [
      {
        type: "heading",
        attrs: { level: 2 },
        content: [{ type: "text", text: "Meeting — {{today}}" }],
      },
      { type: "paragraph", content: [{ type: "text", text: "Facilitator: {{me}}" }] },
      { type: "heading", attrs: { level: 3 }, content: [{ type: "text", text: "Agenda" }] },
      {
        type: "bulletList",
        content: [
          {
            type: "listItem",
            content: [{ type: "paragraph", content: [{ type: "text", text: "Topic 1" }] }],
          },
        ],
      },
      { type: "heading", attrs: { level: 3 }, content: [{ type: "text", text: "Action items" }] },
      {
        type: "taskList",
        content: [
          {
            type: "taskItem",
            attrs: { checked: false },
            content: [
              { type: "paragraph", content: [{ type: "text", text: "Follow up on next steps" }] },
            ],
          },
        ],
      },
    ],
  },
  {
    id: "starter-project-brief",
    name: "Project brief",
    icon: "🎯",
    description: "Problem statement, goals, scope, and milestones.",
    blocks: [
      { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "Overview" }] },
      { type: "paragraph", content: [{ type: "text", text: "Owner: {{me}} · Created {{today}}" }] },
      {
        type: "heading",
        attrs: { level: 2 },
        content: [{ type: "text", text: "Goals & Non-goals" }],
      },
      {
        type: "bulletList",
        content: [
          {
            type: "listItem",
            content: [
              { type: "paragraph", content: [{ type: "text", text: "Primary objective" }] },
            ],
          },
        ],
      },
    ],
  },
  {
    id: "starter-weekly-plan",
    name: "Weekly plan",
    icon: "📅",
    description: "Top priorities and daily checklist for the week.",
    blocks: [
      {
        type: "heading",
        attrs: { level: 2 },
        content: [{ type: "text", text: "Week of {{today}}" }],
      },
      {
        type: "taskList",
        content: [
          {
            type: "taskItem",
            attrs: { checked: false },
            content: [{ type: "paragraph", content: [{ type: "text", text: "Priority #1" }] }],
          },
        ],
      },
    ],
  },
  {
    id: "starter-journal",
    name: "Journal",
    icon: "📓",
    description: "Daily reflection, gratitude, and highlights.",
    blocks: [
      {
        type: "heading",
        attrs: { level: 2 },
        content: [{ type: "text", text: "Daily Entry — {{today}}" }],
      },
      { type: "paragraph", content: [{ type: "text", text: "Written by {{me}} at {{now}}" }] },
      {
        type: "blockquote",
        content: [{ type: "paragraph", content: [{ type: "text", text: "Today's focus..." }] }],
      },
    ],
  },
  {
    id: "starter-reading-list",
    name: "Reading list",
    icon: "📚",
    description: "Track books, articles, and key takeaways.",
    blocks: [
      { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "Reading List" }] },
      {
        type: "taskList",
        content: [
          {
            type: "taskItem",
            attrs: { checked: false },
            content: [
              { type: "paragraph", content: [{ type: "text", text: "Add book or article" }] },
            ],
          },
        ],
      },
    ],
  },
  {
    id: "starter-crm",
    name: "CRM",
    icon: "🤝",
    description: "Customer pipeline notes and next touchpoints.",
    blocks: [
      {
        type: "heading",
        attrs: { level: 2 },
        content: [{ type: "text", text: "Account Summary" }],
      },
      { type: "paragraph", content: [{ type: "text", text: "Account owner: {{me}}" }] },
    ],
  },
  {
    id: "starter-roadmap",
    name: "Roadmap",
    icon: "🗺️",
    description: "Quarterly milestones and release tracks.",
    blocks: [
      {
        type: "heading",
        attrs: { level: 2 },
        content: [{ type: "text", text: "Product Roadmap" }],
      },
      {
        type: "bulletList",
        content: [
          {
            type: "listItem",
            content: [{ type: "paragraph", content: [{ type: "text", text: "Q1 Milestone" }] }],
          },
        ],
      },
    ],
  },
  {
    id: "starter-wiki-home",
    name: "Wiki home",
    icon: "📖",
    description: "Team handbook, onboarding docs, and key links.",
    blocks: [
      { type: "heading", attrs: { level: 1 }, content: [{ type: "text", text: "Team Wiki" }] },
      {
        type: "paragraph",
        content: [{ type: "text", text: "Maintained by {{me}} · Updated {{today}}" }],
      },
    ],
  },
];

export interface DynamicTokenContext {
  now?: Date;
  userName: string;
}

/**
 * Resolves `{{today}}`, `{{now}}`, and `{{me}}` tokens recursively across strings,
 * arrays, and JSON objects.
 */
export function resolveTemplateTokens<T>(value: T, ctx: DynamicTokenContext): T {
  const now = ctx.now ?? new Date();
  const todayStr = now.toISOString().slice(0, 10);
  const nowStr = now.toISOString();

  if (typeof value === "string") {
    return value
      .replaceAll("{{today}}", todayStr)
      .replaceAll("{{now}}", nowStr)
      .replaceAll("{{me}}", ctx.userName) as unknown as T;
  }

  if (Array.isArray(value)) {
    return value.map((item) => resolveTemplateTokens(item, ctx)) as unknown as T;
  }

  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k] = resolveTemplateTokens(v, ctx);
    }
    return out as T;
  }

  return value;
}

/**
 * Computes the next scheduled run timestamp for a repeating template.
 */
export function computeNextRunAt(interval: RepeatInterval, from: Date = new Date()): Date | null {
  if (interval === "none") return null;
  const next = new Date(from.getTime());
  if (interval === "daily") {
    next.setUTCDate(next.getUTCDate() + 1);
  } else if (interval === "weekly") {
    next.setUTCDate(next.getUTCDate() + 7);
  } else if (interval === "monthly") {
    next.setUTCMonth(next.getUTCMonth() + 1);
  }
  return next;
}

/**
 * Remaps old page IDs to new duplicated page IDs inside TipTap block JSON
 * (e.g. `pageMention` attrs and internal `/w/<ws>/<pageId>` links).
 */
export function remapIdsInBlockContent(node: unknown, idMap: ReadonlyMap<string, string>): unknown {
  if (typeof node === "string") {
    let result = node;
    for (const [oldId, newId] of idMap.entries()) {
      if (result.includes(oldId)) {
        result = result.replaceAll(oldId, newId);
      }
    }
    return result;
  }

  if (Array.isArray(node)) {
    return node.map((item) => remapIdsInBlockContent(item, idMap));
  }

  if (node && typeof node === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(node as Record<string, unknown>)) {
      if ((k === "pageId" || k === "id") && typeof v === "string" && idMap.has(v)) {
        out[k] = idMap.get(v);
      } else {
        out[k] = remapIdsInBlockContent(v, idMap);
      }
    }
    return out;
  }

  return node;
}

export const createTemplateSchema = z.object({
  kind: z.enum(TEMPLATE_KINDS).default("page"),
  databaseId: z.string().uuid().nullable().optional(),
  sourcePageId: z.string().uuid().nullable().optional(),
  name: z.string().trim().min(1).max(160),
  icon: z.string().max(16).nullable().optional(),
  description: z.string().max(500).nullable().optional(),
  isDefault: z.boolean().optional(),
  defaultProperties: z.record(z.string(), z.unknown()).optional(),
  repeatInterval: z.enum(REPEAT_INTERVALS).optional(),
});

export const updateTemplateSchema = z.object({
  name: z.string().trim().min(1).max(160).optional(),
  icon: z.string().max(16).nullable().optional(),
  description: z.string().max(500).nullable().optional(),
  isDefault: z.boolean().optional(),
  defaultProperties: z.record(z.string(), z.unknown()).optional(),
  repeatInterval: z.enum(REPEAT_INTERVALS).optional(),
});
