"use client";

import { Extension } from "@tiptap/core";
import { PluginKey } from "@tiptap/pm/state";
import Suggestion, { type Trigger } from "@tiptap/suggestion";
import {
  filterSlashCommands,
  SLASH_COMMAND_REGISTRY,
  type SlashCommandItem,
} from "@/components/editor/slash-registry";
import {
  createSuggestionRenderer,
  type SuggestionMenuEntry,
} from "@/components/editor/suggestion-popup";
import type { QuickFindMember, QuickFindPage } from "@/server/services/quick-find";

const SLASH_PLUGIN_KEY = new PluginKey("slashMenu");
const MENTION_PLUGIN_KEY = new PluginKey("mentionMenu");
const WIKILINK_PLUGIN_KEY = new PluginKey("pageLinkMenu");

export interface WorkspaceSuggestionSource {
  getQuickFind: () => Promise<{ pages: QuickFindPage[]; members: QuickFindMember[] }>;
  createPageFromLink?: (
    title: string
  ) => Promise<{ id: string; title: string; icon: string | null } | null>;
}

function matchBoundaryTrigger(char: string, config: Trigger) {
  const { $position } = config;
  const textBefore = $position.parent.textBetween(0, $position.parentOffset, undefined, "\ufffc");
  const escaped = char.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const regex = new RegExp(`(?:^|\\s)(${escaped}([^\\s${escaped}]*))$`);
  const match = regex.exec(textBefore);
  if (!match) return null;

  const fullMatch = match[1]!;
  const query = match[2] ?? "";
  const from = $position.pos - fullMatch.length;
  const to = $position.pos;

  return {
    range: { from, to },
    query,
    text: fullMatch,
  };
}

function matchWikiLinkTrigger(config: Trigger) {
  const { $position } = config;
  const textBefore = $position.parent.textBetween(0, $position.parentOffset, undefined, "\ufffc");
  const regex = /(\[\[([^\]\n]*))$/;
  const match = regex.exec(textBefore);
  if (!match) return null;

  const fullMatch = match[1]!;
  const query = match[2] ?? "";
  const from = $position.pos - fullMatch.length;
  const to = $position.pos;

  return {
    range: { from, to },
    query,
    text: fullMatch,
  };
}

/* -------------------------------------------------------------------------- */
/* Slash Menu (/)                                                             */
/* -------------------------------------------------------------------------- */

interface SlashEntry extends SuggestionMenuEntry {
  commandItem: SlashCommandItem;
}

export const SlashMenuExtension = Extension.create({
  name: "slashMenu",

  addProseMirrorPlugins() {
    return [
      Suggestion<SlashEntry, SlashEntry>({
        editor: this.editor,
        pluginKey: SLASH_PLUGIN_KEY,
        char: "/",
        findSuggestionMatch: (config) => matchBoundaryTrigger("/", config),
        items: ({ query }) =>
          filterSlashCommands(query, SLASH_COMMAND_REGISTRY).map((item) => ({
            id: item.id,
            title: item.title,
            subtitle: item.description,
            icon: item.icon,
            group: item.group,
            commandItem: item,
          })),
        command: ({ editor, range, props }) => {
          editor.chain().focus().deleteRange(range).run();
          props.commandItem.run(editor);
        },
        render: createSuggestionRenderer<SlashEntry>("slash-menu", "No matching block types"),
      }),
    ];
  },
});

/* -------------------------------------------------------------------------- */
/* Mention Menu (@people, @pages, @dates)                                     */
/* -------------------------------------------------------------------------- */

interface MentionEntry extends SuggestionMenuEntry {
  kind: "person" | "page" | "date";
  targetId: string;
  dateIso?: string;
}

function buildDateMentionEntries(query: string): MentionEntry[] {
  const today = new Date();
  const tomorrow = new Date(today.getTime() + 86_400_000);
  const nextWeek = new Date(today.getTime() + 7 * 86_400_000);

  const fmt = (d: Date) => d.toISOString().slice(0, 10);
  const presets: MentionEntry[] = [
    {
      id: "date-today",
      title: `Today (${fmt(today)})`,
      subtitle: "Current date",
      icon: "📅",
      group: "Dates",
      kind: "date",
      targetId: fmt(today),
      dateIso: fmt(today),
    },
    {
      id: "date-tomorrow",
      title: `Tomorrow (${fmt(tomorrow)})`,
      subtitle: "Next day",
      icon: "📅",
      group: "Dates",
      kind: "date",
      targetId: fmt(tomorrow),
      dateIso: fmt(tomorrow),
    },
    {
      id: "date-next-week",
      title: `Next week (${fmt(nextWeek)})`,
      subtitle: "In 7 days",
      icon: "📅",
      group: "Dates",
      kind: "date",
      targetId: fmt(nextWeek),
      dateIso: fmt(nextWeek),
    },
  ];

  const q = query.trim().toLowerCase();
  if (!q) return presets;
  return presets.filter((item) => item.title.toLowerCase().includes(q));
}

export const MentionMenuExtension = Extension.create<{ source?: WorkspaceSuggestionSource }>({
  name: "mentionMenu",

  addOptions() {
    return {
      source: undefined,
    };
  },

  addProseMirrorPlugins() {
    const source = this.options.source;

    return [
      Suggestion<MentionEntry, MentionEntry>({
        editor: this.editor,
        pluginKey: MENTION_PLUGIN_KEY,
        char: "@",
        findSuggestionMatch: (config) => matchBoundaryTrigger("@", config),
        items: async ({ query }) => {
          const q = query.trim().toLowerCase();
          const data = source ? await source.getQuickFind() : { pages: [], members: [] };

          const people: MentionEntry[] = data.members
            .filter(
              (m) =>
                !q ||
                m.email.toLowerCase().includes(q) ||
                (m.name?.toLowerCase().includes(q) ?? false)
            )
            .slice(0, 6)
            .map((m) => ({
              id: `person-${m.userId}`,
              title: m.name ?? m.email,
              subtitle: m.email,
              icon: "👤",
              group: "People",
              kind: "person",
              targetId: m.userId,
            }));

          const pages: MentionEntry[] = data.pages
            .filter((p) => !q || (p.title || "Untitled").toLowerCase().includes(q))
            .slice(0, 6)
            .map((p) => ({
              id: `page-${p.id}`,
              title: p.title || "Untitled",
              icon: p.icon ?? "📄",
              group: "Pages",
              kind: "page",
              targetId: p.id,
            }));

          const dates = buildDateMentionEntries(query);
          return [...people, ...pages, ...dates];
        },
        command: ({ editor, range, props }) => {
          editor
            .chain()
            .focus()
            .deleteRange(range)
            .insertContent([
              {
                type: "mention",
                attrs: {
                  kind: props.kind,
                  id: props.targetId,
                  label: props.title.replace(/\s*\([^)]+\)$/, ""),
                  dateIso: props.dateIso ?? null,
                },
              },
              { type: "text", text: " " },
            ])
            .run();
        },
        render: createSuggestionRenderer<MentionEntry>(
          "mention-menu",
          "No matching people, pages, or dates"
        ),
      }),
    ];
  },
});

