import { parseMarkdownToTipTapBlocks } from "@/lib/editor-markdown";
import type { TipTapDocument, TipTapMark, TipTapNode } from "@/lib/editor-schema";

export interface ConversionIssue {
  item: string;
  reason: string;
}

export interface ConversionResult<T> {
  output: T;
  issues: ConversionIssue[];
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function unescapeHtml(str: string): string {
  return str
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&gt;/g, ">")
    .replace(/&lt;/g, "<")
    .replace(/&amp;/g, "&");
}

function serializeInlineToMarkdown(nodes: TipTapNode[] | undefined): string {
  if (!nodes || nodes.length === 0) return "";
  return nodes
    .map((node) => {
      if (node.type === "hardBreak") return "  \n";
      if (node.type === "mention") {
        const label = String(node.attrs?.label ?? node.attrs?.id ?? "user");
        return `@${label}`;
      }
      if (node.type === "pageLink") {
        const title = String(node.attrs?.title ?? "Untitled");
        const pageId = String(node.attrs?.pageId ?? "");
        return `[[${title}|${pageId}]]`;
      }
      let text = node.text ?? "";
      const marks = node.marks ?? [];
      for (const mark of marks) {
        if (mark.type === "code") text = `\`${text}\``;
        else if (mark.type === "bold") text = `**${text}**`;
        else if (mark.type === "italic") text = `*${text}*`;
        else if (mark.type === "strike") text = `~~${text}~~`;
        else if (mark.type === "underline") text = `<u>${text}</u>`;
        else if (mark.type === "link") {
          const href = String(mark.attrs?.href ?? "");
          text = `[${text}](${href})`;
        }
      }
      return text;
    })
    .join("");
}

function serializeInlineToHtml(nodes: TipTapNode[] | undefined): string {
  if (!nodes || nodes.length === 0) return "";
  return nodes
    .map((node) => {
      if (node.type === "hardBreak") return "<br />";
      if (node.type === "mention") {
        const id = escapeHtml(String(node.attrs?.id ?? ""));
        const label = escapeHtml(String(node.attrs?.label ?? "user"));
        const kind = escapeHtml(String(node.attrs?.kind ?? "person"));
        return `<span data-type="mention" data-id="${id}" data-kind="${kind}">@${label}</span>`;
      }
      if (node.type === "pageLink") {
        const pageId = escapeHtml(String(node.attrs?.pageId ?? ""));
        const title = escapeHtml(String(node.attrs?.title ?? "Untitled"));
        return `<a data-type="page-link" data-page-id="${pageId}" href="#page-${pageId}">${title}</a>`;
      }
      let html = escapeHtml(node.text ?? "");
      for (const mark of node.marks ?? []) {
        if (mark.type === "code") html = `<code>${html}</code>`;
        else if (mark.type === "bold") html = `<strong>${html}</strong>`;
        else if (mark.type === "italic") html = `<em>${html}</em>`;
        else if (mark.type === "strike") html = `<s>${html}</s>`;
        else if (mark.type === "underline") html = `<u>${html}</u>`;
        else if (mark.type === "link") {
          const href = escapeHtml(String(mark.attrs?.href ?? ""));
          html = `<a href="${href}">${html}</a>`;
        } else if (mark.type === "highlight") {
          const color = escapeHtml(String(mark.attrs?.color ?? "#fef08a"));
          html = `<mark style="background-color:${color}">${html}</mark>`;
        } else if (mark.type === "textStyle" && mark.attrs?.color) {
          const color = escapeHtml(String(mark.attrs.color));
          html = `<span style="color:${color}">${html}</span>`;
        }
      }
      return html;
    })
    .join("");
}

