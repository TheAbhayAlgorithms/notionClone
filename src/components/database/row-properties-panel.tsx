"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { PropertyValueCell } from "@/components/database/property-value-cell";
import { SELECT_COLORS, type SelectOption } from "@/lib/database-properties";
import type { DatabaseDetailDTO } from "@/server/services/databases";

interface RowPropertiesPanelProps {
  workspaceId: string;
  rowId: string;
  initialDatabase: DatabaseDetailDTO;
}

export function RowPropertiesPanel({
  workspaceId,
  rowId,
  initialDatabase,
}: RowPropertiesPanelProps) {
  const [database, setDatabase] = React.useState<DatabaseDetailDTO>(initialDatabase);

  const row = database.rows.find((r) => r.id === rowId);
  if (!row) return null;

  async function reload() {
    const res = await fetch(`/api/workspaces/${workspaceId}/databases/${database.id}`);
    if (res.ok) {
      const data = (await res.json()) as { database: DatabaseDetailDTO };
      setDatabase(data.database);
    }
  }

  async function handlePropertyChange(propertyId: string, nextValue: unknown) {
    const res = await fetch(
      `/api/workspaces/${workspaceId}/databases/${database.id}/rows/${rowId}`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ propertyId, value: nextValue }),
      }
    );
    if (res.ok) {
      await reload();
    }
  }

  async function handleCreateSelectOption(
    propertyId: string,
    name: string
  ): Promise<SelectOption | null> {
    const prop = database.properties.find((p) => p.id === propertyId);
    if (!prop) return null;
    const existing = prop.config.options ?? [];
    const color = SELECT_COLORS[existing.length % SELECT_COLORS.length]?.id ?? "gray";
    const created: SelectOption = { id: crypto.randomUUID(), name, color };
    const res = await fetch(
      `/api/workspaces/${workspaceId}/databases/${database.id}/properties/${propertyId}`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ config: { ...prop.config, options: [...existing, created] } }),
      }
    );
    if (!res.ok) return null;
    await reload();
    return created;
  }

  const nonTitleProperties = database.properties.filter((p) => p.type !== "title");

  return (
    <div
      data-testid="row-properties-panel"
      className="rounded-lg border border-border bg-muted/20 p-4 space-y-3"
    >
      <div className="flex items-center justify-between border-b border-border/60 pb-2">
        <Link
          href={`/w/${workspaceId}/${database.id}`}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>{database.icon ?? "🗃️"}</span>
          <span>{database.title}</span>
        </Link>
        <span className="text-[11px] text-muted-foreground">Database Row</span>
      </div>

      {nonTitleProperties.length === 0 ? (
        <p className="text-xs text-muted-foreground">
          No extra properties yet. Add properties in the parent database.
        </p>
      ) : (
        <div className="space-y-2">
          {nonTitleProperties.map((prop) => {
            const val = row.properties[prop.id];
            if (!val) return null;
            return (
              <div
                key={prop.id}
                className="grid grid-cols-1 items-center gap-2 sm:grid-cols-[160px_1fr]"
              >
                <div className="text-xs font-medium text-muted-foreground">{prop.name}</div>
                <div>
                  <PropertyValueCell
                    property={prop}
                    value={val}
                    members={database.members}
                    workspaceId={workspaceId}
                    rowId={rowId}
                    onChange={(nextVal) => void handlePropertyChange(prop.id, nextVal)}
                    onCreateSelectOption={handleCreateSelectOption}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
