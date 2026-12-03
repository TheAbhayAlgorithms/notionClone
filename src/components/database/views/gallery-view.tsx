"use client";

import * as React from "react";
import Link from "next/link";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatNumberProperty, SELECT_COLORS } from "@/lib/database-properties";
import { resolveRowCoverUrl, type DbViewDTO, type GalleryCardSize } from "@/lib/database-views";
import type { RowQueryClient } from "@/lib/row-query";
import { cn } from "@/lib/utils";
import type { DbPropertyDTO, DbRowDTO } from "@/server/services/databases";

interface GalleryViewProps {
  rowQuery: RowQueryClient;
  view: DbViewDTO;
}

function renderCompactPropertyValue(row: DbRowDTO, prop: DbPropertyDTO): string | null {
  const val = row.properties[prop.id];
  if (!val) return null;
  switch (val.type) {
    case "text":
    case "url":
    case "email":
    case "phone":
      return val.value || null;
    case "number":
      return val.value !== null ? formatNumberProperty(val.value, prop.config) : null;
    case "checkbox":
      return val.value ? "Checked" : "Unchecked";
    case "date":
      return val.value?.start ?? null;
    case "select": {
      const opt = prop.config.options?.find((o) => o.id === val.value);
      return opt?.name ?? null;
    }
    case "multi_select": {
      const names = val.value
        .map((id) => prop.config.options?.find((o) => o.id === id)?.name)
        .filter(Boolean);
      return names.length ? names.join(", ") : null;
    }
    default:
      return null;
  }
}

export function GalleryView({ rowQuery, view }: GalleryViewProps) {
  const { workspaceId, properties, rows, createRow, updateViewConfig } = rowQuery;

  const cardSize: GalleryCardSize = view.config.cardSize ?? "medium";
  const fileProps = properties.filter((p) => p.type === "files");
  const visibleIds = new Set(
    view.config.visiblePropertyIds ??
      properties
        .filter((p) => p.type !== "title")
        .slice(0, 3)
        .map((p) => p.id)
  );
  const visibleProps = properties.filter((p) => p.type !== "title" && visibleIds.has(p.id));

  const gridClass =
    cardSize === "small"
      ? "grid-cols-2 sm:grid-cols-3 md:grid-cols-4"
      : cardSize === "large"
        ? "grid-cols-1 sm:grid-cols-2"
        : "grid-cols-1 sm:grid-cols-2 md:grid-cols-3";

  return (
    <div data-testid="database-gallery-view" className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2">
          <span className="text-muted-foreground">Card size</span>
          <select
            aria-label="Gallery card size"
            value={cardSize}
            onChange={(e) =>
              void updateViewConfig(view.id, { cardSize: e.target.value as GalleryCardSize })
            }
            className="h-7 rounded border border-border bg-background px-2 text-xs"
          >
            <option value="small">Small</option>
            <option value="medium">Medium</option>
            <option value="large">Large</option>
          </select>

          <span className="ml-2 text-muted-foreground">Cover</span>
          <select
            aria-label="Gallery cover source"
            value={view.config.coverPropertyId ?? ""}
            onChange={(e) =>
              void updateViewConfig(view.id, { coverPropertyId: e.target.value || null })
            }
            className="h-7 rounded border border-border bg-background px-2 text-xs"
          >
            <option value="">Auto (Files or Page Cover)</option>
            <option value="__page_cover__">Page cover</option>
            {fileProps.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => void createRow()}
          data-testid="database-add-row"
        >
          <Plus className="h-3.5 w-3.5" />
          New
        </Button>
      </div>

      <div className={cn("grid gap-3", gridClass)}>
        {rows.map((row) => {
          const coverUrl = resolveRowCoverUrl(row, properties, view.config.coverPropertyId);
          const isGradient = coverUrl?.startsWith("linear-gradient(") ?? false;

          return (
            <Link
              key={row.id}
              href={`/w/${workspaceId}/${row.id}`}
              data-testid={`gallery-card-${row.id}`}
              className="group overflow-hidden rounded-lg border border-border bg-background transition-shadow hover:shadow-md"
            >
              <div
                className="h-32 w-full border-b border-border bg-muted/40"
                style={isGradient && coverUrl ? { background: coverUrl } : undefined}
              >
                {coverUrl && !isGradient && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={coverUrl}
                    alt={row.title || "Card cover"}
                    className="h-full w-full object-cover"
                  />
                )}
              </div>

              <div className="space-y-1.5 p-3">
                <div className="truncate text-sm font-medium group-hover:underline">
                  {row.title || "Untitled"}
                </div>
                {visibleProps.map((prop) => {
                  const val = row.properties[prop.id];
                  if (prop.type === "select" && val?.type === "select" && val.value) {
                    const opt = prop.config.options?.find((o) => o.id === val.value);
                    if (!opt) return null;
                    const palette =
                      SELECT_COLORS.find((c) => c.id === opt.color) ?? SELECT_COLORS[0];
                    return (
                      <div key={prop.id}>
                        <span
                          className="inline-block rounded px-1.5 py-0.5 text-[11px] font-medium"
                          style={{ backgroundColor: palette.bg, color: palette.text }}
                        >
                          {opt.name}
                        </span>
                      </div>
                    );
                  }
                  const text = renderCompactPropertyValue(row, prop);
                  if (!text) return null;
                  return (
                    <div key={prop.id} className="truncate text-xs text-muted-foreground">
                      <span className="font-medium">{prop.name}:</span> {text}
                    </div>
                  );
                })}
              </div>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
