import { parseInlineMarkdown, parseMarkdownToTipTapBlocks } from "@/lib/editor-markdown";
import type { TipTapDocument, TipTapMark, TipTapNode } from "@/lib/editor-schema";

export interface ConvertResult<T> {
  value: T;
  warnings: string[];
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function unescapeHtml(text: string): string {
  return text
    .replace(/&quot;/g, '"')
    .replace(/&gt;/g, ">")
    .replace(/&lt;/g, "<")
    .replace(/&amp;/g, "&");
}

function applyMarksToMarkdown(text: string, marks?: TipTapMark[]): string {
  if (!marks || marks.length === 0) return text;
  let out = text;
  for (const mark of marks) {
    if (mark.type === "code") out = `\`${out}\``;
    else if (mark.type === "bold") out = `**${out}**`;
    else if (mark.type === "italic") out = `*${out}*`;
    else if (mark.type === "strike") out = `~~${out}~~`;
    else if (mark.type === "underline") out = `<u>${out}</u>`;
    else if (mark.type === "link") {
      const href = typeof mark.attrs?.href === "string" ? mark.attrs.href : "";
      out = `[${out}](${href})`;
    }
  }
  return out;
}

function applyMarksToHtml(text: string, marks?: TipTapMark[]): string {
  let out = escapeHtml(text);
  if (!marks || marks.length === 0) return out;
  for (const mark of marks) {
    if (mark.type === "code") out = `<code>${out}</code>`;
    else if (mark.type === "bold") out = `<strong>${out}</strong>`;
    else if (mark.type === "italic") out = `<em>${out}</em>`;
    else if (mark.type === "strike") out = `<s>${out}</s>`;
    else if (mark.type === "underline") out = `<u>${out}</u>`;
    else if (mark.type === "link") {
      const href = typeof mark.attrs?.href === "string" ? mark.attrs.href : "#";
      out = `<a href="${escapeHtml(href)}">${out}</a>`;
    }
  }
  return out;
}

function inlineNodesToMarkdown(nodes?: TipTapNode[]): string {
  if (!nodes || nodes.length === 0) return "";
  return nodes
    .map((n) => {
      if (n.type === "text") {
        return applyMarksToMarkdown(n.text ?? "", n.marks);
      }
      if (n.type === "mention") {
        const label = typeof n.attrs?.label === "string" ? n.attrs.label : "mention";
        return `@${label}`;
      }
      if (n.type === "pageLink") {
        const title = typeof n.attrs?.title === "string" ? n.attrs.title : "Page";
        return `[[${title}]]`;
      }
      if (n.type === "hardBreak") return "  \n";
      return inlineNodesToMarkdown(n.content);
    })
    .join("");
}

function inlineNodesToHtml(nodes?: TipTapNode[]): string {
  if (!nodes || nodes.length === 0) return "";
  return nodes
    .map((n) => {
      if (n.type === "text") {
        return applyMarksToHtml(n.text ?? "", n.marks);
      }
      if (n.type === "mention") {
        const label = typeof n.attrs?.label === "string" ? n.attrs.label : "mention";
        return `<span data-mention="true">@${escapeHtml(label)}</span>`;
      }
      if (n.type === "pageLink") {
        const title = typeof n.attrs?.title === "string" ? n.attrs.title : "Page";
        const pageId = typeof n.attrs?.pageId === "string" ? n.attrs.pageId : "";
        return `<a data-page-link="true" data-page-id="${escapeHtml(pageId)}" href="#page-${escapeHtml(pageId)}">${escapeHtml(title)}</a>`;
      }
      if (n.type === "hardBreak") return "<br />";
      return inlineNodesToHtml(n.content);
    })
    .join("");
}

function blockToMarkdown(
  node: TipTapNode,
  warnings: string[],
  imagePathMap?: Map<string, string>,
  indent = ""
): string {
  switch (node.type) {
    case "paragraph":
      return `${indent}${inlineNodesToMarkdown(node.content)}`;

    case "heading": {
      const level = Number(node.attrs?.level ?? 1);
      const hashes = "#".repeat(Math.min(Math.max(level, 1), 3));
      return `${indent}${hashes} ${inlineNodesToMarkdown(node.content)}`;
    }

    case "bulletList": {
      const items = node.content ?? [];
      return items
        .map((item) => {
          const [first, ...rest] = item.content ?? [];
          const firstLine = first
            ? `${indent}- ${inlineNodesToMarkdown(first.content)}`
            : `${indent}- `;
          const nested = rest
            .map((child) => blockToMarkdown(child, warnings, imagePathMap, `${indent}  `))
            .filter(Boolean)
            .join("\n");
          return nested ? `${firstLine}\n${nested}` : firstLine;
        })
        .join("\n");
    }

    case "orderedList": {
      const items = node.content ?? [];
      return items
        .map((item, idx) => {
          const [first, ...rest] = item.content ?? [];
          const firstLine = first
            ? `${indent}${idx + 1}. ${inlineNodesToMarkdown(first.content)}`
            : `${indent}${idx + 1}. `;
          const nested = rest
            .map((child) => blockToMarkdown(child, warnings, imagePathMap, `${indent}   `))
            .filter(Boolean)
            .join("\n");
          return nested ? `${firstLine}\n${nested}` : firstLine;
        })
        .join("\n");
    }

    case "taskList": {
      const items = node.content ?? [];
      return items
        .map((item) => {
          const checked = Boolean(item.attrs?.checked);
          const [first, ...rest] = item.content ?? [];
          const firstLine = first
            ? `${indent}- [${checked ? "x" : " "}] ${inlineNodesToMarkdown(first.content)}`
            : `${indent}- [${checked ? "x" : " "}] `;
          const nested = rest
            .map((child) => blockToMarkdown(child, warnings, imagePathMap, `${indent}  `))
            .filter(Boolean)
            .join("\n");
          return nested ? `${firstLine}\n${nested}` : firstLine;
        })
        .join("\n");
    }

    case "blockquote": {
      const inner = (node.content ?? [])
        .map((c) => blockToMarkdown(c, warnings, imagePathMap, ""))
        .join("\n");
      return inner
        .split("\n")
        .map((l) => `${indent}> ${l}`)
        .join("\n");
    }

    case "callout": {
      const emoji = typeof node.attrs?.emoji === "string" ? node.attrs.emoji : "💡";
      const inner = (node.content ?? [])
        .map((c) => blockToMarkdown(c, warnings, imagePathMap, ""))
        .join(" ");
      return `${indent}> ${emoji} ${inner}`.trimEnd();
    }

    case "toggle": {
      const title = typeof node.attrs?.title === "string" ? node.attrs.title : "Toggle";
      const inner = (node.content ?? [])
        .map((c) => blockToMarkdown(c, warnings, imagePathMap, "  "))
        .filter(Boolean)
        .join("\n");
      return `${indent}<details>\n${indent}<summary>${title}</summary>\n\n${inner}\n\n${indent}</details>`;
    }

    case "horizontalRule":
      return `${indent}---`;

    case "codeBlock": {
      const language = typeof node.attrs?.language === "string" ? node.attrs.language : "";
      const code = (node.content ?? []).map((c) => c.text ?? "").join("");
      return `${indent}\`\`\`${language}\n${code}\n${indent}\`\`\``;
    }

    case "imageBlock": {
      const rawSrc = typeof node.attrs?.src === "string" ? node.attrs.src : "";
      const src = imagePathMap?.get(rawSrc) ?? rawSrc;
      const alt =
        typeof node.attrs?.caption === "string" && node.attrs.caption
          ? node.attrs.caption
          : typeof node.attrs?.alt === "string"
            ? node.attrs.alt
            : "image";
      return `${indent}![${alt}](${src})`;
    }

    case "bookmark": {
      const url = typeof node.attrs?.url === "string" ? node.attrs.url : "";
      const title =
        typeof node.attrs?.title === "string" && node.attrs.title ? node.attrs.title : url;
      return `${indent}[🔖 ${title}](${url})`;
    }

    case "table": {
      const rows = node.content ?? [];
      if (rows.length === 0) return "";
      const lines: string[] = [];
      rows.forEach((row, rowIdx) => {
        const cells = (row.content ?? []).map((cell) =>
          (cell.content ?? [])
            .map((p) => inlineNodesToMarkdown(p.content))
            .join(" ")
            .replace(/\|/g, "\\|")
        );
        lines.push(`${indent}| ${cells.join(" | ")} |`);
        if (rowIdx === 0) {
          lines.push(`${indent}| ${cells.map(() => "---").join(" | ")} |`);
        }
      });
      return lines.join("\n");
    }

    case "columns": {
      const cols = node.content ?? [];
      return cols
        .map((col) =>
          (col.content ?? [])
            .map((c) => blockToMarkdown(c, warnings, imagePathMap, indent))
            .filter(Boolean)
            .join("\n\n")
        )
        .filter(Boolean)
        .join("\n\n");
    }

    case "inlineDatabase": {
      const dbId = typeof node.attrs?.databaseId === "string" ? node.attrs.databaseId : "";
      warnings.push(`Inline database (${dbId || "unknown"}) exported as placeholder link.`);
      return `${indent}[Database: ${dbId || "Inline Database"}](database://${dbId})`;
    }

    default: {
      warnings.push(`Unsupported block type "${node.type}" converted as plain text.`);
      return `${indent}${inlineNodesToMarkdown(node.content)}`;
    }
  }
}

/**
 * Converts a TipTapDocument into Markdown with warnings for any lossy conversions.
 */
export function blocksToMarkdown(
  doc: TipTapDocument,
  options?: { imagePathMap?: Map<string, string> }
): { markdown: string; warnings: string[] } {
  const warnings: string[] = [];
  const blocks = Array.isArray(doc.content) ? doc.content : [];
  const parts = blocks
    .map((node) => blockToMarkdown(node, warnings, options?.imagePathMap))
    .filter((s) => s.length > 0);
  return {
    markdown: parts.join("\n\n"),
    warnings,
  };
}

/**
 * Converts Markdown into a TipTapDocument, handling tables, task lists, callouts, toggles, images, and code blocks.
 */
export function markdownToBlocks(
  markdown: string,
  options?: { imageUrlMap?: Map<string, string> }
): { doc: TipTapDocument; warnings: string[] } {
  const warnings: string[] = [];
  const normalized = markdown.replace(/\r\n/g, "\n");
  const lines = normalized.split("\n");
  const nodes: TipTapNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i]!;
    const trimmed = line.trim();

