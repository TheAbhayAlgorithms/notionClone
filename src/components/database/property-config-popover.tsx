"use client";

import * as React from "react";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  PROPERTY_TYPES,
  SELECT_COLORS,
  type NumberFormat,
  type PropertyType,
  type SelectColorId,
  type SelectOption,
} from "@/lib/database-properties";
import type { DbPropertyDTO } from "@/server/services/databases";

interface PropertyConfigPopoverProps {
  workspaceId: string;
  databaseId: string;
  property: DbPropertyDTO;
  onClose: () => void;
  onUpdated: () => Promise<void>;
}

export function PropertyConfigPopover({
  workspaceId,
  databaseId,
  property,
  onClose,
  onUpdated,
}: PropertyConfigPopoverProps) {
  const [name, setName] = React.useState(property.name);
  const [selectedType, setSelectedType] = React.useState<PropertyType>(property.type);
  const [lossyPreview, setLossyPreview] = React.useState<{
    newType: PropertyType;
    lossyCount: number;
    nonEmptyRows: number;
  } | null>(null);
  const [options, setOptions] = React.useState<SelectOption[]>(property.config.options ?? []);
  const [newOptionName, setNewOptionName] = React.useState("");

  async function saveName() {
    const trimmed = name.trim();
    if (!trimmed || trimmed === property.name) return;
    await fetch(
      `/api/workspaces/${workspaceId}/databases/${databaseId}/properties/${property.id}`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: trimmed }),
      }
    );
    await onUpdated();
  }

  async function handleTypeSelect(nextType: PropertyType) {
    setSelectedType(nextType);
    if (nextType === property.type) {
      setLossyPreview(null);
      return;
    }

    const res = await fetch(
      `/api/workspaces/${workspaceId}/databases/${databaseId}/properties/${property.id}/change-type`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ newType: nextType, preview: true }),
      }
    );
    if (res.ok) {
      const data = (await res.json()) as { lossyCount: number; nonEmptyRows: number };
      if (data.lossyCount > 0) {
        setLossyPreview({
          newType: nextType,
          lossyCount: data.lossyCount,
          nonEmptyRows: data.nonEmptyRows,
        });
        return;
      }
    }
    await applyTypeChange(nextType);
  }

  async function applyTypeChange(nextType: PropertyType) {
    await fetch(
      `/api/workspaces/${workspaceId}/databases/${databaseId}/properties/${property.id}/change-type`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ newType: nextType, preview: false }),
      }
    );
    setLossyPreview(null);
    await onUpdated();
    onClose();
  }

  async function saveOptions(nextOptions: SelectOption[]) {
    setOptions(nextOptions);
    await fetch(
      `/api/workspaces/${workspaceId}/databases/${databaseId}/properties/${property.id}`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ config: { ...property.config, options: nextOptions } }),
      }
    );
    await onUpdated();
  }

  async function handleNumberFormat(format: NumberFormat) {
    await fetch(
      `/api/workspaces/${workspaceId}/databases/${databaseId}/properties/${property.id}`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ config: { ...property.config, format } }),
      }
    );
    await onUpdated();
  }

  async function handleDelete() {
    await fetch(
      `/api/workspaces/${workspaceId}/databases/${databaseId}/properties/${property.id}`,
      { method: "DELETE" }
    );
    await onUpdated();
    onClose();
  }

  const isSelectType = property.type === "select" || property.type === "multi_select";

  return (
    <div
      data-testid={`property-config-${property.id}`}
      className="absolute left-0 top-full z-50 mt-1 w-72 rounded-lg border border-border bg-background p-3 shadow-xl space-y-3"
    >
      <div className="space-y-1">
        <label className="text-[11px] font-medium text-muted-foreground">Name</label>
        <div className="flex gap-1">
          <Input
            value={name}
            onChange={(e) => setName(e.target.value)}
            onBlur={() => void saveName()}
            onKeyDown={(e) => {
              if (e.key === "Enter") void saveName();
            }}
            className="h-7 text-xs"
          />
        </div>
      </div>

      {property.type !== "title" && (
        <div className="space-y-1">
          <label className="text-[11px] font-medium text-muted-foreground">Type</label>
          <select
            value={selectedType}
            onChange={(e) => void handleTypeSelect(e.target.value as PropertyType)}
            data-testid={`property-type-select-${property.id}`}
            className="h-7 w-full rounded-md border border-border bg-background px-2 text-xs"
          >
            {PROPERTY_TYPES.filter((t) => t !== "title").map((t) => (
              <option key={t} value={t}>
                {t.replace(/_/g, " ")}
              </option>
            ))}
          </select>

          {lossyPreview && (
            <div className="rounded border border-amber-500/40 bg-amber-500/10 p-2 text-xs space-y-1.5">
              <p>
                Converting to <strong>{lossyPreview.newType}</strong> will clear{" "}
                <strong>{lossyPreview.lossyCount}</strong> of {lossyPreview.nonEmptyRows} non-empty
                values.
              </p>
              <div className="flex gap-1.5">
                <Button
                  type="button"
                  size="sm"
                  onClick={() => void applyTypeChange(lossyPreview.newType)}
                >
                  Confirm
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    setSelectedType(property.type);
                    setLossyPreview(null);
                  }}
                >
                  Cancel
                </Button>
              </div>
            </div>
          )}
        </div>
      )}

      {property.type === "number" && (
        <div className="space-y-1">
          <label className="text-[11px] font-medium text-muted-foreground">Number format</label>
          <select
            value={property.config.format ?? "number"}
            onChange={(e) => void handleNumberFormat(e.target.value as NumberFormat)}
            className="h-7 w-full rounded-md border border-border bg-background px-2 text-xs"
          >
            <option value="number">Number</option>
            <option value="percent">Percent (%)</option>
            <option value="currency">Currency (USD)</option>
          </select>
        </div>
      )}

      {isSelectType && (
        <div className="space-y-1.5 border-t border-border pt-2">
          <div className="text-[11px] font-medium text-muted-foreground">Options</div>
          <div className="max-h-36 space-y-1 overflow-y-auto">
            {options.map((opt, idx) => (
              <div key={opt.id} className="flex items-center gap-1">
                <Input
                  value={opt.name}
                  onChange={(e) => {
                    const next = options.map((o) =>
                      o.id === opt.id ? { ...o, name: e.target.value } : o
                    );
                    setOptions(next);
                  }}
                  onBlur={() => void saveOptions(options)}
                  className="h-6 flex-1 text-xs"
                />
                <select
                  aria-label="Option color"
                  value={opt.color}
                  onChange={(e) => {
                    const next = options.map((o) =>
                      o.id === opt.id ? { ...o, color: e.target.value as SelectColorId } : o
                    );
                    void saveOptions(next);
                  }}
                  className="h-6 rounded border border-border bg-background text-[11px]"
                >
                  {SELECT_COLORS.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={idx === 0}
                  onClick={() => {
                    if (idx === 0) return;
                    const next = [...options];
                    const [moved] = next.splice(idx, 1);
                    next.splice(idx - 1, 0, moved!);
                    void saveOptions(next);
                  }}
                  className="p-0.5 text-muted-foreground disabled:opacity-30 cursor-pointer"
                >
                  <ArrowUp className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  disabled={idx === options.length - 1}
                  onClick={() => {
                    if (idx === options.length - 1) return;
                    const next = [...options];
                    const [moved] = next.splice(idx, 1);
                    next.splice(idx + 1, 0, moved!);
                    void saveOptions(next);
                  }}
                  className="p-0.5 text-muted-foreground disabled:opacity-30 cursor-pointer"
                >
                  <ArrowDown className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  onClick={() => void saveOptions(options.filter((o) => o.id !== opt.id))}
                  className="p-0.5 text-red-500 cursor-pointer"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            ))}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              const trimmed = newOptionName.trim();
              if (!trimmed) return;
              const color = SELECT_COLORS[options.length % SELECT_COLORS.length]?.id ?? "gray";
              const next: SelectOption[] = [
                ...options,
                { id: crypto.randomUUID(), name: trimmed, color },
              ];
              setNewOptionName("");
              void saveOptions(next);
            }}
            className="flex gap-1"
          >
            <Input
              value={newOptionName}
              onChange={(e) => setNewOptionName(e.target.value)}
              placeholder="New option..."
              className="h-7 text-xs"
            />
            <Button type="submit" size="icon" className="h-7 w-7">
              <Plus className="h-3.5 w-3.5" />
            </Button>
          </form>
        </div>
      )}

      {property.type !== "title" && (
        <div className="border-t border-border pt-2">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => void handleDelete()}
            className="w-full justify-start text-xs text-red-600 hover:bg-red-500/10"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Delete property
          </Button>
        </div>
      )}
    </div>
  );
}
