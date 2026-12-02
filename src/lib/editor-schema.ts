export const CURRENT_DOC_SCHEMA_VERSION = 1 as const;

export type JsonPrimitive = string | number | boolean | null;
export type JsonValue = JsonPrimitive | JsonValue[] | { [key: string]: JsonValue };
export type JsonObject = { [key: string]: JsonValue };

export interface TipTapMark {
  type: string;
  attrs?: Record<string, JsonValue>;
}

export interface TipTapNode {
  type: string;
  attrs?: Record<string, JsonValue>;
  content?: TipTapNode[];
  marks?: TipTapMark[];
  text?: string;
}

export interface TipTapDocument {
  type: "doc";
  content: TipTapNode[];
}

export interface VersionedPageDocument {
  schemaVersion: typeof CURRENT_DOC_SCHEMA_VERSION;
  doc: TipTapDocument;
}

export const EMPTY_DOC: TipTapDocument = {
  type: "doc",
  content: [{ type: "paragraph" }],
};

export interface BlockColorOption {
  id: string;
  label: string;
  textHex: string | null;
  bgHex: string | null;
}

export const BLOCK_COLORS: readonly BlockColorOption[] = [
  { id: "default", label: "Default", textHex: null, bgHex: null },
  { id: "gray", label: "Gray", textHex: "#787774", bgHex: "rgba(120, 119, 116, 0.12)" },
  { id: "brown", label: "Brown", textHex: "#9f6b53", bgHex: "rgba(159, 107, 83, 0.14)" },
  { id: "orange", label: "Orange", textHex: "#d9730d", bgHex: "rgba(217, 115, 13, 0.14)" },
  { id: "yellow", label: "Yellow", textHex: "#cb912f", bgHex: "rgba(203, 145, 47, 0.16)" },
  { id: "green", label: "Green", textHex: "#448361", bgHex: "rgba(68, 131, 97, 0.14)" },
  { id: "blue", label: "Blue", textHex: "#337ea9", bgHex: "rgba(51, 126, 169, 0.14)" },
  { id: "purple", label: "Purple", textHex: "#9065b0", bgHex: "rgba(144, 101, 176, 0.14)" },
  { id: "pink", label: "Pink", textHex: "#c14c8a", bgHex: "rgba(193, 76, 138, 0.14)" },
];

export function getBlockBgColor(colorId: unknown): string | undefined {
  if (typeof colorId !== "string" || colorId === "default") return undefined;
  return BLOCK_COLORS.find((c) => c.id === colorId)?.bgHex ?? undefined;
}

export const CODE_LANGUAGES: ReadonlyArray<{ value: string; label: string }> = [
  { value: "plaintext", label: "Plain text" },
  { value: "typescript", label: "TypeScript" },
  { value: "javascript", label: "JavaScript" },
  { value: "python", label: "Python" },
  { value: "sql", label: "SQL" },
  { value: "json", label: "JSON" },
  { value: "bash", label: "Bash" },
  { value: "css", label: "CSS" },
  { value: "html", label: "HTML" },
  { value: "markdown", label: "Markdown" },
];

export interface StoredBlockEnvelope {
  schemaVersion: number;
  node: TipTapNode;
}

export function isStoredBlockEnvelope(value: unknown): value is StoredBlockEnvelope {
  if (!value || typeof value !== "object") return false;
  const record = value as Record<string, unknown>;
  return (
    typeof record.schemaVersion === "number" &&
    record.node !== null &&
    typeof record.node === "object" &&
    typeof (record.node as Record<string, unknown>).type === "string"
  );
}

/**
 * Unwraps and migrates stored block rows into the current versioned TipTap document.
 */
export function buildDocumentFromStoredBlocks(
  blocks: ReadonlyArray<{ type: string; content: unknown }>
): VersionedPageDocument {
  if (blocks.length === 0) {
    return {
      schemaVersion: CURRENT_DOC_SCHEMA_VERSION,
      doc: EMPTY_DOC,
    };
  }

  const nodes: TipTapNode[] = [];
  for (const block of blocks) {
    if (isStoredBlockEnvelope(block.content)) {
      nodes.push(block.content.node);
    } else if (block.content && typeof block.content === "object") {
      const candidate = block.content as Record<string, unknown>;
      if (typeof candidate.type === "string") {
        nodes.push(candidate as unknown as TipTapNode);
      } else {
        nodes.push({ type: block.type });
      }
    }
  }

  return {
    schemaVersion: CURRENT_DOC_SCHEMA_VERSION,
    doc: {
      type: "doc",
      content: nodes.length > 0 ? nodes : [{ type: "paragraph" }],
    },
  };
}
