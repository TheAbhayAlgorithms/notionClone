"use client";

import * as React from "react";
import Link from "next/link";
import { flexRender } from "@tanstack/react-table/flex-render";
import {
  getCoreRowModel,
  legacyCreateColumnHelper,
  useLegacyTable,
} from "@tanstack/react-table/legacy";
import { useVirtualizer } from "@tanstack/react-virtual";
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  EyeOff,
  Plus,
  SlidersHorizontal,
  Trash2,
} from "lucide-react";
import { PropertyValueCell } from "@/components/database/property-value-cell";
import { Button } from "@/components/ui/button";
import {
  AGGREGATE_FUNCTIONS,
  computePropertyAggregate,
  type AggregateFn,
} from "@/lib/database-filters";
import { groupRowsByProperty, type DbViewDTO } from "@/lib/database-views";
import type { RowQueryClient } from "@/lib/row-query";
import type { DbPropertyDTO, DbRowDTO } from "@/server/services/databases";

const columnHelper = legacyCreateColumnHelper<DbRowDTO>();

interface TableViewProps {
  rowQuery: RowQueryClient;
  view: DbViewDTO;
}

export function TableView({ rowQuery, view }: TableViewProps) {
  const {
    workspaceId,
    properties,
    rows,
    members,
    relatedPages,
    createRow,
    updateRowProperty,
    setRowRelations,
    deleteRow,
    reorderProperty,
    createSelectOption,
    updateViewConfig,
  } = rowQuery;

  const [columnsMenuOpen, setColumnsMenuOpen] = React.useState(false);
  const scrollContainerRef = React.useRef<HTMLDivElement>(null);

  const visiblePropertyIds = React.useMemo(() => {
    if (view.config.visiblePropertyIds && view.config.visiblePropertyIds.length > 0) {
      return new Set(view.config.visiblePropertyIds);
    }
    return new Set(properties.map((p) => p.id));
  }, [view.config.visiblePropertyIds, properties]);

  const visibleProperties = React.useMemo(
    () => properties.filter((p) => p.type === "title" || visiblePropertyIds.has(p.id)),
    [properties, visiblePropertyIds]
  );

  const columnWidths = view.config.columnWidths ?? {};

  const columns = React.useMemo(() => {
    return visibleProperties.map((prop) =>
      columnHelper.accessor((row): unknown => row.properties[prop.id], {
        id: prop.id,
        header: prop.name,
        size: columnWidths[prop.id] ?? (prop.type === "title" ? 220 : 170),
        cell: (info) => {
          const row = info.row.original;
          const val = row.properties[prop.id];
          if (!val) return null;
          return (
            <PropertyValueCell
              property={prop}
              value={val}
              members={members}
              relatedPages={relatedPages}
              workspaceId={workspaceId}
              rowId={row.id}
              onChange={(nextVal) => void updateRowProperty(row.id, prop.id, nextVal)}
              onChangeRelations={(nextIds) => void setRowRelations(row.id, prop.id, nextIds)}
              onCreateSelectOption={createSelectOption}
            />
          );
        },
      })
    );
  }, [
    visibleProperties,
    columnWidths,
    members,
    relatedPages,
    workspaceId,
    updateRowProperty,
    setRowRelations,
    createSelectOption,
  ]);

  const table = useLegacyTable({
    data: rows,
    columns,
    getCoreRowModel: getCoreRowModel(),
  });

  const tableRows = table.getRowModel().rows;

  const rowVirtualizer = useVirtualizer({
    count: tableRows.length,
    getScrollElement: () => scrollContainerRef.current,
    estimateSize: () => 44,
    overscan: 10,
  });

  function startColumnResize(propId: string, startWidth: number, e: React.MouseEvent) {
    e.preventDefault();
    const startX = e.clientX;
    let latestWidth = startWidth;

    function onMove(moveEvent: MouseEvent) {
      latestWidth = Math.max(90, Math.min(600, startWidth + (moveEvent.clientX - startX)));
    }

    function onUp() {
      document.removeEventListener("mousemove", onMove);
      document.removeEventListener("mouseup", onUp);
      void updateViewConfig(view.id, {
        columnWidths: { ...columnWidths, [propId]: latestWidth },
      });
    }

    document.addEventListener("mousemove", onMove);
    document.addEventListener("mouseup", onUp);
  }

  function togglePropertyVisibility(propId: string) {
    const next = new Set(visiblePropertyIds);
    if (next.has(propId)) {
      next.delete(propId);
    } else {
      next.add(propId);
    }
    void updateViewConfig(view.id, { visiblePropertyIds: Array.from(next) });
  }

  function moveColumn(prop: DbPropertyDTO, direction: "left" | "right") {
    const idx = properties.findIndex((p) => p.id === prop.id);
    if (idx === -1) return;
    if (direction === "left" && idx > 0) {
      const afterId = idx >= 2 ? (properties[idx - 2]?.id ?? null) : null;
      void reorderProperty(prop.id, afterId);
    } else if (direction === "right" && idx < properties.length - 1) {
      const nextProp = properties[idx + 1];
      if (nextProp) void reorderProperty(prop.id, nextProp.id);
    }
  }

  function handleCellKeyDown(
    e: React.KeyboardEvent<HTMLDivElement>,
    rowIdx: number,
    colIdx: number
  ) {
    const target = e.target as HTMLElement;
    const isInput =
      target.tagName === "INPUT" || target.tagName === "SELECT" || target.tagName === "TEXTAREA";

    if (e.key === "Escape" && isInput) {
      e.preventDefault();
      target.blur();
      e.currentTarget.focus();
      return;
    }

    if (e.key === "Enter" && !isInput) {
      e.preventDefault();
      const inner = e.currentTarget.querySelector<HTMLElement>("input, select, button");
      inner?.focus();
      return;
    }

    if (isInput) return;

    let nextRow = rowIdx;
    let nextCol = colIdx;
    if (e.key === "ArrowDown") nextRow = Math.min(tableRows.length - 1, rowIdx + 1);
    else if (e.key === "ArrowUp") nextRow = Math.max(0, rowIdx - 1);
    else if (e.key === "ArrowRight") nextCol = Math.min(visibleProperties.length - 1, colIdx + 1);
    else if (e.key === "ArrowLeft") nextCol = Math.max(0, colIdx - 1);
    else return;

    e.preventDefault();
    const nextCell = scrollContainerRef.current?.querySelector<HTMLElement>(
      `[data-cell-coord="${nextRow}-${nextCol}"]`
    );
    nextCell?.focus();
  }

  const virtualItems = rowVirtualizer.getVirtualItems();
  const totalSize = rowVirtualizer.getTotalSize();

  const groupByProp = React.useMemo(
    () => properties.find((p) => p.id === view.config.groupByPropertyId),
    [properties, view.config.groupByPropertyId]
  );
  const subGroupByProp = React.useMemo(
    () =>
      view.config.subGroupByPropertyId &&
      view.config.subGroupByPropertyId !== view.config.groupByPropertyId
        ? properties.find((p) => p.id === view.config.subGroupByPropertyId)
        : undefined,
    [properties, view.config.groupByPropertyId, view.config.subGroupByPropertyId]
  );

  const groupedSections = React.useMemo(() => {
    if (!groupByProp) return null;
    return groupRowsByProperty(rows, groupByProp, members).map((group) => ({
      ...group,
      subGroups: subGroupByProp ? groupRowsByProperty(group.rows, subGroupByProp, members) : null,
    }));
  }, [rows, groupByProp, subGroupByProp, members]);

  const aggregatesConfig = view.config.aggregates ?? {};
  const setColumnAggregate = (propertyId: string, fn: AggregateFn) => {
    void updateViewConfig(view.id, {
      aggregates: { ...aggregatesConfig, [propertyId]: fn },
    });
  };

  return (
    <div data-testid="database-table-view" className="space-y-2">
      <div className="flex items-center justify-end">
        <div className="relative">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setColumnsMenuOpen((prev) => !prev)}
            data-testid="table-columns-toggle"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            Properties
          </Button>
          {columnsMenuOpen && (
            <div className="absolute right-0 top-full z-40 mt-1 w-56 rounded-lg border border-border bg-background p-2 shadow-xl space-y-1">
              <div className="px-2 py-1 text-[11px] font-semibold uppercase text-muted-foreground">
                Show / Hide columns
              </div>
              {properties
                .filter((p) => p.type !== "title")
                .map((prop) => {
                  const shown = visiblePropertyIds.has(prop.id);
                  return (
                    <button
                      key={prop.id}
                      type="button"
                      onClick={() => togglePropertyVisibility(prop.id)}
                      className="flex w-full items-center justify-between rounded px-2 py-1 text-xs hover:bg-accent cursor-pointer"
                    >
                      <span>{prop.name}</span>
                      <span className="text-muted-foreground">{shown ? "Shown" : "Hidden"}</span>
                    </button>
                  );
                })}
            </div>
          )}
        </div>
      </div>

      {/* Mobile Card List on narrow screens */}
      <div data-testid="mobile-table-card-list" className="space-y-2 md:hidden">
        {rows.map((row) => (
          <div
            key={row.id}
            data-testid={`mobile-table-card-${row.id}`}
            className="rounded-lg border border-border bg-background p-3 space-y-1.5"
          >
            <div className="text-sm font-medium">{row.title || "Untitled"}</div>
            <div className="space-y-1 text-xs text-muted-foreground">
              {visibleProperties
                .filter((p) => p.type !== "title")
                .slice(0, 4)
                .map((prop) => {
                  const raw = row.properties[prop.id]?.value;
                  const display =
                    raw === null || raw === undefined
                      ? "—"
                      : Array.isArray(raw)
                        ? raw.join(", ")
                        : typeof raw === "object"
                          ? JSON.stringify(raw)
                          : String(raw);
                  return (
                    <div key={prop.id} className="flex items-center justify-between gap-2">
                      <span className="truncate">{prop.name}</span>
                      <span className="truncate font-medium text-foreground">{display}</span>
                    </div>
                  );
                })}
            </div>
          </div>
        ))}
      </div>

      <div
        ref={scrollContainerRef}
        className="hidden overflow-auto rounded-lg border border-border md:block"
        style={{ maxHeight: "540px" }}
      >
        <div className="min-w-max">
          {/* Header Row */}
          {table.getHeaderGroups().map((headerGroup) => (
            <div
              key={headerGroup.id}
              className="sticky top-0 z-10 flex border-b border-border bg-muted/80 backdrop-blur"
            >
              {headerGroup.headers.map((header, colIdx) => {
                const prop = visibleProperties[colIdx];
                const width = header.getSize();
                return (
                  <div
                    key={header.id}
                    style={{ width: `${width}px` }}
                    className="group relative flex shrink-0 items-center justify-between border-r border-border px-2.5 py-2 text-xs font-medium text-muted-foreground"
                  >
                    <span className="truncate">
                      {flexRender(header.column.columnDef.header, header.getContext())}
                    </span>
                    {prop && (
                      <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100">
                        <button
                          type="button"
                          aria-label={`Move ${prop.name} left`}
                          onClick={() => moveColumn(prop, "left")}
                          className="rounded p-0.5 hover:bg-accent cursor-pointer"
                        >
                          <ArrowLeft className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          aria-label={`Move ${prop.name} right`}
                          onClick={() => moveColumn(prop, "right")}
                          className="rounded p-0.5 hover:bg-accent cursor-pointer"
                        >
                          <ArrowRight className="h-3 w-3" />
                        </button>
                        {prop.type !== "title" && (
                          <button
                            type="button"
                            aria-label={`Hide ${prop.name}`}
                            onClick={() => togglePropertyVisibility(prop.id)}
                            className="rounded p-0.5 hover:bg-accent cursor-pointer"
                          >
                            <EyeOff className="h-3 w-3" />
                          </button>
                        )}
                      </div>
                    )}
                    <div
                      onMouseDown={(e) => startColumnResize(header.id, width, e)}
                      className="absolute right-0 top-0 h-full w-1 cursor-col-resize hover:bg-blue-500"
                    />
                  </div>
                );
              })}
              <div className="w-20 shrink-0 px-2 py-2 text-xs font-medium text-muted-foreground">
                Actions
              </div>
            </div>
          ))}

          {/* Rows (Grouped or Virtualized) */}
          {tableRows.length === 0 ? (
            <div className="p-6 text-center text-xs text-muted-foreground">
              No rows yet. Add a row below.
            </div>
          ) : groupedSections ? (
            <div data-testid="table-grouped-rows">
              {groupedSections.map((group) => (
                <div key={group.key} data-testid={`table-group-${group.key}`}>
                  <div className="flex items-center gap-2 border-b border-border bg-muted/40 px-3 py-1.5 text-xs font-medium">
                    <span
                      className="rounded px-1.5 py-0.5"
                      style={
                        group.bg ? { backgroundColor: group.bg, color: group.text } : undefined
                      }
                    >
                      {group.label}
                    </span>
                    <span
                      className="text-muted-foreground"
                      data-testid={`table-group-count-${group.key}`}
                    >
                      {group.rows.length}
                    </span>
                  </div>

                  {group.subGroups
                    ? group.subGroups.map((sub) => (
                        <div key={`${group.key}:${sub.key}`} className="pl-4">
                          <div className="flex items-center gap-2 border-b border-border bg-muted/20 px-3 py-1 text-[11px] font-medium text-muted-foreground">
                            <span>{sub.label}</span>
                            <span>({sub.rows.length})</span>
                          </div>
                          {sub.rows.map((r) => {
                            const tableRow = tableRows.find((tr) => tr.original.id === r.id);
                            if (!tableRow) return null;
                            return (
                              <div
                                key={r.id}
                                data-testid={`table-row-${r.id}`}
                                className="group flex h-[40px] items-center border-b border-border hover:bg-accent/25"
                              >
                                {tableRow.getVisibleCells().map((cell) => (
                                  <div
                                    key={cell.id}
                                    style={{ width: `${cell.column.getSize()}px` }}
                                    className="flex h-full shrink-0 items-center border-r border-border px-2"
                                  >
                                    {flexRender(cell.column.columnDef.cell, cell.getContext())}
                                  </div>
                                ))}
                              </div>
                            );
                          })}
                        </div>
                      ))
                    : group.rows.map((r) => {
                        const tableRow = tableRows.find((tr) => tr.original.id === r.id);
                        if (!tableRow) return null;
                        return (
                          <div
                            key={r.id}
                            data-testid={`table-row-${r.id}`}
                            className="group flex h-[40px] items-center border-b border-border hover:bg-accent/25"
                          >
                            {tableRow.getVisibleCells().map((cell) => (
                              <div
                                key={cell.id}
                                style={{ width: `${cell.column.getSize()}px` }}
                                className="flex h-full shrink-0 items-center border-r border-border px-2"
                              >
                                {flexRender(cell.column.columnDef.cell, cell.getContext())}
                              </div>
                            ))}
                          </div>
                        );
                      })}
                </div>
              ))}
            </div>
          ) : (
            <div style={{ height: `${totalSize}px`, position: "relative" }}>
              {virtualItems.map((virtualRow) => {
                const row = tableRows[virtualRow.index]!;
                return (
                  <div
                    key={row.id}
                    data-testid={`table-row-${row.original.id}`}
                    style={{
                      position: "absolute",
                      top: 0,
                      left: 0,
                      width: "100%",
                      height: `${virtualRow.size}px`,
                      transform: `translateY(${virtualRow.start}px)`,
                    }}
                    className="group flex items-center border-b border-border hover:bg-accent/25"
                  >
                    {row.getVisibleCells().map((cell, colIdx) => (
                      <div
                        key={cell.id}
                        tabIndex={0}
                        data-cell-coord={`${virtualRow.index}-${colIdx}`}
                        onKeyDown={(e) => handleCellKeyDown(e, virtualRow.index, colIdx)}
                        style={{ width: `${cell.column.getSize()}px` }}
                        className="flex h-full shrink-0 items-center border-r border-border px-2 focus:outline-none focus:ring-1 focus:ring-inset focus:ring-blue-500"
                      >
                        {flexRender(cell.column.columnDef.cell, cell.getContext())}
                      </div>
                    ))}
                    <div className="flex w-20 shrink-0 items-center gap-1 px-2 opacity-0 group-hover:opacity-100 focus-within:opacity-100">
                      <Link
                        href={`/w/${workspaceId}/${row.original.id}`}
                        data-testid={`open-row-${row.original.id}`}
                        className="rounded p-1 hover:bg-accent"
                        title="Open row page"
                      >
                        <ArrowUpRight className="h-3.5 w-3.5" />
                      </Link>
                      <button
                        type="button"
                        aria-label="Delete row"
                        onClick={() => void deleteRow(row.original.id)}
                        className="rounded p-1 hover:bg-accent cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5 text-muted-foreground hover:text-red-500" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Aggregate Footer Row */}
          <div
            data-testid="table-aggregate-footer"
            className="flex border-t border-border bg-muted/30 text-[11px]"
          >
            {visibleProperties.map((prop) => {
              const fn: AggregateFn =
                aggregatesConfig[prop.id] ?? (prop.type === "title" ? "count" : "none");
              const result = computePropertyAggregate(rows, prop, fn);
              const width = columnWidths[prop.id] ?? (prop.type === "title" ? 220 : 170);
              const allowedFns =
                prop.type === "number"
                  ? AGGREGATE_FUNCTIONS
                  : (["none", "count", "percent_empty"] as const);

              return (
                <div
                  key={prop.id}
                  style={{ width: `${width}px` }}
                  className="flex shrink-0 items-center justify-between gap-1 border-r border-border px-2 py-1.5"
                >
                  <select
                    aria-label={`Aggregate for ${prop.name}`}
                    value={fn}
                    onChange={(e) => setColumnAggregate(prop.id, e.target.value as AggregateFn)}
                    data-testid={`aggregate-select-${prop.name}`}
                    className="h-5 rounded bg-transparent text-[11px] text-muted-foreground focus:outline-none"
                  >
                    {allowedFns.map((f) => (
                      <option key={f} value={f}>
                        {f === "none" ? "Calculate" : f.replace(/_/g, " ")}
                      </option>
                    ))}
                  </select>
                  {result.formatted && (
                    <span
                      data-testid={`aggregate-value-${prop.name}`}
                      className="font-medium text-foreground"
                    >
                      {result.formatted}
                    </span>
                  )}
                </div>
              );
            })}
            <div className="w-20 shrink-0 px-2 py-1.5" />
          </div>
        </div>
      </div>

      <div className="flex items-center gap-2">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => void createRow()}
          data-testid="database-add-row"
        >
          <Plus className="h-3.5 w-3.5" />
          New row
        </Button>
        {rowQuery.nextCursor && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void rowQuery.loadMoreRows()}
            data-testid="database-load-more"
          >
            Load more
          </Button>
        )}
      </div>
    </div>
  );
}