function serializeNodeToMarkdown(
  node: TipTapNode,
  issues: ConversionIssue[],
  imageRewrite?: (src: string) => string
): string {
  switch (node.type) {
    case "paragraph":
      return serializeInlineToMarkdown(node.content);
    case "heading": {
      const level = Math.min(3, Math.max(1, Number(node.attrs?.level ?? 1)));
      return `${"#".repeat(level)} ${serializeInlineToMarkdown(node.content)}`;
    }
    case "bulletList":
      return (node.content ?? [])
        .map((item) => {
          const inner = (item.content ?? [])
            .map((c) => serializeNodeToMarkdown(c, issues, imageRewrite))
            .join("\n  ");
          return `- ${inner}`;
        })
        .join("\n");
    case "orderedList":
      return (node.content ?? [])
        .map((item, idx) => {
          const inner = (item.content ?? [])
            .map((c) => serializeNodeToMarkdown(c, issues, imageRewrite))
            .join("\n   ");
          return `${idx + 1}. ${inner}`;
        })
        .join("\n");
    case "taskList":
      return (node.content ?? [])
        .map((item) => {
          const checked = item.attrs?.checked ? "x" : " ";
          const inner = (item.content ?? [])
            .map((c) => serializeNodeToMarkdown(c, issues, imageRewrite))
            .join(" ");
          return `- [${checked}] ${inner}`;
        })
        .join("\n");
    case "blockquote": {
      const inner = (node.content ?? [])
        .map((c) => serializeNodeToMarkdown(c, issues, imageRewrite))
        .join("\n");
      return inner
        .split("\n")
        .map((l) => `> ${l}`)
        .join("\n");
    }
    case "callout": {
      const emoji = String(node.attrs?.emoji ?? "💡");
      const inner = (node.content ?? [])
        .map((c) => serializeNodeToMarkdown(c, issues, imageRewrite))
        .join("\n");
      const bodyLines = inner
        .split("\n")
        .map((l) => `> ${l}`)
        .join("\n");
      return `> [!callout] ${emoji}\n${bodyLines}`;
    }
    case "toggle": {
      const summary = String(node.attrs?.summary ?? "Toggle");
      const inner = (node.content ?? [])
        .map((c) => serializeNodeToMarkdown(c, issues, imageRewrite))
        .join("\n\n");
      return `<details>\n<summary>${summary}</summary>\n\n${inner}\n\n</details>`;
    }
    case "horizontalRule":
      return "---";
    case "codeBlock": {
      const lang = String(node.attrs?.language ?? "plaintext");
      const code = (node.content ?? []).map((c) => c.text ?? "").join("");
      return `\`\`\`${lang}\n${code}\n\`\`\``;
    }
    case "imageBlock": {
      const rawSrc = String(node.attrs?.src ?? "");
      const src = imageRewrite ? imageRewrite(rawSrc) : rawSrc;
      const alt = String(node.attrs?.alt ?? "image");
      const caption = String(node.attrs?.caption ?? "");
      return caption ? `![${alt}](${src} "${caption}")` : `![${alt}](${src})`;
    }
    case "bookmark": {
      const url = String(node.attrs?.url ?? "");
      const title = String(node.attrs?.title ?? url);
      return `[🔖 ${title}](${url})`;
    }
    case "table": {
      const rows = node.content ?? [];
      if (rows.length === 0) return "";
      const serializedRows = rows.map((row) =>
        (row.content ?? []).map((cell) =>
          (cell.content ?? [])
            .map((c) => serializeNodeToMarkdown(c, issues, imageRewrite))
            .join(" ")
            .replace(/\|/g, "\\|")
        )
      );
      const header = serializedRows[0] ?? [];
      const separator = header.map(() => "---");
      const lines = [
        `| ${header.join(" | ")} |`,
        `| ${separator.join(" | ")} |`,
        ...serializedRows.slice(1).map((r) => `| ${r.join(" | ")} |`),
      ];
      return lines.join("\n");
    }
    case "columns": {
      const cols = (node.content ?? []).map((col) => {
        const inner = (col.content ?? [])
          .map((c) => serializeNodeToMarkdown(c, issues, imageRewrite))
          .join("\n\n");
        return `<!-- column -->\n${inner}\n<!-- /column -->`;
      });
      return `<!-- columns -->\n${cols.join("\n")}\n<!-- /columns -->`;
    }
    case "inlineDatabase": {
      const dbId = String(node.attrs?.databaseId ?? "");
      return `<!-- database: ${dbId} -->`;
    }
    default: {
      issues.push({
        item: node.type,
        reason: `Unsupported block type "${node.type}" serialized as plain text`,
      });
      return serializeInlineToMarkdown(node.content);
    }
  }
}

/**
 * Converts a TipTapDocument to Markdown, returning conversion issues if any node was degraded.
 */
export function blocksToMarkdown(
  doc: TipTapDocument,
  options?: { imageRewrite?: (src: string) => string }
): ConversionResult<string> {
  const issues: ConversionIssue[] = [];
  const parts = (doc.content ?? [])
    .map((node) => serializeNodeToMarkdown(node, issues, options?.imageRewrite))
    .filter((s) => s.length > 0);
  return { output: parts.join("\n\n"), issues };
}

/**
 * Converts Markdown into a TipTapDocument, supporting callouts, toggles, tables, columns,
 * bookmarks, images, code blocks, task lists, lists, headings, quotes, and dividers.
 */
