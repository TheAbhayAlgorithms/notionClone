import type { Editor } from "@tiptap/core";

export type SlashCommandGroup = "Basic blocks" | "Media" | "Advanced" | "Embeds";

export const SLASH_COMMAND_GROUPS: readonly SlashCommandGroup[] = [
  "Basic blocks",
  "Media",
  "Advanced",
  "Embeds",
];

export interface SlashCommandItem {
  id: string;
  title: string;
  description: string;
  aliases: readonly string[];
  icon: string;
  group: SlashCommandGroup;
  run: (editor: Editor) => void;
}

export const SLASH_COMMAND_REGISTRY: readonly SlashCommandItem[] = [
  {
    id: "text",
    title: "Text",
    description: "Plain paragraph block",
    aliases: ["p", "paragraph", "plain"],
    icon: "¶",
    group: "Basic blocks",
    run: (editor) => {
      editor.chain().focus().setParagraph().run();
    },
  },
  {
    id: "heading1",
    title: "Heading 1",
    description: "Big section heading",
    aliases: ["h1", "title", "heading"],
    icon: "H1",
    group: "Basic blocks",
    run: (editor) => {
      editor.chain().focus().setHeading({ level: 1 }).run();
    },
  },
  {
    id: "heading2",
    title: "Heading 2",
    description: "Medium section heading",
    aliases: ["h2", "subtitle"],
    icon: "H2",
    group: "Basic blocks",
    run: (editor) => {
      editor.chain().focus().setHeading({ level: 2 }).run();
    },
  },
  {
    id: "heading3",
    title: "Heading 3",
    description: "Small section heading",
    aliases: ["h3", "subheading"],
    icon: "H3",
    group: "Basic blocks",
    run: (editor) => {
      editor.chain().focus().setHeading({ level: 3 }).run();
    },
  },
  {
    id: "bulletList",
    title: "Bulleted list",
    description: "Simple bulleted list",
    aliases: ["ul", "bullet", "list"],
    icon: "•",
    group: "Basic blocks",
    run: (editor) => {
      editor.chain().focus().toggleBulletList().run();
    },
  },
  {
    id: "orderedList",
    title: "Numbered list",
    description: "Ordered list with numbers",
    aliases: ["ol", "numbered", "1."],
    icon: "1.",
    group: "Basic blocks",
    run: (editor) => {
      editor.chain().focus().toggleOrderedList().run();
    },
  },
  {
    id: "todo",
    title: "To-do list",
    description: "Track tasks with checkboxes",
    aliases: ["task", "checkbox", "check", "[]"],
    icon: "☑",
    group: "Basic blocks",
    run: (editor) => {
      editor.chain().focus().toggleTaskList().run();
    },
  },
  {
    id: "toggle",
    title: "Toggle list",
    description: "Collapsible toggle section",
    aliases: ["collapse", "accordion", "details"],
    icon: "▸",
    group: "Basic blocks",
    run: (editor) => {
      editor
        .chain()
        .focus()
        .insertContent({
          type: "toggle",
          attrs: { summary: "Toggle", open: true },
          content: [{ type: "paragraph" }],
        })
        .run();
    },
  },
  {
    id: "quote",
    title: "Quote",
    description: "Capture a quotation",
    aliases: ["blockquote", "cite"],
    icon: "❝",
    group: "Basic blocks",
    run: (editor) => {
      editor.chain().focus().setBlockquote().run();
    },
  },
  {
    id: "divider",
    title: "Divider",
    description: "Visual horizontal separator",
    aliases: ["hr", "line", "separator", "---"],
    icon: "―",
    group: "Basic blocks",
    run: (editor) => {
      editor.chain().focus().setHorizontalRule().run();
    },
  },
  {
    id: "image",
    title: "Image",
    description: "Upload or embed an image",
    aliases: ["img", "photo", "picture", "upload"],
    icon: "🖼",
    group: "Media",
    run: (editor) => {
      editor
        .chain()
        .focus()
        .insertContent({
          type: "imageBlock",
          attrs: { src: "", alt: "", caption: "", widthPercent: 100 },
        })
        .run();
    },
  },
  {
    id: "code",
    title: "Code",
    description: "Code snippet with syntax highlighting",
    aliases: ["codeblock", "snippet", "pre", "```"],
    icon: "</>",
    group: "Media",
    run: (editor) => {
      editor.chain().focus().setCodeBlock().run();
    },
  },
  {
    id: "callout",
    title: "Callout",
    description: "Make writing stand out",
    aliases: ["banner", "note", "alert", "info"],
    icon: "💡",
    group: "Advanced",
    run: (editor) => {
      editor
        .chain()
        .focus()
        .insertContent({
          type: "callout",
          attrs: { emoji: "💡" },
          content: [{ type: "paragraph" }],
        })
        .run();
    },
  },
  {
    id: "inlineDatabase",
    title: "Table (Inline database)",
    description: "Create an inline database inside this page",
    aliases: ["table", "database", "db", "inline"],
    icon: "🗃️",
    group: "Advanced",
    run: (editor) => {
      editor
        .chain()
        .focus()
        .insertContent({
          type: "databaseEmbed",
          attrs: { databaseId: "" },
        })
        .run();
    },
  },
  {
    id: "table",
    title: "Simple table",
    description: "Simple 3x3 prose table",
    aliases: ["grid", "rows", "columns", "simpletable"],
    icon: "⊞",
    group: "Advanced",
    run: (editor) => {
      editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run();
    },
  },
  {
    id: "columns2",
    title: "2 Columns",
    description: "Split content into 2 columns",
    aliases: ["col2", "layout", "two"],
    icon: "▥",
    group: "Advanced",
    run: (editor) => {
      editor
        .chain()
        .focus()
        .insertContent({
          type: "columns",
          attrs: { count: 2 },
          content: [
            { type: "column", content: [{ type: "paragraph" }] },
            { type: "column", content: [{ type: "paragraph" }] },
          ],
        })
        .run();
    },
  },
  {
    id: "columns3",
    title: "3 Columns",
    description: "Split content into 3 columns",
    aliases: ["col3", "layout", "three"],
    icon: "▦",
    group: "Advanced",
    run: (editor) => {
      editor
        .chain()
        .focus()
        .insertContent({
          type: "columns",
          attrs: { count: 3 },
          content: [
            { type: "column", content: [{ type: "paragraph" }] },
            { type: "column", content: [{ type: "paragraph" }] },
            { type: "column", content: [{ type: "paragraph" }] },
          ],
        })
        .run();
    },
  },
  {
    id: "bookmark",
    title: "Bookmark",
    description: "Save a link as a visual preview card",
    aliases: ["link", "embed", "url", "preview"],
    icon: "🔖",
    group: "Embeds",
    run: (editor) => {
      editor
        .chain()
        .focus()
        .insertContent({
          type: "bookmark",
          attrs: { url: "", title: "", description: "" },
        })
        .run();
    },
  },
  {
    id: "askAi",
    title: "Ask AI",
    description: "Generate or edit content with AI",
    aliases: ["ai", "ask", "generate", "assistant"],
    icon: "✨",
    group: "Advanced",
    run: () => {
      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("notion-ask-ai"));
      }
    },
  },
];

