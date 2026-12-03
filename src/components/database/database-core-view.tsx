"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowUpRight, Loader2, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PropertyConfigPopover } from "@/components/database/property-config-popover";
import { PropertyValueCell } from "@/components/database/property-value-cell";
import {
  PROPERTY_TYPES,
  SELECT_COLORS,
  type PropertyType,
  type SelectOption,
} from "@/lib/database-properties";
import type { DatabaseDetailDTO } from "@/server/services/databases";

interface DatabaseCoreViewProps {
  workspaceId: string;
  databaseId: string;
  initialDatabase?: DatabaseDetailDTO;
  inline?: boolean;
}

export function DatabaseCoreView({
  workspaceId,
  databaseId,
  initialDatabase,
  inline = false,
}: DatabaseCoreViewProps) {
  const [database, setDatabase] = React.useState<DatabaseDetailDTO | null>(initialDatabase ?? null);
  const [loading, setLoading] = React.useState(!initialDatabase);
  const [addPropOpen, setAddPropOpen] = React.useState(false);
  const [newPropName, setNewPropName] = React.useState("");
  const [newPropType, setNewPropType] = React.useState<PropertyType>("text");
  const [openConfigPropId, setOpenConfigPropId] = React.useState<string | null>(null);
  const [creatingRow, setCreatingRow] = React.useState(false);

  const reloadDatabase = React.useCallback(async () => {
    const res = await fetch(`/api/workspaces/${workspaceId}/databases/${databaseId}`);
    if (res.ok) {
      const data = (await res.json()) as { database: DatabaseDetailDTO };
      setDatabase(data.database);
    }
    setLoading(false);
  }, [workspaceId, databaseId]);

  React.useEffect(() => {
    if (initialDatabase) return;
    let cancelled = false;
    void fetch(`/api/workspaces/${workspaceId}/databases/${databaseId}`)
      .then(async (res) => {
        if (!res.ok || cancelled) return;
        const data = (await res.json()) as { database: DatabaseDetailDTO };
        if (!cancelled) {
          setDatabase(data.database);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [initialDatabase, workspaceId, databaseId]);

  async function handleAddProperty(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = newPropName.trim();
    if (!trimmed) return;

    const res = await fetch(`/api/workspaces/${workspaceId}/databases/${databaseId}/properties`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: trimmed, type: newPropType }),
    });
    if (res.ok) {
      setNewPropName("");
      setAddPropOpen(false);
      await reloadDatabase();
    }
  }

  async function handleAddRow() {
    setCreatingRow(true);
    try {
      const res = await fetch(`/api/workspaces/${workspaceId}/databases/${databaseId}/rows`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: "Untitled" }),
      });
      if (res.ok) {
        await reloadDatabase();
      }
    } finally {
      setCreatingRow(false);
    }
  }

  async function handleUpdateRowProperty(rowId: string, propertyId: string, nextValue: unknown) {
    const res = await fetch(
      `/api/workspaces/${workspaceId}/databases/${databaseId}/rows/${rowId}`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ propertyId, value: nextValue }),
      }
    );
    if (res.ok) {
      await reloadDatabase();
    }
  }

  async function handleDeleteRow(rowId: string) {
    const res = await fetch(
      `/api/workspaces/${workspaceId}/databases/${databaseId}/rows/${rowId}`,
      { method: "DELETE" }
    );
    if (res.ok) {
      await reloadDatabase();
    }
  }

  async function handleCreateSelectOption(
    propertyId: string,
    name: string
  ): Promise<SelectOption | null> {
    const prop = database?.properties.find((p) => p.id === propertyId);
    if (!prop) return null;
    const existing = prop.config.options ?? [];
    const color = SELECT_COLORS[existing.length % SELECT_COLORS.length]?.id ?? "gray";
    const created: SelectOption = { id: crypto.randomUUID(), name, color };
    const nextOptions = [...existing, created];

    const res = await fetch(
      `/api/workspaces/${workspaceId}/databases/${databaseId}/properties/${propertyId}`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ config: { ...prop.config, options: nextOptions } }),
      }
    );
    if (!res.ok) return null;
    await reloadDatabase();
    return created;
  }

  if (loading || !database) {
    return (
      <div className="flex items-center gap-2 py-4 text-xs text-muted-foreground">
        <Loader2 className="h-3.5 w-3.5 animate-spin" />
        Loading database...
      </div>
    );
  }

  return (
    <div
      data-testid={inline ? `inline-database-${databaseId}` : `full-database-${databaseId}`}
      className={
        inline
          ? "my-3 rounded-lg border border-border bg-background p-4 space-y-4"
          : "mx-auto max-w-4xl space-y-6"
      }
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className={inline ? "text-lg" : "text-2xl"}>{database.icon ?? "🗃️"}</span>
          {inline ? (
            <Link
              href={`/w/${workspaceId}/${database.id}`}
              className="text-base font-semibold hover:underline"
            >
              {database.title}
            </Link>
          ) : (
            <h1 className="text-3xl font-bold tracking-tight" data-testid="database-title">
              {database.title}
            </h1>
          )}
        </div>

        <div className="relative flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setAddPropOpen((prev) => !prev)}
            data-testid="database-add-property-button"
          >
            <Plus className="h-3.5 w-3.5" />
            Add property
          </Button>

          {addPropOpen && (
            <form
              onSubmit={handleAddProperty}
              data-testid="add-property-form"
              className="absolute right-0 top-full z-40 mt-1 w-64 rounded-lg border border-border bg-background p-3 shadow-xl space-y-2.5"
            >
              <Input
                value={newPropName}
                onChange={(e) => setNewPropName(e.target.value)}
                placeholder="Property name"
                required
                autoFocus
                data-testid="new-property-name-input"
                className="h-8 text-xs"
              />
              <select
                aria-label="Property type"
                value={newPropType}
                onChange={(e) => setNewPropType(e.target.value as PropertyType)}
                data-testid="new-property-type-select"
                className="h-8 w-full rounded-md border border-border bg-background px-2 text-xs"
              >
                {PROPERTY_TYPES.filter((t) => t !== "title").map((t) => (
                  <option key={t} value={t}>
                    {t.replace(/_/g, " ")}
                  </option>
                ))}
              </select>
              <div className="flex justify-end gap-1.5">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setAddPropOpen(false)}
                >
                  Cancel
                </Button>
                <Button type="submit" size="sm" data-testid="new-property-submit">
                  Add
                </Button>
              </div>
            </form>
          )}
        </div>
      </div>

      {/* Property Schema Pills */}
      <div className="flex flex-wrap gap-1.5">
        {database.properties.map((prop) => (
          <div key={prop.id} className="relative">
            <button
              type="button"
              onClick={() => setOpenConfigPropId((prev) => (prev === prop.id ? null : prop.id))}
              data-testid={`property-pill-${prop.name}`}
              className="inline-flex items-center gap-1.5 rounded-md border border-border bg-muted/40 px-2.5 py-1 text-xs font-medium hover:bg-accent cursor-pointer"
            >
              <span>{prop.name}</span>
              <span className="text-[10px] text-muted-foreground">
                ({prop.type.replace(/_/g, " ")})
              </span>
            </button>

            {openConfigPropId === prop.id && (
              <PropertyConfigPopover
                workspaceId={workspaceId}
                databaseId={databaseId}
                property={prop}
                onClose={() => setOpenConfigPropId(null)}
                onUpdated={reloadDatabase}
              />
            )}
          </div>
        ))}
      </div>

      {/* Minimal Raw List of Rows (Views come in M7) */}
      <div
        data-testid="database-raw-list"
        className="divide-y divide-border rounded-lg border border-border"
      >
        {database.rows.length === 0 ? (
          <div className="p-6 text-center text-xs text-muted-foreground">
            No rows yet. Click &ldquo;New row&rdquo; to add one.
          </div>
        ) : (
          database.rows.map((row) => (
            <div key={row.id} data-testid={`database-row-${row.id}`} className="space-y-3 p-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-medium">{row.title || "Untitled"}</span>
                  <Link
                    href={`/w/${workspaceId}/${row.id}`}
                    data-testid={`open-row-${row.id}`}
                    className="inline-flex items-center gap-1 rounded border border-border px-2 py-0.5 text-[11px] text-muted-foreground hover:bg-accent hover:text-foreground"
                  >
                    Open
                    <ArrowUpRight className="h-3 w-3" />
                  </Link>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label="Delete row"
                  onClick={() => void handleDeleteRow(row.id)}
                >
                  <Trash2 className="h-3.5 w-3.5 text-muted-foreground hover:text-red-500" />
                </Button>
              </div>

              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {database.properties.map((prop) => {
                  const val = row.properties[prop.id];
                  if (!val) return null;
                  return (
                    <div key={prop.id} className="space-y-1">
                      <div className="text-[11px] font-medium text-muted-foreground">
                        {prop.name}
                      </div>
                      <PropertyValueCell
                        property={prop}
                        value={val}
                        members={database.members}
                        workspaceId={workspaceId}
                        rowId={row.id}
                        onChange={(nextVal) =>
                          void handleUpdateRowProperty(row.id, prop.id, nextVal)
                        }
                        onCreateSelectOption={handleCreateSelectOption}
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          ))
        )}
      </div>

      <div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={creatingRow}
          onClick={() => void handleAddRow()}
          data-testid="database-add-row"
        >
          {creatingRow ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Plus className="h-3.5 w-3.5" />
          )}
          New row
        </Button>
      </div>
    </div>
  );
}
