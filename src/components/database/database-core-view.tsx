"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { Loader2, Plus } from "lucide-react";
import { DatabaseTemplatesMenu } from "@/components/database/database-templates-menu";
import { PropertyConfigPopover } from "@/components/database/property-config-popover";
import { TableView } from "@/components/database/views/table-view";
import { ViewTabs } from "@/components/database/views/view-tabs";
import { ViewQueryToolbar } from "@/components/database/views/view-query-toolbar";

const BoardView = dynamic(() =>
  import("@/components/database/views/board-view").then((m) => m.BoardView)
);
const CalendarView = dynamic(() =>
  import("@/components/database/views/calendar-view").then((m) => m.CalendarView)
);
const GalleryView = dynamic(() =>
  import("@/components/database/views/gallery-view").then((m) => m.GalleryView)
);
const ListView = dynamic(() =>
  import("@/components/database/views/list-view").then((m) => m.ListView)
);
const TimelineView = dynamic(() =>
  import("@/components/database/views/timeline-view").then((m) => m.TimelineView)
);
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PROPERTY_TYPES, type PropertyType } from "@/lib/database-properties";
import { useRowQuery } from "@/lib/row-query";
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
  const rowQuery = useRowQuery(workspaceId, databaseId, initialDatabase);
  const { database, loading, properties, activeView, addProperty, reloadDatabase } = rowQuery;

  const [addPropOpen, setAddPropOpen] = React.useState(false);
  const [newPropName, setNewPropName] = React.useState("");
  const [newPropType, setNewPropType] = React.useState<PropertyType>("text");
  const [openConfigPropId, setOpenConfigPropId] = React.useState<string | null>(null);

  async function handleAddProperty(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = newPropName.trim();
    if (!trimmed) return;
    await addProperty(trimmed, newPropType);
    setNewPropName("");
    setAddPropOpen(false);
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
          : "mx-auto max-w-6xl space-y-5"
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
          <DatabaseTemplatesMenu rowQuery={rowQuery} />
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
          <a
            href={`/api/workspaces/${workspaceId}/databases/${databaseId}/export?format=csv`}
            data-testid="export-database-csv"
            className="inline-flex h-8 items-center rounded-md border border-border px-2.5 text-xs font-medium hover:bg-accent"
          >
            Export CSV
          </a>
          <a
            href={`/api/workspaces/${workspaceId}/databases/${databaseId}/export?format=json`}
            data-testid="export-database-json"
            className="inline-flex h-8 items-center rounded-md border border-border px-2.5 text-xs font-medium hover:bg-accent"
          >
            Export JSON
          </a>
        </div>
      </div>

      {/* Property Schema Pills */}
      <div className="flex flex-wrap gap-1.5">
        {properties.map((prop) => (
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
                allProperties={properties}
                sampleRow={rowQuery.rows[0]}
                onClose={() => setOpenConfigPropId(null)}
                onUpdated={reloadDatabase}
              />
            )}
          </div>
        ))}
      </div>

      {/* View Tabs */}
      <ViewTabs rowQuery={rowQuery} />

      {/* Filter, Sort, Group & Search Toolbar */}
      {activeView && <ViewQueryToolbar key={activeView.id} rowQuery={rowQuery} view={activeView} />}

      {/* Active View */}
      {activeView?.type === "table" && <TableView rowQuery={rowQuery} view={activeView} />}
      {activeView?.type === "board" && <BoardView rowQuery={rowQuery} view={activeView} />}
      {activeView?.type === "calendar" && <CalendarView rowQuery={rowQuery} view={activeView} />}
      {activeView?.type === "gallery" && <GalleryView rowQuery={rowQuery} view={activeView} />}
      {activeView?.type === "list" && <ListView rowQuery={rowQuery} view={activeView} />}
      {activeView?.type === "timeline" && <TimelineView rowQuery={rowQuery} view={activeView} />}
    </div>
  );
}