/**
 * Computes a fuzzy match score (higher is better, 0 means no match).
 */
export function fuzzyMatchScore(query: string, target: string): number {
  const q = query.trim().toLowerCase();
  if (!q) return 1;
  const t = target.toLowerCase();

  if (t === q) return 100;
  if (t.startsWith(q)) return 80;
  const idx = t.indexOf(q);
  if (idx !== -1) return 60 - Math.min(idx, 20);

  // Subsequence fuzzy match
  let qi = 0;
  let consecutive = 0;
  let bonus = 0;
  for (let ti = 0; ti < t.length && qi < q.length; ti++) {
    if (t[ti] === q[qi]) {
      qi++;
      consecutive++;
      bonus += consecutive * 2;
    } else {
      consecutive = 0;
    }
  }

  return qi === q.length ? 10 + bonus : 0;
}

export function filterSlashCommands(
  query: string,
  registry: readonly SlashCommandItem[] = SLASH_COMMAND_REGISTRY
): SlashCommandItem[] {
  const q = query.trim();
  if (!q) {
    return [...registry];
  }

  const scored: Array<{ item: SlashCommandItem; score: number }> = [];
  for (const item of registry) {
    const titleScore = fuzzyMatchScore(q, item.title);
    const aliasScore = item.aliases.reduce(
      (best, alias) => Math.max(best, fuzzyMatchScore(q, alias)),
      0
    );
    const bestScore = Math.max(titleScore, aliasScore);
    if (bestScore > 0) {
      scored.push({ item, score: bestScore });
    }
  }

  scored.sort((a, b) => b.score - a.score);
  return scored.map((entry) => entry.item);
}
