"use client";

import * as React from "react";
import Link from "next/link";
import { Plus, SlidersHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatNumberProperty, SELECT_COLORS } from "@/lib/database-properties";
import type { DbViewDTO } from "@/lib/database-views";
import type { RowQueryClient } from "@/lib/row-query";

interface ListViewProps {
  rowQuery: RowQueryClient;
  view: DbViewDTO;
}

export function ListView({ rowQuery, view }: ListViewProps) {
  const { workspaceId, properties, rows, createRow, updateViewConfig } = rowQuery;
  const [propsOpen, setPropsOpen] = React.useState(false);

  const visibleIds = new Set(
    view.config.visiblePropertyIds ??
      properties
        .filter((p) => p.type !== "title")
        .slice(0, 3)
        .map((p) => p.id)
  );
  const visibleProps = properties.filter((p) => p.type !== "title" && visibleIds.has(p.id));

  function toggleProp(propId: string) {
    const next = new Set(visibleIds);
    if (next.has(propId)) next.delete(propId);
    else next.add(propId);
    void updateViewConfig(view.id, { visiblePropertyIds: Array.from(next) });
  }

  return (
    <div data-testid="database-list-view" className="space-y-2">
      <div className="flex items-center justify-end gap-2">
        <div className="relative">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setPropsOpen((prev) => !prev)}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            Properties
          </Button>
          {propsOpen && (
            <div className="absolute right-0 top-full z-40 mt-1 w-48 rounded-lg border border-border bg-background p-2 shadow-xl space-y-1">
              {properties
                .filter((p) => p.type !== "title")
                .map((prop) => (
                  <button
                    key={prop.id}
                    type="button"
                    onClick={() => toggleProp(prop.id)}
                    className="flex w-full items-center justify-between rounded px-2 py-1 text-xs hover:bg-accent cursor-pointer"
                  >
                    <span>{prop.name}</span>
                    <span className="text-muted-foreground">
                      {visibleIds.has(prop.id) ? "Shown" : "Hidden"}
                    </span>
                  </button>
                ))}
            </div>
          )}
        </div>
      </div>

      <div className="divide-y divide-border rounded-lg border border-border">
        {rows.length === 0 ? (
          <div className="p-4 text-center text-xs text-muted-foreground">No rows yet.</div>
        ) : (
          rows.map((row) => (
            <Link
              key={row.id}
              href={`/w/${workspaceId}/${row.id}`}
              data-testid={`list-row-${row.id}`}
              className="flex items-center justify-between gap-3 px-3 py-2 text-sm hover:bg-accent/40"
            >
              <div className="flex min-w-0 items-center gap-2">
                <span>{row.icon ?? "📄"}</span>
                <span className="truncate font-medium">{row.title || "Untitled"}</span>
              </div>

              <div className="flex shrink-0 items-center gap-2 text-xs text-muted-foreground">
                {visibleProps.map((prop) => {
                  const val = row.properties[prop.id];
                  if (!val) return null;
                  if (val.type === "select" && val.value) {
                    const opt = prop.config.options?.find((o) => o.id === val.value);
                    if (!opt) return null;
                    const palette =
                      SELECT_COLORS.find((c) => c.id === opt.color) ?? SELECT_COLORS[0];
                    return (
                      <span
                        key={prop.id}
                        className="rounded px-1.5 py-0.5 text-[11px] font-medium"
                        style={{ backgroundColor: palette.bg, color: palette.text }}
                      >
                        {opt.name}
                      </span>
                    );
                  }
                  if (val.type === "number" && val.value !== null) {
                    return (
                      <span key={prop.id}>{formatNumberProperty(val.value, prop.config)}</span>
                    );
                  }
                  if (val.type === "date" && val.value?.start) {
                    return <span key={prop.id}>{val.value.start}</span>;
                  }
                  if (val.type === "checkbox") {
                    return <span key={prop.id}>{val.value ? "☑" : "☐"}</span>;
                  }
                  if (
                    (val.type === "text" ||
                      val.type === "url" ||
                      val.type === "email" ||
                      val.type === "phone") &&
                    val.value
                  ) {
                    return (
                      <span key={prop.id} className="max-w-32 truncate">
                        {val.value}
                      </span>
                    );
                  }
                  return null;
                })}
              </div>
            </Link>
          ))
        )}
      </div>

      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={() => void createRow()}
        data-testid="database-add-row"
      >
        <Plus className="h-3.5 w-3.5" />
        New
      </Button>
    </div>
  );
}