export function markdownToBlocks(markdown: string): ConversionResult<TipTapDocument> {
  const issues: ConversionIssue[] = [];
  const normalized = markdown.replace(/\r\n/g, "\n");
  const lines = normalized.split("\n");
  const blocks: TipTapNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i]!;
    const trimmed = line.trim();
    if (!trimmed) {
      i++;
      continue;
    }

    // Columns block
    if (trimmed === "<!-- columns -->") {
      i++;
      const cols: TipTapNode[] = [];
      let currentColLines: string[] = [];
      let inCol = false;
      while (i < lines.length && lines[i]!.trim() !== "<!-- /columns -->") {
        const cur = lines[i]!.trim();
        if (cur === "<!-- column -->") {
          inCol = true;
          currentColLines = [];
        } else if (cur === "<!-- /column -->") {
          inCol = false;
          const inner = markdownToBlocks(currentColLines.join("\n"));
          issues.push(...inner.issues);
          cols.push({ type: "column", content: inner.output.content });
        } else if (inCol) {
          currentColLines.push(lines[i]!);
        }
        i++;
      }
      if (i < lines.length && lines[i]!.trim() === "<!-- /columns -->") i++;
      blocks.push({ type: "columns", content: cols });
      continue;
    }

    // Inline database comment
    const dbMatch = /^<!--\s*database:\s*([a-zA-Z0-9-]+)\s*-->$/.exec(trimmed);
    if (dbMatch) {
      blocks.push({ type: "inlineDatabase", attrs: { databaseId: dbMatch[1]! } });
      i++;
      continue;
    }

    // Toggle <details>
    if (trimmed === "<details>") {
      i++;
      let summary = "Toggle";
      const bodyLines: string[] = [];
      while (i < lines.length && lines[i]!.trim() !== "</details>") {
        const cur = lines[i]!.trim();
        const sumMatch = /^<summary>([\s\S]*)<\/summary>$/.exec(cur);
        if (sumMatch) {
          summary = sumMatch[1]!.trim();
        } else {
          bodyLines.push(lines[i]!);
        }
        i++;
      }
      if (i < lines.length && lines[i]!.trim() === "</details>") i++;
      const inner = markdownToBlocks(bodyLines.join("\n"));
      issues.push(...inner.issues);
      blocks.push({
        type: "toggle",
        attrs: { summary },
        content: inner.output.content,
      });
      continue;
    }

    // Callout > [!callout] emoji
    const calloutStart = /^>\s*\[!callout\]\s*(.*)$/.exec(trimmed);
    if (calloutStart) {
      const emoji = calloutStart[1]?.trim() || "💡";
      i++;
      const bodyLines: string[] = [];
      while (i < lines.length && lines[i]!.trim().startsWith(">")) {
        bodyLines.push(lines[i]!.trim().replace(/^>\s?/, ""));
        i++;
      }
      const inner = markdownToBlocks(bodyLines.join("\n"));
      issues.push(...inner.issues);
      blocks.push({
        type: "callout",
        attrs: { emoji },
        content: inner.output.content,
      });
      continue;
    }

    // Bookmark [🔖 title](url)
    const bookmarkMatch = /^\[🔖\s+([^\]]+)\]\(([^)]+)\)$/.exec(trimmed);
    if (bookmarkMatch) {
      blocks.push({
        type: "bookmark",
        attrs: {
          title: bookmarkMatch[1]!,
          url: bookmarkMatch[2]!,
          description: "",
        },
      });
      i++;
      continue;
    }

    // Image ![alt](src "caption")
    const imgMatch = /^!\[([^\]]*)\]\(([^\s")]+)(?:\s+"([^"]*)")?\)$/.exec(trimmed);
    if (imgMatch) {
      blocks.push({
        type: "imageBlock",
        attrs: {
          alt: imgMatch[1] ?? "",
          src: imgMatch[2] ?? "",
          caption: imgMatch[3] ?? "",
          widthPercent: 100,
        },
      });
      i++;
      continue;
    }

    // Markdown table
    if (
      trimmed.startsWith("|") &&
      trimmed.endsWith("|") &&
      i + 1 < lines.length &&
      /^\|[\s:|-]+\|$/.test(lines[i + 1]!.trim())
    ) {
      const headerCells = trimmed
        .slice(1, -1)
        .split("|")
        .map((c) => c.trim());
      i += 2; // skip header + separator
      const dataRows: string[][] = [];
      while (
        i < lines.length &&
        lines[i]!.trim().startsWith("|") &&
        lines[i]!.trim().endsWith("|")
      ) {
        const cells = lines[i]!.trim()
          .slice(1, -1)
          .split("|")
          .map((c) => c.trim());
        dataRows.push(cells);
        i++;
      }
      const tableRows: TipTapNode[] = [
        {
          type: "tableRow",
          content: headerCells.map((text) => ({
            type: "tableHeader",
            content: parseMarkdownToTipTapBlocks(text),
          })),
        },
        ...dataRows.map((row) => ({
          type: "tableRow",
          content: row.map((text) => ({
            type: "tableCell",
            content: parseMarkdownToTipTapBlocks(text),
          })),
        })),
      ];
      blocks.push({ type: "table", content: tableRows });
      continue;
    }

    // Delegate standard Markdown chunk (until next special block) to parseMarkdownToTipTapBlocks
    const chunk: string[] = [line];
    i++;
    while (i < lines.length) {
      const nextTrimmed = lines[i]!.trim();
      if (
        nextTrimmed === "<!-- columns -->" ||
        nextTrimmed === "<details>" ||
        /^<!--\s*database:/.test(nextTrimmed) ||
        /^>\s*\[!callout\]/.test(nextTrimmed) ||
        /^\[🔖\s+/.test(nextTrimmed) ||
        /^!\[[^\]]*\]\(/.test(nextTrimmed) ||
        (nextTrimmed.startsWith("|") &&
          nextTrimmed.endsWith("|") &&
          i + 1 < lines.length &&
          /^\|[\s:|-]+\|$/.test(lines[i + 1]!.trim()))
      ) {
        break;
      }
      chunk.push(lines[i]!);
      i++;
    }
    blocks.push(...parseMarkdownToTipTapBlocks(chunk.join("\n")));
  }

  return {
    output: {
      type: "doc",
      content: blocks.length > 0 ? blocks : [{ type: "paragraph" }],
    },
    issues,
  };
}

function serializeNodeToHtml(
  node: TipTapNode,
  issues: ConversionIssue[],
  imageRewrite?: (src: string) => string
): string {
  switch (node.type) {
    case "paragraph":
      return `<p>${serializeInlineToHtml(node.content)}</p>`;
    case "heading": {
      const level = Math.min(3, Math.max(1, Number(node.attrs?.level ?? 1)));
      return `<h${level}>${serializeInlineToHtml(node.content)}</h${level}>`;
    }
    case "bulletList":
      return `<ul>${(node.content ?? [])
        .map(
          (item) =>
            `<li>${(item.content ?? [])
              .map((c) => serializeNodeToHtml(c, issues, imageRewrite))
              .join("")}</li>`
        )
        .join("")}</ul>`;
    case "orderedList":
      return `<ol>${(node.content ?? [])
        .map(
          (item) =>
            `<li>${(item.content ?? [])
              .map((c) => serializeNodeToHtml(c, issues, imageRewrite))
              .join("")}</li>`
        )
        .join("")}</ol>`;
    case "taskList":
      return `<ul data-type="taskList">${(node.content ?? [])
        .map((item) => {
          const checked = item.attrs?.checked ? "true" : "false";
          const inner = (item.content ?? [])
            .map((c) => serializeNodeToHtml(c, issues, imageRewrite))
            .join("");
          return `<li data-type="taskItem" data-checked="${checked}">${inner}</li>`;
        })
        .join("")}</ul>`;
    case "blockquote":
      return `<blockquote>${(node.content ?? [])
        .map((c) => serializeNodeToHtml(c, issues, imageRewrite))
        .join("")}</blockquote>`;
    case "callout": {
      const emoji = escapeHtml(String(node.attrs?.emoji ?? "💡"));
      const inner = (node.content ?? [])
        .map((c) => serializeNodeToHtml(c, issues, imageRewrite))
        .join("");
      return `<div data-type="callout" data-emoji="${emoji}">${inner}</div>`;
    }
    case "toggle": {
      const summary = escapeHtml(String(node.attrs?.summary ?? "Toggle"));
      const inner = (node.content ?? [])
        .map((c) => serializeNodeToHtml(c, issues, imageRewrite))
        .join("");
      return `<details data-type="toggle" data-summary="${summary}"><summary>${summary}</summary>${inner}</details>`;
    }
    case "horizontalRule":
      return "<hr />";
    case "codeBlock": {
      const lang = escapeHtml(String(node.attrs?.language ?? "plaintext"));
      const code = escapeHtml((node.content ?? []).map((c) => c.text ?? "").join(""));
      return `<pre><code class="language-${lang}">${code}</code></pre>`;
    }
    case "imageBlock": {
      const rawSrc = String(node.attrs?.src ?? "");
      const src = escapeHtml(imageRewrite ? imageRewrite(rawSrc) : rawSrc);
      const alt = escapeHtml(String(node.attrs?.alt ?? ""));
      const caption = escapeHtml(String(node.attrs?.caption ?? ""));
      const width = Number(node.attrs?.widthPercent ?? 100);
      return `<figure data-type="image-block" data-width="${width}"><img src="${src}" alt="${alt}" />${caption ? `<figcaption>${caption}</figcaption>` : ""}</figure>`;
    }
    case "bookmark": {
      const url = escapeHtml(String(node.attrs?.url ?? ""));
      const title = escapeHtml(String(node.attrs?.title ?? url));
      const desc = escapeHtml(String(node.attrs?.description ?? ""));
      return `<a data-type="bookmark" href="${url}" data-title="${title}" data-description="${desc}">${title}</a>`;
    }
    case "table": {
      const rows = (node.content ?? [])
        .map((row) => {
          const cells = (row.content ?? [])
            .map((cell) => {
              const tag = cell.type === "tableHeader" ? "th" : "td";
              const inner = (cell.content ?? [])
                .map((c) => serializeNodeToHtml(c, issues, imageRewrite))
                .join("");
              return `<${tag}>${inner}</${tag}>`;
            })
            .join("");
          return `<tr>${cells}</tr>`;
        })
        .join("");
      return `<table><tbody>${rows}</tbody></table>`;
    }
    case "columns": {
      const cols = (node.content ?? [])
        .map(
          (col) =>
            `<div data-type="column">${(col.content ?? [])
              .map((c) => serializeNodeToHtml(c, issues, imageRewrite))
              .join("")}</div>`
        )
        .join("");
      return `<div data-type="columns">${cols}</div>`;
    }
    case "inlineDatabase": {
      const dbId = escapeHtml(String(node.attrs?.databaseId ?? ""));
      return `<div data-type="inline-database" data-database-id="${dbId}"></div>`;
    }
    default: {
      issues.push({
        item: node.type,
        reason: `Unsupported block type "${node.type}" serialized as paragraph`,
      });
      return `<p>${serializeInlineToHtml(node.content)}</p>`;
    }
  }
}

/**
 * Converts a TipTapDocument to semantic HTML.
 */
export function blocksToHtml(
  doc: TipTapDocument,
  options?: { title?: string; standalone?: boolean; imageRewrite?: (src: string) => string }
): ConversionResult<string> {
  const issues: ConversionIssue[] = [];
  const body = (doc.content ?? [])
    .map((node) => serializeNodeToHtml(node, issues, options?.imageRewrite))
    .join("\n");

  if (!options?.standalone) {
    return { output: body, issues };
  }

  const title = escapeHtml(options.title ?? "Untitled");
  const full = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>${title}</title>
  <style>body{font-family:system-ui,-apple-system,sans-serif;max-width:760px;margin:2rem auto;padding:0 1rem;line-height:1.6;}pre{background:#f4f4f5;padding:1rem;border-radius:6px;overflow:auto;}blockquote{border-left:3px solid #d4d4d8;margin:0;padding-left:1rem;color:#52525b;}table{border-collapse:collapse;width:100%;}th,td{border:1px solid #d4d4d8;padding:0.5rem;text-align:left;}</style>
</head>
<body>
  <h1>${title}</h1>
  ${body}
</body>
</html>`;
  return { output: full, issues };
}

function parseInlineHtml(html: string): TipTapNode[] {
  const nodes: TipTapNode[] = [];
  const tokenRegex =
    /(<(?:strong|b|em|i|u|s|del|code|mark|a|span|br)\b[^>]*>[\s\S]*?<\/(?:strong|b|em|i|u|s|del|code|mark|a|span)>|<br\s*\/?>)/gi;
  let lastIdx = 0;
  let match: RegExpExecArray | null;

  while ((match = tokenRegex.exec(html)) !== null) {
    if (match.index > lastIdx) {
      const plain = unescapeHtml(html.slice(lastIdx, match.index).replace(/<[^>]+>/g, ""));
      if (plain) nodes.push({ type: "text", text: plain });
    }

    const token = match[0];
    if (/^<br/i.test(token)) {
      nodes.push({ type: "hardBreak" });
    } else if (/^<(strong|b)\b/i.test(token)) {
      const inner = token.replace(/^<[^>]+>|<\/[^>]+>$/g, "");
      nodes.push({ type: "text", text: unescapeHtml(inner), marks: [{ type: "bold" }] });
    } else if (/^<(em|i)\b/i.test(token)) {
      const inner = token.replace(/^<[^>]+>|<\/[^>]+>$/g, "");
      nodes.push({ type: "text", text: unescapeHtml(inner), marks: [{ type: "italic" }] });
    } else if (/^<u\b/i.test(token)) {
      const inner = token.replace(/^<[^>]+>|<\/[^>]+>$/g, "");
      nodes.push({ type: "text", text: unescapeHtml(inner), marks: [{ type: "underline" }] });
    } else if (/^<(s|del)\b/i.test(token)) {
      const inner = token.replace(/^<[^>]+>|<\/[^>]+>$/g, "");
      nodes.push({ type: "text", text: unescapeHtml(inner), marks: [{ type: "strike" }] });
    } else if (/^<code\b/i.test(token)) {
      const inner = token.replace(/^<[^>]+>|<\/[^>]+>$/g, "");
      nodes.push({ type: "text", text: unescapeHtml(inner), marks: [{ type: "code" }] });
    } else if (/^<mark\b/i.test(token)) {
      const colorMatch = /background-color:\s*([^;"]+)/i.exec(token);
      const inner = token.replace(/^<[^>]+>|<\/[^>]+>$/g, "");
      const marks: TipTapMark[] = [
        { type: "highlight", attrs: { color: colorMatch?.[1]?.trim() ?? "#fef08a" } },
      ];
      nodes.push({ type: "text", text: unescapeHtml(inner), marks });
    } else if (/^<span\b/i.test(token) && /data-type="mention"/i.test(token)) {
      const id = /data-id="([^"]*)"/i.exec(token)?.[1] ?? "";
      const kind = /data-kind="([^"]*)"/i.exec(token)?.[1] ?? "person";
      const label = unescapeHtml(token.replace(/^<[^>]+>|<\/[^>]+>$/g, "")).replace(/^@/, "");
      nodes.push({ type: "mention", attrs: { id: unescapeHtml(id), label, kind } });
    } else if (/^<span\b/i.test(token)) {
      const colorMatch = /color:\s*([^;"]+)/i.exec(token);
      const inner = token.replace(/^<[^>]+>|<\/[^>]+>$/g, "");
      const marks: TipTapMark[] = colorMatch
        ? [{ type: "textStyle", attrs: { color: colorMatch[1]!.trim() } }]
        : [];
      nodes.push({ type: "text", text: unescapeHtml(inner), ...(marks.length ? { marks } : {}) });
    } else if (/^<a\b/i.test(token)) {
      if (/data-type="page-link"/i.test(token)) {
        const pageId = /data-page-id="([^"]*)"/i.exec(token)?.[1] ?? "";
        const title = unescapeHtml(token.replace(/^<[^>]+>|<\/[^>]+>$/g, ""));
        nodes.push({ type: "pageLink", attrs: { pageId: unescapeHtml(pageId), title } });
      } else {
        const href = /href="([^"]*)"/i.exec(token)?.[1] ?? "";
        const inner = unescapeHtml(token.replace(/^<[^>]+>|<\/[^>]+>$/g, ""));
        nodes.push({
          type: "text",
          text: inner,
          marks: [{ type: "link", attrs: { href: unescapeHtml(href) } }],
        });
      }
    }

    lastIdx = tokenRegex.lastIndex;
  }

  if (lastIdx < html.length) {
    const tail = unescapeHtml(html.slice(lastIdx).replace(/<[^>]+>/g, ""));
    if (tail) nodes.push({ type: "text", text: tail });
  }

  return nodes;
}

/**
 * Parses HTML (either fragment or standalone document) back into a TipTapDocument.
 */
export function htmlToBlocks(html: string): ConversionResult<TipTapDocument> {
  const issues: ConversionIssue[] = [];
  const bodyMatch = /<body[^>]*>([\s\S]*?)<\/body>/i.exec(html);
  const contentHtml = (bodyMatch ? bodyMatch[1]! : html).trim();
  const blocks: TipTapNode[] = [];

  // Match top-level block elements sequentially
  const blockPattern =
    /(<div\s+data-type="columns"[^>]*>[\s\S]*?<\/div>\s*<\/div>|<div\s+data-type="inline-database"[^>]*><\/div>|<div\s+data-type="callout"[^>]*>[\s\S]*?<\/div>|<details[^>]*>[\s\S]*?<\/details>|<figure[^>]*>[\s\S]*?<\/figure>|<a\s+data-type="bookmark"[^>]*>[\s\S]*?<\/a>|<pre><code[^>]*>[\s\S]*?<\/code><\/pre>|<table>[\s\S]*?<\/table>|<ul\s+data-type="taskList"[^>]*>[\s\S]*?<\/ul>|<ul>[\s\S]*?<\/ul>|<ol>[\s\S]*?<\/ol>|<blockquote>[\s\S]*?<\/blockquote>|<h([1-3])[^>]*>[\s\S]*?<\/h\2>|<p[^>]*>[\s\S]*?<\/p>|<hr\s*\/?>)/gi;

  let match: RegExpExecArray | null;
  while ((match = blockPattern.exec(contentHtml)) !== null) {
    const el = match[0];

    if (/^<hr/i.test(el)) {
      blocks.push({ type: "horizontalRule" });
    } else if (/^<h([1-3])\b/i.test(el)) {
      const level = Number(/^<h([1-3])\b/i.exec(el)?.[1] ?? 1);
      const inner = el.replace(/^<h[1-3][^>]*>|<\/h[1-3]>$/gi, "");
      blocks.push({ type: "heading", attrs: { level }, content: parseInlineHtml(inner) });
    } else if (/^<p\b/i.test(el)) {
      const inner = el.replace(/^<p[^>]*>|<\/p>$/gi, "");
      const inline = parseInlineHtml(inner);
      blocks.push(
        inline.length > 0 ? { type: "paragraph", content: inline } : { type: "paragraph" }
      );
    } else if (/^<pre><code/i.test(el)) {
      const lang = /class="language-([^"]*)"/i.exec(el)?.[1] ?? "plaintext";
      const code = unescapeHtml(el.replace(/^<pre><code[^>]*>|<\/code><\/pre>$/gi, ""));
      blocks.push({
        type: "codeBlock",
        attrs: { language: unescapeHtml(lang) },
        content: code ? [{ type: "text", text: code }] : [],
      });
    } else if (/^<blockquote/i.test(el)) {
      const inner = el.replace(/^<blockquote[^>]*>|<\/blockquote>$/gi, "");
      const parsed = htmlToBlocks(inner);
      issues.push(...parsed.issues);
      blocks.push({ type: "blockquote", content: parsed.output.content });
    } else if (/^<div\s+data-type="callout"/i.test(el)) {
      const emoji = unescapeHtml(/data-emoji="([^"]*)"/i.exec(el)?.[1] ?? "💡");
      const inner = el.replace(/^<div[^>]*>|<\/div>$/gi, "");
      const parsed = htmlToBlocks(inner);
      issues.push(...parsed.issues);
      blocks.push({ type: "callout", attrs: { emoji }, content: parsed.output.content });
    } else if (/^<details/i.test(el)) {
      const sumMatch = /<summary>([\s\S]*?)<\/summary>/i.exec(el);
      const summary = unescapeHtml(sumMatch?.[1] ?? "Toggle");
      const inner = el
        .replace(/^<details[^>]*>|<\/details>$/gi, "")
        .replace(/<summary>[\s\S]*?<\/summary>/i, "");
      const parsed = htmlToBlocks(inner);
      issues.push(...parsed.issues);
      blocks.push({ type: "toggle", attrs: { summary }, content: parsed.output.content });
    } else if (/^<figure/i.test(el)) {
      const src = unescapeHtml(/<img[^>]*src="([^"]*)"/i.exec(el)?.[1] ?? "");
      const alt = unescapeHtml(/<img[^>]*alt="([^"]*)"/i.exec(el)?.[1] ?? "");
      const caption = unescapeHtml(/<figcaption>([\s\S]*?)<\/figcaption>/i.exec(el)?.[1] ?? "");
      const widthPercent = Number(/data-width="(\d+)"/i.exec(el)?.[1] ?? 100);
      blocks.push({
        type: "imageBlock",
        attrs: { src, alt, caption, widthPercent },
      });
    } else if (/^<a\s+data-type="bookmark"/i.test(el)) {
      const url = unescapeHtml(/href="([^"]*)"/i.exec(el)?.[1] ?? "");
      const title = unescapeHtml(/data-title="([^"]*)"/i.exec(el)?.[1] ?? url);
      const description = unescapeHtml(/data-description="([^"]*)"/i.exec(el)?.[1] ?? "");
      blocks.push({ type: "bookmark", attrs: { url, title, description } });
    } else if (/^<ul\s+data-type="taskList"/i.test(el)) {
      const items: TipTapNode[] = [];
      const liRegex = /<li\b[^>]*data-checked="(true|false)"[^>]*>([\s\S]*?)<\/li>/gi;
      let liMatch: RegExpExecArray | null;
      while ((liMatch = liRegex.exec(el)) !== null) {
        const checked = liMatch[1] === "true";
        const parsed = htmlToBlocks(liMatch[2]!);
        items.push({ type: "taskItem", attrs: { checked }, content: parsed.output.content });
      }
      blocks.push({ type: "taskList", content: items });
    } else if (/^<(ul|ol)\b/i.test(el)) {
      const listType = /^<ol/i.test(el) ? "orderedList" : "bulletList";
      const items: TipTapNode[] = [];
      const liRegex = /<li\b[^>]*>([\s\S]*?)<\/li>/gi;
      let liMatch: RegExpExecArray | null;
      while ((liMatch = liRegex.exec(el)) !== null) {
        const parsed = htmlToBlocks(liMatch[1]!);
        items.push({ type: "listItem", content: parsed.output.content });
      }
      blocks.push({ type: listType, content: items });
    } else if (/^<table/i.test(el)) {
      const rows: TipTapNode[] = [];
      const trRegex = /<tr\b[^>]*>([\s\S]*?)<\/tr>/gi;
      let trMatch: RegExpExecArray | null;
      while ((trMatch = trRegex.exec(el)) !== null) {
        const cells: TipTapNode[] = [];
        const cellRegex = /<(th|td)\b[^>]*>([\s\S]*?)<\/\1>/gi;
        let cellMatch: RegExpExecArray | null;
        while ((cellMatch = cellRegex.exec(trMatch[1]!)) !== null) {
          const cellType = cellMatch[1]!.toLowerCase() === "th" ? "tableHeader" : "tableCell";
          const parsed = htmlToBlocks(cellMatch[2]!);
          cells.push({ type: cellType, content: parsed.output.content });
        }
        rows.push({ type: "tableRow", content: cells });
      }
      blocks.push({ type: "table", content: rows });
    } else if (/^<div\s+data-type="columns"/i.test(el)) {
      const cols: TipTapNode[] = [];
      const colRegex = /<div\s+data-type="column"[^>]*>([\s\S]*?)<\/div>/gi;
      let colMatch: RegExpExecArray | null;
      while ((colMatch = colRegex.exec(el)) !== null) {
        const parsed = htmlToBlocks(colMatch[1]!);
        cols.push({ type: "column", content: parsed.output.content });
      }
      blocks.push({ type: "columns", content: cols });
    } else if (/^<div\s+data-type="inline-database"/i.test(el)) {
      const databaseId = unescapeHtml(/data-database-id="([^"]*)"/i.exec(el)?.[1] ?? "");
      blocks.push({ type: "inlineDatabase", attrs: { databaseId } });
    }
  }

  return {
    output: {
      type: "doc",
      content: blocks.length > 0 ? blocks : [{ type: "paragraph" }],
    },
    issues,
  };
}

/**
 * Generates a valid, single/multi-line PDF buffer for a page's title and Markdown body.
 */
export function buildSimplePdfBuffer(title: string, doc: TipTapDocument): Buffer {
  const md = blocksToMarkdown(doc).output;
  const rawLines = [title || "Untitled", "", ...md.split("\n")];
  const lines = rawLines.slice(0, 45).map((line) =>
    line
      .replace(/[^\x20-\x7E]/g, " ")
      .replace(/\\/g, "\\\\")
      .replace(/\(/g, "\\(")
      .replace(/\)/g, "\\)")
  );

  const textOps = lines
    .map((line, idx) => `BT /F1 ${idx === 0 ? 16 : 11} Tf 50 ${760 - idx * 16} Td (${line}) Tj ET`)
    .join("\n");

  const objects: string[] = [
    "1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n",
    "2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n",
    "3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj\n",
    `4 0 obj << /Length ${Buffer.byteLength(textOps, "utf8")} >> stream\n${textOps}\nendstream endobj\n`,
    "5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj\n",
  ];

  let body = "%PDF-1.4\n";
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(body, "utf8"));
    body += obj;
  }
  const xrefStart = Buffer.byteLength(body, "utf8");
  body += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i++) {
    body += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }
  body += `trailer << /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`;

  return Buffer.from(body, "utf8");
}
