import type { TipTapMark, TipTapNode } from "@/lib/editor-schema";

/**
 * Parses inline Markdown formatting (**bold**, *italic*, ~~strike~~, `code`, [label](url))
 * into TipTap text nodes with marks.
 */
export function parseInlineMarkdown(text: string): TipTapNode[] {
  if (!text) return [];

  const nodes: TipTapNode[] = [];
  const pattern = /(\*\*[^*]+\*\*|\*[^*]+\*|~~[^~]+~~|`[^`]+`|\[[^\]]+\]\([^)]+\))/g;

  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push({ type: "text", text: text.slice(lastIndex, match.index) });
    }

    const token = match[0];
    if (token.startsWith("**") && token.endsWith("**")) {
      nodes.push({
        type: "text",
        text: token.slice(2, -2),
        marks: [{ type: "bold" }],
      });
    } else if (token.startsWith("*") && token.endsWith("*")) {
      nodes.push({
        type: "text",
        text: token.slice(1, -1),
        marks: [{ type: "italic" }],
      });
    } else if (token.startsWith("~~") && token.endsWith("~~")) {
      nodes.push({
        type: "text",
        text: token.slice(2, -2),
        marks: [{ type: "strike" }],
      });
    } else if (token.startsWith("`") && token.endsWith("`")) {
      nodes.push({
        type: "text",
        text: token.slice(1, -1),
        marks: [{ type: "code" }],
      });
    } else if (token.startsWith("[")) {
      const linkMatch = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(token);
      if (linkMatch) {
        const marks: TipTapMark[] = [{ type: "link", attrs: { href: linkMatch[2]! } }];
        nodes.push({ type: "text", text: linkMatch[1]!, marks });
      } else {
        nodes.push({ type: "text", text: token });
      }
    }

    lastIndex = pattern.lastIndex;
  }

  if (lastIndex < text.length) {
    nodes.push({ type: "text", text: text.slice(lastIndex) });
  }

  return nodes;
}

function paragraphNode(text: string): TipTapNode {
  const inline = parseInlineMarkdown(text);
  return inline.length > 0 ? { type: "paragraph", content: inline } : { type: "paragraph" };
}

/**
 * Returns true if plain clipboard text appears to contain block/inline Markdown syntax.
 */
export function isLikelyMarkdown(text: string): boolean {
  const lines = text.split(/\r?\n/);
  if (lines.length > 1) {
    return lines.some((line) =>
      /^(#{1,3}\s+|[-*]\s+|\d+\.\s+|\[[ xX]?\]\s+|>\s+|---|```)/.test(line.trim())
    );
  }
  return /^(#{1,3}\s+|[-*]\s+|\d+\.\s+|\[[ xX]?\]\s+|>\s+|---$)|(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\([^)]+\))/.test(
    text.trim()
  );
}

/**
 * Converts plain Markdown text into an array of TipTap block nodes.
 */
export function parseMarkdownToTipTapBlocks(markdown: string): TipTapNode[] {
  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  const blocks: TipTapNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i]!;
    const trimmed = line.trim();

    if (trimmed === "") {
      i++;
      continue;
    }

    // Fenced code block ```lang
    if (trimmed.startsWith("```")) {
      const language = trimmed.slice(3).trim() || "plaintext";
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !lines[i]!.trim().startsWith("```")) {
        codeLines.push(lines[i]!);
        i++;
      }
      if (i < lines.length && lines[i]!.trim().startsWith("```")) {
        i++;
      }
      blocks.push({
        type: "codeBlock",
        attrs: { language },
        content: codeLines.length > 0 ? [{ type: "text", text: codeLines.join("\n") }] : [],
      });
      continue;
    }

    // Horizontal rule ---
    if (/^---+$/.test(trimmed)) {
      blocks.push({ type: "horizontalRule" });
      i++;
      continue;
    }

    // Headings # / ## / ###
    const headingMatch = /^(#{1,3})\s+(.*)$/.exec(trimmed);
    if (headingMatch) {
      const level = headingMatch[1]!.length;
      const content = parseInlineMarkdown(headingMatch[2]!);
      blocks.push({
        type: "heading",
        attrs: { level },
        ...(content.length > 0 ? { content } : {}),
      });
      i++;
      continue;
    }

    // Blockquote >
    if (trimmed.startsWith("> ")) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i]!.trim().startsWith("> ")) {
        quoteLines.push(lines[i]!.trim().slice(2));
        i++;
      }
      blocks.push({
        type: "blockquote",
        content: quoteLines.map(paragraphNode),
      });
      continue;
    }

    // To-do list [] / [ ] / [x] (with or without leading -)
    const isTodoLine = (l: string) => /^(?:-\s*)?\[([ xX]?)\]\s+(.*)$/.test(l.trim());
    if (isTodoLine(line)) {
      const items: TipTapNode[] = [];
      while (i < lines.length && isTodoLine(lines[i]!)) {
        const m = /^(?:-\s*)?\[([ xX]?)\]\s+(.*)$/.exec(lines[i]!.trim())!;
        const checked = m[1]!.toLowerCase() === "x";
        items.push({
          type: "taskItem",
          attrs: { checked },
          content: [paragraphNode(m[2]!)],
        });
        i++;
      }
      blocks.push({ type: "taskList", content: items });
      continue;
    }

    // Bulleted list - / *
    if (/^[-*]\s+/.test(trimmed)) {
      const items: TipTapNode[] = [];
      while (i < lines.length && /^[-*]\s+/.test(lines[i]!.trim())) {
        const text = lines[i]!.trim().replace(/^[-*]\s+/, "");
        items.push({
          type: "listItem",
          content: [paragraphNode(text)],
        });
        i++;
      }
      blocks.push({ type: "bulletList", content: items });
      continue;
    }

    // Numbered list 1.
    if (/^\d+\.\s+/.test(trimmed)) {
      const items: TipTapNode[] = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i]!.trim())) {
        const text = lines[i]!.trim().replace(/^\d+\.\s+/, "");
        items.push({
          type: "listItem",
          content: [paragraphNode(text)],
        });
        i++;
      }
      blocks.push({ type: "orderedList", content: items });
      continue;
    }

    // Default paragraph
    blocks.push(paragraphNode(line));
    i++;
  }

  return blocks.length > 0 ? blocks : [{ type: "paragraph" }];
}
