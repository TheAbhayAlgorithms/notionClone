"use client";

import * as React from "react";
import type { Editor } from "@tiptap/react";
import { Copy, GripVertical, Plus, Trash2 } from "lucide-react";
import {
  deleteBlockAt,
  duplicateBlockAt,
  insertBlockAfter,
  reorderOrNestBlock,
  setBlockColorAt,
  turnBlockInto,
  type InsertableBlockKind,
  type TurnIntoTarget,
} from "@/components/editor/block-actions";
import { BLOCK_COLORS } from "@/lib/editor-schema";

const TURN_INTO_OPTIONS: ReadonlyArray<{ id: TurnIntoTarget; label: string }> = [
  { id: "paragraph", label: "Text" },
  { id: "heading1", label: "Heading 1" },
  { id: "heading2", label: "Heading 2" },
  { id: "heading3", label: "Heading 3" },
  { id: "bulletList", label: "Bulleted list" },
  { id: "orderedList", label: "Numbered list" },
  { id: "taskList", label: "To-do list" },
  { id: "toggle", label: "Toggle" },
  { id: "blockquote", label: "Quote" },
  { id: "callout", label: "Callout" },
  { id: "codeBlock", label: "Code block" },
];

const INSERT_OPTIONS: ReadonlyArray<{ id: InsertableBlockKind; label: string }> = [
  { id: "paragraph", label: "Text" },
  { id: "heading1", label: "Heading 1" },
  { id: "toggle", label: "Toggle" },
  { id: "callout", label: "Callout" },
  { id: "codeBlock", label: "Code block" },
  { id: "divider", label: "Divider" },
  { id: "imageBlock", label: "Image" },
  { id: "bookmark", label: "Bookmark" },
  { id: "table", label: "Table" },
  { id: "columns2", label: "2 Columns" },
  { id: "columns3", label: "3 Columns" },
];

interface HoveredBlock {
  pos: number;
  top: number;
}

interface DropIndicator {
  top: number;
  targetPos: number;
  mode: "before" | "after" | "nest";
}

interface BlockHandleOverlayProps {
  editor: Editor;
  containerRef: React.RefObject<HTMLDivElement | null>;
}

function resolveTopLevelBlocks(
  editor: Editor,
  containerEl: HTMLElement
): Array<{ pos: number; rect: DOMRect; nodeType: string }> {
  const proseMirror = containerEl.querySelector(".ProseMirror");
  if (!proseMirror) return [];

  const result: Array<{ pos: number; rect: DOMRect; nodeType: string }> = [];
  let offset = 0;
  const doc = editor.state.doc;

  for (let i = 0; i < doc.childCount; i++) {
    const child = doc.child(i);
    const dom = editor.view.nodeDOM(offset);
    if (dom instanceof HTMLElement) {
      result.push({
        pos: offset,
        rect: dom.getBoundingClientRect(),
        nodeType: child.type.name,
      });
    }
    offset += child.nodeSize;
  }

  return result;
}

