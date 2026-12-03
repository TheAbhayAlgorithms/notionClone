"use client";

import * as React from "react";
import { ChevronDown, Plus, Repeat, Star, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { REPEAT_INTERVALS, type RepeatInterval, type TemplateDTO } from "@/lib/templates";
import type { RowQueryClient } from "@/lib/row-query";

interface DatabaseTemplatesMenuProps {
  rowQuery: RowQueryClient;
}

export function DatabaseTemplatesMenu({ rowQuery }: DatabaseTemplatesMenuProps) {
  const { workspaceId, databaseId, createRow, reloadDatabase } = rowQuery;
  const [open, setOpen] = React.useState(false);
  const [templates, setTemplates] = React.useState<TemplateDTO[]>([]);
  const [newName, setNewName] = React.useState("");
  const [newRepeat, setNewRepeat] = React.useState<RepeatInterval>("none");

  const loadTemplates = React.useCallback(async () => {
    const res = await fetch(
      `/api/workspaces/${workspaceId}/templates?kind=database_row&databaseId=${databaseId}`
    );
    if (res.ok) {
      const data = (await res.json()) as { templates: TemplateDTO[] };
      setTemplates(data.templates);
    }
  }, [workspaceId, databaseId]);

  React.useEffect(() => {
    let cancelled = false;
    void fetch(
      `/api/workspaces/${workspaceId}/templates?kind=database_row&databaseId=${databaseId}`
    ).then(async (res) => {
      if (!res.ok || cancelled) return;
      const data = (await res.json()) as { templates: TemplateDTO[] };
      if (!cancelled) setTemplates(data.templates);
    });
    return () => {
      cancelled = true;
    };
  }, [workspaceId, databaseId]);

  const defaultTemplate = templates.find((t) => t.isDefault) ?? null;

  async function handleInstantiate(templateId: string) {
    const res = await fetch(`/api/workspaces/${workspaceId}/templates/instantiate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ templateId, databaseId }),
    });
    if (res.ok) {
      setOpen(false);
      await reloadDatabase();
    }
  }

  async function handleNewClick() {
    if (defaultTemplate) {
      await handleInstantiate(defaultTemplate.id);
    } else {
      await createRow();
    }
  }

  async function handleCreateTemplate(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed) return;
    const res = await fetch(`/api/workspaces/${workspaceId}/templates`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: "database_row",
        databaseId,
        name: trimmed,
        repeatInterval: newRepeat,
      }),
    });
    if (res.ok) {
      setNewName("");
      setNewRepeat("none");
      await loadTemplates();
    }
  }

  async function handleSetDefault(templateId: string, isDefault: boolean) {
    const res = await fetch(`/api/workspaces/${workspaceId}/templates/${templateId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isDefault }),
    });
    if (res.ok) await loadTemplates();
  }

  async function handleRepeatChange(templateId: string, repeatInterval: RepeatInterval) {
    const res = await fetch(`/api/workspaces/${workspaceId}/templates/${templateId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ repeatInterval }),
    });
    if (res.ok) await loadTemplates();
  }

  async function handleDelete(templateId: string) {
    const res = await fetch(`/api/workspaces/${workspaceId}/templates/${templateId}`, {
      method: "DELETE",
    });
    if (res.ok) await loadTemplates();
  }

  return (
    <div className="relative flex items-center">
      <Button
        type="button"
        size="sm"
        onClick={() => void handleNewClick()}
        data-testid="database-new-row-primary"
        className="rounded-r-none"
      >
        <Plus className="h-3.5 w-3.5" />
        New
      </Button>
      <Button
        type="button"
        size="sm"
        aria-label="Row templates menu"
        onClick={() => setOpen((prev) => !prev)}
        data-testid="database-templates-dropdown"
        className="rounded-l-none border-l border-background/20 px-1.5"
      >
        <ChevronDown className="h-3.5 w-3.5" />
      </Button>

      {open && (
        <div
          data-testid="database-templates-popover"
          className="absolute right-0 top-full z-40 mt-1 w-72 rounded-lg border border-border bg-background p-3 shadow-xl space-y-3"
        >
          <div className="text-xs font-semibold">Row templates</div>

          {templates.length === 0 ? (
            <p className="text-[11px] text-muted-foreground">No row templates yet.</p>
          ) : (
            <div className="space-y-1.5 max-h-52 overflow-y-auto">
              {templates.map((tpl) => (
                <div
                  key={tpl.id}
                  data-testid={`db-template-item-${tpl.id}`}
                  className="rounded border border-border p-2 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-1">
                    <button
                      type="button"
                      onClick={() => void handleInstantiate(tpl.id)}
                      data-testid={`db-template-use-${tpl.id}`}
                      className="flex-1 truncate text-left text-xs font-medium hover:underline cursor-pointer"
                    >
                      {tpl.icon ?? "📄"} {tpl.name}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleSetDefault(tpl.id, !tpl.isDefault)}
                      title={tpl.isDefault ? "Default template" : "Set as default"}
                      data-testid={`db-template-default-${tpl.id}`}
                      className="rounded p-1 hover:bg-accent cursor-pointer"
                    >
                      <Star
                        className={`h-3 w-3 ${
                          tpl.isDefault ? "fill-amber-400 text-amber-400" : "text-muted-foreground"
                        }`}
                      />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDelete(tpl.id)}
                      aria-label={`Delete template ${tpl.name}`}
                      className="rounded p-1 text-muted-foreground hover:bg-accent hover:text-destructive cursor-pointer"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>

                  <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                    <Repeat className="h-3 w-3" />
                    <select
                      aria-label={`Repeat interval for ${tpl.name}`}
                      value={tpl.repeatInterval}
                      onChange={(e) =>
                        void handleRepeatChange(tpl.id, e.target.value as RepeatInterval)
                      }
                      className="h-6 rounded border border-border bg-background px-1 text-[11px]"
                    >
                      {REPEAT_INTERVALS.map((ri) => (
                        <option key={ri} value={ri}>
                          Repeat: {ri}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              ))}
            </div>
          )}

          <form onSubmit={handleCreateTemplate} className="space-y-1.5 border-t border-border pt-2">
            <Input
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="New template (e.g. Standup {{today}})"
              className="h-7 text-xs"
              data-testid="db-template-name-input"
            />
            <div className="flex items-center gap-1.5">
              <select
                aria-label="New template repeat"
                value={newRepeat}
                onChange={(e) => setNewRepeat(e.target.value as RepeatInterval)}
                className="h-7 flex-1 rounded border border-border bg-background px-1.5 text-xs"
                data-testid="db-template-repeat-select"
              >
                {REPEAT_INTERVALS.map((ri) => (
                  <option key={ri} value={ri}>
                    Repeat: {ri}
                  </option>
                ))}
              </select>
              <Button type="submit" size="sm" data-testid="db-template-create-submit">
                Save
              </Button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