    if (!trimmed) {
      i++;
      continue;
    }

    // <details><summary>...</summary> ... </details> -> toggle
    if (trimmed === "<details>") {
      i++;
      let title = "Toggle";
      if (i < lines.length && lines[i]!.trim().startsWith("<summary>")) {
        const sumLine = lines[i]!.trim();
        const m = /^<summary>(.*)<\/summary>$/.exec(sumLine);
        if (m) title = m[1]!;
        i++;
      }
      const innerLines: string[] = [];
      while (i < lines.length && lines[i]!.trim() !== "</details>") {
        innerLines.push(lines[i]!);
        i++;
      }
      if (i < lines.length && lines[i]!.trim() === "</details>") i++;
      const inner = markdownToBlocks(innerLines.join("\n"), options);
      warnings.push(...inner.warnings);
      nodes.push({
        type: "toggle",
        attrs: { title, open: false },
        content: inner.doc.content,
      });
      continue;
    }

    // Standalone image ![alt](src)
    const imgMatch = /^!\[([^\]]*)\]\(([^)]+)\)$/.exec(trimmed);
    if (imgMatch) {
      const alt = imgMatch[1] ?? "";
      const rawSrc = imgMatch[2] ?? "";
      const src = options?.imageUrlMap?.get(rawSrc) ?? rawSrc;
      nodes.push({
        type: "imageBlock",
        attrs: { src, alt, caption: alt, widthPercent: 100 },
      });
      i++;
      continue;
    }

    // Bookmark [🔖 Title](url)
    const bookmarkMatch = /^\[🔖\s+([^\]]+)\]\(([^)]+)\)$/.exec(trimmed);
    if (bookmarkMatch) {
      nodes.push({
        type: "bookmark",
        attrs: { title: bookmarkMatch[1]!, url: bookmarkMatch[2]!, description: "" },
      });
      i++;
      continue;
    }

    // Markdown table | a | b |
    if (trimmed.startsWith("|") && trimmed.endsWith("|")) {
      const tableLines: string[] = [];
      while (
        i < lines.length &&
        lines[i]!.trim().startsWith("|") &&
        lines[i]!.trim().endsWith("|")
      ) {
        tableLines.push(lines[i]!.trim());
        i++;
      }
      if (tableLines.length >= 2) {
        const parseRowCells = (rowLine: string) =>
          rowLine
            .slice(1, -1)
            .split("|")
            .map((c) => c.trim().replace(/\\\|/g, "|"));

        const headerCells = parseRowCells(tableLines[0]!);
        const isSeparator = /^\|(\s*:?-+:?\s*\|)+$/.test(tableLines[1]!);
        const bodyRows = (isSeparator ? tableLines.slice(2) : tableLines.slice(1)).map(
          parseRowCells
        );

        const tableRows: TipTapNode[] = [
          {
            type: "tableRow",
            content: headerCells.map((cellText) => ({
              type: "tableHeader",
              content: [{ type: "paragraph", content: parseInlineMarkdown(cellText) }],
            })),
          },
          ...bodyRows.map((cells) => ({
            type: "tableRow",
            content: cells.map((cellText) => ({
              type: "tableCell",
              content: [{ type: "paragraph", content: parseInlineMarkdown(cellText) }],
            })),
          })),
        ];
        nodes.push({ type: "table", content: tableRows });
        continue;
      }
    }

    // Callout > 💡 text
    const calloutMatch = /^>\s+([\u{1F300}-\u{1FAFF}💡📌⚠️✅🔥])\s+(.*)$/u.exec(trimmed);
    if (calloutMatch) {
      nodes.push({
        type: "callout",
        attrs: { emoji: calloutMatch[1]! },
        content: [{ type: "paragraph", content: parseInlineMarkdown(calloutMatch[2]!) }],
      });
      i++;
      continue;
    }

    // Task list - [x] or - [ ]
    if (/^[-*]\s+\[[ xX]\]\s+/.test(trimmed)) {
      const items: TipTapNode[] = [];
      while (i < lines.length && /^[-*]\s+\[[ xX]\]\s+/.test(lines[i]!.trim())) {
        const m = /^[-*]\s+\[([ xX])\]\s+(.*)$/.exec(lines[i]!.trim())!;
        items.push({
          type: "taskItem",
          attrs: { checked: m[1]!.toLowerCase() === "x" },
          content: [{ type: "paragraph", content: parseInlineMarkdown(m[2]!) }],
        });
        i++;
      }
      nodes.push({ type: "taskList", content: items });
      continue;
    }

    // Fallback to existing block Markdown parser for a single block chunk
    const chunkLines: string[] = [line];
    if (trimmed.startsWith("```")) {
      i++;
      while (i < lines.length && !lines[i]!.trim().startsWith("```")) {
        chunkLines.push(lines[i]!);
        i++;
      }
      if (i < lines.length) {
        chunkLines.push(lines[i]!);
        i++;
      }
    } else {
      i++;
    }

    const parsed = parseMarkdownToTipTapBlocks(chunkLines.join("\n"));
    nodes.push(...parsed);
  }

  return {
    doc: {
      type: "doc",
      content: nodes.length > 0 ? nodes : [{ type: "paragraph" }],
    },
    warnings,
  };
}