export function BlockHandleOverlay({ editor, containerRef }: BlockHandleOverlayProps) {
  const [hovered, setHovered] = React.useState<HoveredBlock | null>(null);
  const [menuOpen, setMenuOpen] = React.useState(false);
  const [insertOpen, setInsertOpen] = React.useState(false);
  const [draggingFromPos, setDraggingFromPos] = React.useState<number | null>(null);
  const [dropIndicator, setDropIndicator] = React.useState<DropIndicator | null>(null);
  const menuRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    function handleMouseMove(e: MouseEvent) {
      if (menuOpen || insertOpen || draggingFromPos !== null) return;
      if (!container) return;
      const containerRect = container.getBoundingClientRect();
      const blocks = resolveTopLevelBlocks(editor, container);
      const match = blocks.find(
        (b) => e.clientY >= b.rect.top - 4 && e.clientY <= b.rect.bottom + 4
      );
      if (match) {
        setHovered({
          pos: match.pos,
          top: match.rect.top - containerRect.top,
        });
      }
    }

    function handleTouchStart(e: TouchEvent) {
      if (menuOpen || insertOpen || draggingFromPos !== null) return;
      const touch = e.touches[0];
      if (!touch || !container) return;
      const containerRect = container.getBoundingClientRect();
      const blocks = resolveTopLevelBlocks(editor, container);
      const match = blocks.find(
        (b) => touch.clientY >= b.rect.top - 4 && touch.clientY <= b.rect.bottom + 4
      );
      if (!match) return;
      const timer = window.setTimeout(() => {
        setHovered({
          pos: match.pos,
          top: match.rect.top - containerRect.top,
        });
        setMenuOpen(true);
      }, 500);

      const cancel = () => {
        window.clearTimeout(timer);
        container.removeEventListener("touchend", cancel);
        container.removeEventListener("touchmove", cancel);
      };
      container.addEventListener("touchend", cancel, { once: true });
      container.addEventListener("touchmove", cancel, { once: true });
    }

    container.addEventListener("mousemove", handleMouseMove);
    container.addEventListener("touchstart", handleTouchStart, { passive: true });
    return () => {
      container.removeEventListener("mousemove", handleMouseMove);
      container.removeEventListener("touchstart", handleTouchStart);
    };
  }, [editor, containerRef, menuOpen, insertOpen, draggingFromPos]);

  React.useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
        setInsertOpen(false);
      }
    }
    if (menuOpen || insertOpen) {
      document.addEventListener("mousedown", handleOutside);
    }
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [menuOpen, insertOpen]);

  function startPointerDrag(e: React.PointerEvent) {
    if (!hovered) return;
    const startX = e.clientX;
    const startY = e.clientY;
    const fromPos = hovered.pos;
    let startedDrag = false;
    let latestDrop: DropIndicator | null = null;

    function onMove(moveEvent: PointerEvent) {
      const dist = Math.hypot(moveEvent.clientX - startX, moveEvent.clientY - startY);
      if (!startedDrag && dist < 6) return;

      if (!startedDrag) {
        startedDrag = true;
        setMenuOpen(false);
        setInsertOpen(false);
        setDraggingFromPos(fromPos);
      }

      const container = containerRef.current;
      if (!container) return;
      const containerRect = container.getBoundingClientRect();
      const blocks = resolveTopLevelBlocks(editor, container);
      const target = blocks.find(
        (b) => moveEvent.clientY >= b.rect.top - 6 && moveEvent.clientY <= b.rect.bottom + 6
      );
      if (!target || target.pos === fromPos) {
        latestDrop = null;
        setDropIndicator(null);
        return;
      }

      const relY = moveEvent.clientY - target.rect.top;
      const isContainer = target.nodeType === "toggle" || target.nodeType === "callout";
      let mode: "before" | "after" | "nest" = relY < target.rect.height / 2 ? "before" : "after";

      if (
        (isContainer && relY > target.rect.height * 0.25 && relY < target.rect.height * 0.75) ||
        moveEvent.shiftKey
      ) {
        mode = "nest";
      }

      const top =
        mode === "before"
          ? target.rect.top - containerRect.top
          : target.rect.bottom - containerRect.top;

      latestDrop = {
        top,
        targetPos: target.pos,
        mode,
      };
      setDropIndicator(latestDrop);
    }

    function onUp() {
      document.removeEventListener("pointermove", onMove);
      document.removeEventListener("pointerup", onUp);

      if (startedDrag && latestDrop) {
        reorderOrNestBlock(editor, fromPos, latestDrop.targetPos, latestDrop.mode);
      } else if (!startedDrag) {
        setMenuOpen((prev) => !prev);
        setInsertOpen(false);
      }

      setDraggingFromPos(null);
      setDropIndicator(null);
    }

    document.addEventListener("pointermove", onMove);
    document.addEventListener("pointerup", onUp);
  }

  return (
    <>
      {dropIndicator && (
        <div
          style={{ top: `${dropIndicator.top}px` }}
          className={
            dropIndicator.mode === "nest"
              ? "pointer-events-none absolute left-6 right-0 z-20 h-1 rounded bg-purple-500"
              : "pointer-events-none absolute left-0 right-0 z-20 h-0.5 bg-blue-500"
          }
        />
      )}

      {hovered && (
        <div
          ref={menuRef}
          style={{ top: `${hovered.top}px` }}
          className="absolute -left-11 z-30 flex items-center gap-0.5"
        >
          <button
            type="button"
            aria-label="Insert block below"
            data-testid="block-add-button"
            onClick={() => {
              setInsertOpen((prev) => !prev);
              setMenuOpen(false);
            }}
            className="flex min-h-[32px] min-w-[28px] items-center justify-center rounded text-muted-foreground hover:bg-accent hover:text-foreground cursor-pointer md:h-6 md:min-h-0 md:w-5 md:min-w-0"
          >
            <Plus className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            aria-label="Block menu or drag to reorder"
            data-testid="block-drag-handle"
            onPointerDown={startPointerDrag}
            className="flex min-h-[32px] min-w-[28px] items-center justify-center rounded text-muted-foreground hover:bg-accent hover:text-foreground cursor-grab active:cursor-grabbing md:h-6 md:min-h-0 md:w-5 md:min-w-0"
          >
            <GripVertical className="h-3.5 w-3.5" />
          </button>

          {insertOpen && (
            <div
              data-testid="block-insert-menu"
              className="absolute left-0 top-7 z-50 w-44 rounded-lg border border-border bg-background p-1 shadow-xl"
            >
              <div className="px-2 py-1 text-[10px] font-semibold uppercase text-muted-foreground">
                Insert block
              </div>
              {INSERT_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    insertBlockAfter(editor, hovered.pos, opt.id);
                    setInsertOpen(false);
                  }}
                  className="flex w-full items-center rounded px-2 py-1 text-left text-xs hover:bg-accent cursor-pointer"
                >
                  {opt.label}
                </button>
              ))}
            </div>
          )}

          {menuOpen && (
            <div
              data-testid="block-menu"
              className="absolute left-5 top-7 z-50 max-h-96 w-52 overflow-y-auto rounded-lg border border-border bg-background p-1.5 shadow-xl space-y-1"
            >
              <button
                type="button"
                onClick={() => {
                  deleteBlockAt(editor, hovered.pos);
                  setMenuOpen(false);
                }}
                className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-xs text-red-600 hover:bg-red-500/10 dark:text-red-400 cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Delete
              </button>
              <button
                type="button"
                onClick={() => {
                  duplicateBlockAt(editor, hovered.pos);
                  setMenuOpen(false);
                }}
                className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-xs hover:bg-accent cursor-pointer"
              >
                <Copy className="h-3.5 w-3.5" />
                Duplicate
              </button>

              <div className="my-1 border-t border-border" />
              <div className="px-2 py-0.5 text-[10px] font-semibold uppercase text-muted-foreground">
                Turn into
              </div>
              <div className="grid grid-cols-2 gap-0.5">
                {TURN_INTO_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      turnBlockInto(editor, hovered.pos, opt.id);
                      setMenuOpen(false);
                    }}
                    className="rounded px-2 py-1 text-left text-xs hover:bg-accent cursor-pointer"
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <div className="my-1 border-t border-border" />
              <div className="px-2 py-0.5 text-[10px] font-semibold uppercase text-muted-foreground">
                Color
              </div>
              <div className="flex flex-wrap gap-1 px-2 py-1">
                {BLOCK_COLORS.map((color) => (
                  <button
                    key={color.id}
                    type="button"
                    title={color.label}
                    onClick={() => {
                      setBlockColorAt(editor, hovered.pos, color.id);
                      setMenuOpen(false);
                    }}
                    className="h-5 w-5 rounded border border-border cursor-pointer"
                    style={{ backgroundColor: color.bgHex ?? "transparent" }}
                  />
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </>
  );
}
