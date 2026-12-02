"use client";

import * as React from "react";
import { ReactRenderer } from "@tiptap/react";
import type { SuggestionKeyDownProps, SuggestionProps } from "@tiptap/suggestion";
import { cn } from "@/lib/utils";

export interface SuggestionMenuEntry {
  id: string;
  title: string;
  subtitle?: string;
  icon: string;
  group: string;
}

export interface SuggestionListHandle {
  onKeyDown: (props: SuggestionKeyDownProps) => boolean;
}

interface SuggestionListProps<T extends SuggestionMenuEntry> {
  items: T[];
  command: (item: T) => void;
  emptyText?: string;
  testId?: string;
}

function SuggestionListInner<T extends SuggestionMenuEntry>(
  {
    items,
    command,
    emptyText = "No matching results",
    testId = "suggestion-menu",
  }: SuggestionListProps<T>,
  ref: React.ForwardedRef<SuggestionListHandle>
) {
  const [selectedIndex, setSelectedIndex] = React.useState(0);
  const safeSelectedIndex = selectedIndex < items.length ? selectedIndex : 0;

  React.useImperativeHandle(ref, () => ({
    onKeyDown: ({ event }: SuggestionKeyDownProps) => {
      if (event.key === "ArrowUp") {
        event.preventDefault();
        setSelectedIndex((prev) =>
          items.length ? (Math.min(prev, items.length - 1) + items.length - 1) % items.length : 0
        );
        return true;
      }
      if (event.key === "ArrowDown") {
        event.preventDefault();
        setSelectedIndex((prev) =>
          items.length ? (Math.min(prev, items.length - 1) + 1) % items.length : 0
        );
        return true;
      }
      if (event.key === "Enter") {
        const chosen = items[safeSelectedIndex];
        if (chosen) {
          event.preventDefault();
          command(chosen);
          return true;
        }
      }
      return false;
    },
  }));

  if (items.length === 0) {
    return (
      <div
        data-testid={testId}
        className="w-72 rounded-lg border border-border bg-background p-3 text-xs text-muted-foreground shadow-xl"
      >
        {emptyText}
      </div>
    );
  }

  // Group items preserving order of first appearance
  const grouped = new Map<string, Array<{ item: T; flatIndex: number }>>();
  items.forEach((item, flatIndex) => {
    const list = grouped.get(item.group) ?? [];
    list.push({ item, flatIndex });
    grouped.set(item.group, list);
  });

  return (
    <div
      data-testid={testId}
      role="listbox"
      className="max-h-80 w-72 overflow-y-auto rounded-lg border border-border bg-background p-1.5 shadow-xl"
    >
      {Array.from(grouped.entries()).map(([groupName, entries]) => (
        <div key={groupName} className="mb-1.5 last:mb-0">
          <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
            {groupName}
          </div>
          {entries.map(({ item, flatIndex }) => {
            const selected = flatIndex === safeSelectedIndex;
            return (
              <button
                key={item.id}
                type="button"
                role="option"
                aria-selected={selected}
                data-testid={`${testId}-item-${item.id}`}
                onMouseEnter={() => setSelectedIndex(flatIndex)}
                onMouseDown={(e) => {
                  e.preventDefault();
                  command(item);
                }}
                className={cn(
                  "flex w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-left text-sm cursor-pointer",
                  selected ? "bg-accent text-accent-foreground" : "hover:bg-accent/50"
                )}
              >
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded border border-border bg-muted/40 text-xs font-medium">
                  {item.icon}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-xs font-medium">{item.title}</div>
                  {item.subtitle && (
                    <div className="truncate text-[11px] text-muted-foreground">
                      {item.subtitle}
                    </div>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      ))}
    </div>
  );
}

export const SuggestionList = React.forwardRef(SuggestionListInner) as <
  T extends SuggestionMenuEntry,
>(
  props: SuggestionListProps<T> & { ref?: React.Ref<SuggestionListHandle> }
) => React.ReactElement;

export function createSuggestionRenderer<T extends SuggestionMenuEntry>(
  testId: string,
  emptyText: string
) {
  return () => {
    let component: ReactRenderer<SuggestionListHandle> | null = null;
    let unmount: (() => void) | null = null;

    return {
      onStart: (props: SuggestionProps<T, T>) => {
        component = new ReactRenderer(SuggestionList, {
          props: {
            items: props.items,
            command: props.command,
            testId,
            emptyText,
          },
          editor: props.editor,
        });

        const el = component.element as HTMLElement;
        el.style.zIndex = "60";
        unmount = props.mount ? props.mount(el) : null;
      },

      onUpdate: (props: SuggestionProps<T, T>) => {
        component?.updateProps({
          items: props.items,
          command: props.command,
          testId,
          emptyText,
        });
      },

      onKeyDown: (props: SuggestionKeyDownProps) => {
        if (props.event.key === "Escape") {
          unmount?.();
          unmount = null;
          component?.destroy();
          component = null;
          return true;
        }
        return component?.ref?.onKeyDown(props) ?? false;
      },

      onExit: () => {
        unmount?.();
        unmount = null;
        component?.destroy();
        component = null;
      },
    };
  };
}