function blockToHtml(node: TipTapNode, warnings: string[]): string {
  switch (node.type) {
    case "paragraph":
      return `<p>${inlineNodesToHtml(node.content)}</p>`;
    case "heading": {
      const level = Math.min(Math.max(Number(node.attrs?.level ?? 1), 1), 3);
      return `<h${level}>${inlineNodesToHtml(node.content)}</h${level}>`;
    }
    case "bulletList":
      return `<ul>${(node.content ?? [])
        .map((li) => `<li>${(li.content ?? []).map((c) => blockToHtml(c, warnings)).join("")}</li>`)
        .join("")}</ul>`;
    case "orderedList":
      return `<ol>${(node.content ?? [])
        .map((li) => `<li>${(li.content ?? []).map((c) => blockToHtml(c, warnings)).join("")}</li>`)
        .join("")}</ol>`;
    case "taskList":
      return `<ul data-type="taskList">${(node.content ?? [])
        .map((li) => {
          const checked = Boolean(li.attrs?.checked);
          return `<li data-type="taskItem" data-checked="${checked ? "true" : "false"}"><input type="checkbox"${checked ? " checked" : ""} />${(li.content ?? []).map((c) => blockToHtml(c, warnings)).join("")}</li>`;
        })
        .join("")}</ul>`;
    case "blockquote":
      return `<blockquote>${(node.content ?? []).map((c) => blockToHtml(c, warnings)).join("")}</blockquote>`;
    case "callout": {
      const emoji = typeof node.attrs?.emoji === "string" ? node.attrs.emoji : "💡";
      return `<div data-type="callout" data-emoji="${escapeHtml(emoji)}">${(node.content ?? []).map((c) => blockToHtml(c, warnings)).join("")}</div>`;
    }
    case "toggle": {
      const title = typeof node.attrs?.title === "string" ? node.attrs.title : "Toggle";
      return `<details><summary>${escapeHtml(title)}</summary>${(node.content ?? []).map((c) => blockToHtml(c, warnings)).join("")}</details>`;
    }
    case "horizontalRule":
      return "<hr />";
    case "codeBlock": {
      const lang = typeof node.attrs?.language === "string" ? node.attrs.language : "plaintext";
      const code = (node.content ?? []).map((c) => c.text ?? "").join("");
      return `<pre><code class="language-${escapeHtml(lang)}">${escapeHtml(code)}</code></pre>`;
    }
    case "imageBlock": {
      const src = typeof node.attrs?.src === "string" ? node.attrs.src : "";
      const alt = typeof node.attrs?.alt === "string" ? node.attrs.alt : "";
      const caption = typeof node.attrs?.caption === "string" ? node.attrs.caption : "";
      return `<figure data-type="imageBlock"><img src="${escapeHtml(src)}" alt="${escapeHtml(alt)}" />${caption ? `<figcaption>${escapeHtml(caption)}</figcaption>` : ""}</figure>`;
    }
    case "bookmark": {
      const url = typeof node.attrs?.url === "string" ? node.attrs.url : "";
      const title = typeof node.attrs?.title === "string" ? node.attrs.title : url;
      return `<div data-type="bookmark"><a href="${escapeHtml(url)}">${escapeHtml(title)}</a></div>`;
    }
    case "table":
      return `<table><tbody>${(node.content ?? [])
        .map(
          (row) =>
            `<tr>${(row.content ?? [])
              .map((cell) => {
                const tag = cell.type === "tableHeader" ? "th" : "td";
                return `<${tag}>${(cell.content ?? []).map((c) => blockToHtml(c, warnings)).join("")}</${tag}>`;
              })
              .join("")}</tr>`
        )
        .join("")}</tbody></table>`;
    case "columns":
      return `<div data-type="columns">${(node.content ?? [])
        .map(
          (col) =>
            `<div data-type="column">${(col.content ?? []).map((c) => blockToHtml(c, warnings)).join("")}</div>`
        )
        .join("")}</div>`;
    default:
      warnings.push(`Unsupported block type "${node.type}" exported as div.`);
      return `<div>${inlineNodesToHtml(node.content)}</div>`;
  }
}