/* -------------------------------------------------------------------------- */
/* Wiki Link Menu ([[)                                                        */
/* -------------------------------------------------------------------------- */

interface PageLinkEntry extends SuggestionMenuEntry {
  pageId: string | null;
  pageIcon: string | null;
  createTitle?: string;
}

export const PageLinkMenuExtension = Extension.create<{ source?: WorkspaceSuggestionSource }>({
  name: "pageLinkMenu",

  addOptions() {
    return {
      source: undefined,
    };
  },

  addProseMirrorPlugins() {
    const source = this.options.source;

    return [
      Suggestion<PageLinkEntry, PageLinkEntry>({
        editor: this.editor,
        pluginKey: WIKILINK_PLUGIN_KEY,
        char: "[[",
        allowSpaces: true,
        findSuggestionMatch: matchWikiLinkTrigger,
        items: async ({ query }) => {
          const q = query.trim().toLowerCase();
          const data = source ? await source.getQuickFind() : { pages: [], members: [] };

          const matches: PageLinkEntry[] = data.pages
            .filter((p) => !q || (p.title || "Untitled").toLowerCase().includes(q))
            .slice(0, 8)
            .map((p) => ({
              id: p.id,
              title: p.title || "Untitled",
              icon: p.icon ?? "📄",
              group: "Link to page",
              pageId: p.id,
              pageIcon: p.icon,
            }));

          if (q && source?.createPageFromLink) {
            const exactExists = matches.some((m) => m.title.toLowerCase() === q);
            if (!exactExists) {
              matches.push({
                id: "__create__",
                title: `Create "${query.trim()}"`,
                subtitle: "New subpage link",
                icon: "+",
                group: "Create new page",
                pageId: null,
                pageIcon: "📄",
                createTitle: query.trim(),
              });
            }
          }

          return matches;
        },
        command: ({ editor, range, props }) => {
          if (props.pageId) {
            editor
              .chain()
              .focus()
              .deleteRange(range)
              .insertContent([
                {
                  type: "pageLink",
                  attrs: {
                    pageId: props.pageId,
                    title: props.title,
                    icon: props.pageIcon,
                  },
                },
                { type: "text", text: " " },
              ])
              .run();
            return;
          }

          if (props.createTitle && source?.createPageFromLink) {
            const titleToCreate = props.createTitle;
            editor.chain().focus().deleteRange(range).run();
            void source.createPageFromLink(titleToCreate).then((created) => {
              if (!created) return;
              editor
                .chain()
                .focus()
                .insertContent([
                  {
                    type: "pageLink",
                    attrs: {
                      pageId: created.id,
                      title: created.title,
                      icon: created.icon,
                    },
                  },
                  { type: "text", text: " " },
                ])
                .run();
            });
          }
        },
        render: createSuggestionRenderer<PageLinkEntry>("pagelink-menu", "No matching pages found"),
      }),
    ];
  },
});