/**
 * Converts a TipTapDocument into HTML.
 */
export function blocksToHtml(
  doc: TipTapDocument,
  options?: { title?: string; standalone?: boolean }
): { html: string; warnings: string[] } {
  const warnings: string[] = [];
  const body = (doc.content ?? []).map((node) => blockToHtml(node, warnings)).join("\n");
  if (!options?.standalone) {
    return { html: body, warnings };
  }
  const title = escapeHtml(options.title ?? "Untitled");
  const full = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>${title}</title>
  <style>body{font-family:system-ui,-apple-system,sans-serif;max-width:780px;margin:2rem auto;padding:0 1rem;line-height:1.6;}pre{background:#f4f4f5;padding:1rem;border-radius:6px;overflow:auto;}blockquote{border-left:3px solid #d4d4d8;margin:1rem 0;padding-left:1rem;color:#52525b;}table{border-collapse:collapse;width:100%;}th,td{border:1px solid #e4e4e7;padding:0.5rem;text-align:left;}</style>
</head>
<body>
  <h1>${title}</h1>
  ${body}
</body>
</html>`;
  return { html: full, warnings };
}

function parseHtmlInline(fragment: string): TipTapNode[] {
  // Strip outer <p> if present
  const cleaned = fragment.replace(/^<p>/i, "").replace(/<\/p>$/i, "");
  const tokens = cleaned.split(/(<[^>]+>)/g).filter(Boolean);
  const nodes: TipTapNode[] = [];
  const markStack: TipTapMark[] = [];

  for (const tok of tokens) {
    if (tok.startsWith("<")) {
      const lower = tok.toLowerCase();
      if (lower === "<strong>" || lower === "<b>") markStack.push({ type: "bold" });
      else if (lower === "</strong>" || lower === "</b>") {
        const idx = markStack.findLastIndex((m) => m.type === "bold");
        if (idx >= 0) markStack.splice(idx, 1);
      } else if (lower === "<em>" || lower === "<i>") markStack.push({ type: "italic" });
      else if (lower === "</em>" || lower === "</i>") {
        const idx = markStack.findLastIndex((m) => m.type === "italic");
        if (idx >= 0) markStack.splice(idx, 1);
      } else if (lower === "<s>" || lower === "<del>") markStack.push({ type: "strike" });
      else if (lower === "</s>" || lower === "</del>") {
        const idx = markStack.findLastIndex((m) => m.type === "strike");
        if (idx >= 0) markStack.splice(idx, 1);
      } else if (lower === "<u>") markStack.push({ type: "underline" });
      else if (lower === "</u>") {
        const idx = markStack.findLastIndex((m) => m.type === "underline");
        if (idx >= 0) markStack.splice(idx, 1);
      } else if (lower === "<code>") markStack.push({ type: "code" });
      else if (lower === "</code>") {
        const idx = markStack.findLastIndex((m) => m.type === "code");
        if (idx >= 0) markStack.splice(idx, 1);
      } else if (lower.startsWith("<a ")) {
        const hrefMatch = /href="([^"]*)"/i.exec(tok);
        markStack.push({ type: "link", attrs: { href: unescapeHtml(hrefMatch?.[1] ?? "") } });
      } else if (lower === "</a>") {
        const idx = markStack.findLastIndex((m) => m.type === "link");
        if (idx >= 0) markStack.splice(idx, 1);
      }
      continue;
    }

    const text = unescapeHtml(tok);
    if (text.length > 0) {
      nodes.push(
        markStack.length > 0
          ? { type: "text", text, marks: markStack.map((m) => ({ ...m })) }
          : { type: "text", text }
      );
    }
  }

  return nodes;
}

/**
 * Converts HTML (either fragment or full document) into a TipTapDocument.
 */
export function htmlToBlocks(html: string): { doc: TipTapDocument; warnings: string[] } {
  const warnings: string[] = [];
  const bodyMatch = /<body[^>]*>([\s\S]*?)<\/body>/i.exec(html);
  const content = (bodyMatch ? bodyMatch[1]! : html).trim();
  const nodes: TipTapNode[] = [];

  const blockRegex =
    /(<h([1-3])[^>]*>[\s\S]*?<\/h\2>|<pre[^>]*><code([^>]*)>([\s\S]*?)<\/code><\/pre>|<ul data-type="taskList"[^>]*>([\s\S]*?)<\/ul>|<ul[^>]*>([\s\S]*?)<\/ul>|<ol[^>]*>([\s\S]*?)<\/ol>|<blockquote[^>]*>([\s\S]*?)<\/blockquote>|<div data-type="callout"([^>]*)>([\s\S]*?)<\/div>|<details[^>]*><summary>([\s\S]*?)<\/summary>([\s\S]*?)<\/details>|<figure data-type="imageBlock"[^>]*>([\s\S]*?)<\/figure>|<div data-type="bookmark"[^>]*><a href="([^"]*)"[^>]*>([\s\S]*?)<\/a><\/div>|<table[^>]*>([\s\S]*?)<\/table>|<hr\s*\/?>|<p[^>]*>([\s\S]*?)<\/p>)/gi;

  let match: RegExpExecArray | null;
  while ((match = blockRegex.exec(content)) !== null) {
    const full = match[1]!;
    if (match[2]) {
      const level = Number(match[2]);
      const inner = full.replace(/^<h[1-3][^>]*>/i, "").replace(/<\/h[1-3]>$/i, "");
      nodes.push({ type: "heading", attrs: { level }, content: parseHtmlInline(inner) });
    } else if (match[4] !== undefined) {
      const langMatch = /class="language-([^"]+)"/i.exec(match[3] ?? "");
      nodes.push({
        type: "codeBlock",
        attrs: { language: langMatch?.[1] ?? "plaintext" },
        content: [{ type: "text", text: unescapeHtml(match[4]) }],
      });
    } else if (match[5] !== undefined) {
      const liMatches = [
        ...match[5].matchAll(/<li[^>]*data-checked="(true|false)"[^>]*>([\s\S]*?)<\/li>/gi),
      ];
      nodes.push({
        type: "taskList",
        content: liMatches.map((li) => ({
          type: "taskItem",
          attrs: { checked: li[1] === "true" },
          content: [
            { type: "paragraph", content: parseHtmlInline(li[2]!.replace(/<input[^>]*>/gi, "")) },
          ],
        })),
      });
    } else if (match[6] !== undefined) {
      const liMatches = [...match[6].matchAll(/<li[^>]*>([\s\S]*?)<\/li>/gi)];
      nodes.push({
        type: "bulletList",
        content: liMatches.map((li) => ({
          type: "listItem",
          content: [{ type: "paragraph", content: parseHtmlInline(li[1]!) }],
        })),
      });
    } else if (match[7] !== undefined) {
      const liMatches = [...match[7].matchAll(/<li[^>]*>([\s\S]*?)<\/li>/gi)];
      nodes.push({
        type: "orderedList",
        content: liMatches.map((li) => ({
          type: "listItem",
          content: [{ type: "paragraph", content: parseHtmlInline(li[1]!) }],
        })),
      });
    } else if (match[8] !== undefined) {
      nodes.push({
        type: "blockquote",
        content: [{ type: "paragraph", content: parseHtmlInline(match[8]) }],
      });
    } else if (match[10] !== undefined) {
      const emojiMatch = /data-emoji="([^"]*)"/i.exec(match[9] ?? "");
      nodes.push({
        type: "callout",
        attrs: { emoji: unescapeHtml(emojiMatch?.[1] ?? "💡") },
        content: [{ type: "paragraph", content: parseHtmlInline(match[10]) }],
      });
    } else if (match[11] !== undefined) {
      const inner = htmlToBlocks(match[12] ?? "");
      warnings.push(...inner.warnings);
      nodes.push({
        type: "toggle",
        attrs: { title: unescapeHtml(match[11]), open: false },
        content: inner.doc.content,
      });
    } else if (match[13] !== undefined) {
      const srcMatch = /src="([^"]*)"/i.exec(match[13]);
      const altMatch = /alt="([^"]*)"/i.exec(match[13]);
      const capMatch = /<figcaption>([\s\S]*?)<\/figcaption>/i.exec(match[13]);
      nodes.push({
        type: "imageBlock",
        attrs: {
          src: unescapeHtml(srcMatch?.[1] ?? ""),
          alt: unescapeHtml(altMatch?.[1] ?? ""),
          caption: unescapeHtml(capMatch?.[1] ?? ""),
          widthPercent: 100,
        },
      });
    } else if (match[14] !== undefined) {
      nodes.push({
        type: "bookmark",
        attrs: {
          url: unescapeHtml(match[14]),
          title: unescapeHtml(match[15] ?? ""),
          description: "",
        },
      });
    } else if (match[16] !== undefined) {
      const trMatches = [...match[16].matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)];
      nodes.push({
        type: "table",
        content: trMatches.map((tr) => {
          const cellMatches = [...tr[1]!.matchAll(/<(th|td)[^>]*>([\s\S]*?)<\/\1>/gi)];
          return {
            type: "tableRow",
            content: cellMatches.map((cell) => ({
              type: cell[1]!.toLowerCase() === "th" ? "tableHeader" : "tableCell",
              content: [{ type: "paragraph", content: parseHtmlInline(cell[2]!) }],
            })),
          };
        }),
      });
    } else if (/^<hr/i.test(full)) {
      nodes.push({ type: "horizontalRule" });
    } else if (match[17] !== undefined) {
      nodes.push({ type: "paragraph", content: parseHtmlInline(match[17]) });
    }
  }

  return {
    doc: {
      type: "doc",
      content: nodes.length > 0 ? nodes : [{ type: "paragraph" }],
    },
    warnings,
  };
}

/**
 * Generates a minimal valid PDF 1.4 Buffer containing the page title and text blocks.
 */
export function buildSimplePdfBuffer(title: string, doc: TipTapDocument): Buffer {
  const { markdown } = blocksToMarkdown(doc);
  const rawLines = [title || "Untitled", "", ...markdown.split("\n")];
  const escapedLines = rawLines.slice(0, 55).map((l) =>
    l
      .replace(/[^\x20-\x7E]/g, " ")
      .replace(/\\/g, "\\\\")
      .replace(/\(/g, "\\(")
      .replace(/\)/g, "\\)")
  );

  const streamOps = [
    "BT",
    "/F1 12 Tf",
    "50 760 Td",
    "14 TL",
    ...escapedLines.map((line, idx) => (idx === 0 ? `(${line}) Tj` : `T* (${line}) Tj`)),
    "ET",
  ].join("\n");

  const objects: string[] = [
    "1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj",
    "2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj",
    "3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj",
    `4 0 obj << /Length ${Buffer.byteLength(streamOps, "utf8")} >> stream\n${streamOps}\nendstream endobj`,
    "5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj",
  ];

  let pdf = "%PDF-1.4\n";
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf, "utf8"));
    pdf += `${obj}\n`;
  }
  const xrefStart = Buffer.byteLength(pdf, "utf8");
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += "0000000000 65535 f \n";
  for (let idx = 1; idx <= objects.length; idx++) {
    pdf += `${String(offsets[idx]).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer << /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`;

  return Buffer.from(pdf, "utf8");
}
