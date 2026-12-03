"use client";

import * as React from "react";
import Link from "next/link";
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  pointerWithin,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  getMonthGridDays,
  getRowDateRange,
  getWeekDays,
  parseIsoDateParts,
  shiftDateString,
  type CalendarLayout,
  type DbViewDTO,
} from "@/lib/database-views";
import type { RowQueryClient } from "@/lib/row-query";
import { cn } from "@/lib/utils";
import type { DbRowDTO } from "@/server/services/databases";

interface CalendarViewProps {
  rowQuery: RowQueryClient;
  view: DbViewDTO;
}

function CalendarCard({ row, workspaceId }: { row: DbRowDTO; workspaceId: string }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: row.id,
    data: { row },
  });

  return (
    <div
      ref={setNodeRef}
      {...attributes}
      {...listeners}
      data-testid={`calendar-card-${row.id}`}
      className={cn(
        "truncate rounded border border-border bg-background px-1.5 py-0.5 text-[11px] font-medium shadow-xs cursor-grab",
        isDragging && "opacity-40"
      )}
    >
      <Link
        href={`/w/${workspaceId}/${row.id}`}
        onClick={(e) => e.stopPropagation()}
        className="hover:underline"
      >
        {row.title || "Untitled"}
      </Link>
    </div>
  );
}

function CalendarDayCell({
  iso,
  inMonth,
  rows,
  workspaceId,
  onCreateOnDay,
}: {
  iso: string;
  inMonth: boolean;
  rows: DbRowDTO[];
  workspaceId: string;
  onCreateOnDay: () => void;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: `day:${iso}` });
  const dayNum = Number(iso.slice(8, 10));

  return (
    <div
      ref={setNodeRef}
      data-testid={`calendar-day-${iso}`}
      className={cn(
        "group min-h-24 border-b border-r border-border p-1.5 space-y-1",
        !inMonth && "bg-muted/25 text-muted-foreground",
        isOver && "bg-blue-500/10 ring-1 ring-inset ring-blue-500"
      )}
    >
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-medium">{dayNum}</span>
        <button
          type="button"
          onClick={onCreateOnDay}
          aria-label={`Add row on ${iso}`}
          data-testid={`calendar-add-${iso}`}
          className="rounded p-0.5 opacity-0 hover:bg-accent group-hover:opacity-100 cursor-pointer"
        >
          <Plus className="h-3 w-3" />
        </button>
      </div>
      <div className="space-y-1">
        {rows.map((row) => (
          <CalendarCard key={row.id} row={row} workspaceId={workspaceId} />
        ))}
      </div>
    </div>
  );
}

export function CalendarView({ rowQuery, view }: CalendarViewProps) {
  const { workspaceId, properties, rows, createRow, updateRowProperty, updateViewConfig } =
    rowQuery;

  const [anchorIso, setAnchorIso] = React.useState(() => new Date().toISOString().slice(0, 10));
  const [draggingRow, setDraggingRow] = React.useState<DbRowDTO | null>(null);

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }));

  const dateProps = React.useMemo(() => properties.filter((p) => p.type === "date"), [properties]);

  const dateProp = dateProps.find((p) => p.id === view.config.datePropertyId) ?? dateProps[0];

  const layout: CalendarLayout = view.config.calendarLayout ?? "month";
  const anchorParts = parseIsoDateParts(anchorIso) ?? { year: 2026, month: 12, day: 1 };

  const days = React.useMemo(() => {
    if (layout === "week") {
      return getWeekDays(anchorIso);
    }
    return getMonthGridDays(anchorParts.year, anchorParts.month);
  }, [layout, anchorIso, anchorParts.year, anchorParts.month]);

  const rowsByDay = React.useMemo(() => {
    const map = new Map<string, DbRowDTO[]>();
    if (!dateProp) return map;
    for (const row of rows) {
      const range = getRowDateRange(row, dateProp.id);
      if (!range) continue;
      const list = map.get(range.startDay) ?? [];
      list.push(row);
      map.set(range.startDay, list);
    }
    return map;
  }, [rows, dateProp]);

  function stepPeriod(dir: -1 | 1) {
    if (layout === "week") {
      setAnchorIso((prev) => shiftDateString(prev, dir * 7));
      return;
    }
    const nextDate = new Date(Date.UTC(anchorParts.year, anchorParts.month - 1 + dir, 1));
    setAnchorIso(nextDate.toISOString().slice(0, 10));
  }

  function handleDragStart(event: DragStartEvent) {
    const r = event.active.data.current?.row as DbRowDTO | undefined;
    if (r) setDraggingRow(r);
  }

  function handleDragEnd(event: DragEndEvent) {
    const rowId = String(event.active.id);
    const overId = event.over ? String(event.over.id) : null;
    setDraggingRow(null);
    if (!overId || !dateProp || !overId.startsWith("day:")) return;

    const targetIso = overId.slice(4);
    void updateRowProperty(rowId, dateProp.id, { start: targetIso });
  }

  if (!dateProp) {
    return (
      <div className="rounded-lg border border-dashed border-border p-6 text-center text-xs text-muted-foreground">
        Add a <strong>Date</strong> property to display rows in Calendar view.
      </div>
    );
  }

  const monthLabel = new Date(
    Date.UTC(anchorParts.year, anchorParts.month - 1, 1)
  ).toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" });

  return (
    <div data-testid="database-calendar-view" className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2">
          <span className="text-sm font-semibold">{monthLabel}</span>
          <div className="flex items-center gap-0.5">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="Previous period"
              onClick={() => stepPeriod(-1)}
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setAnchorIso(new Date().toISOString().slice(0, 10))}
            >
              Today
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="Next period"
              onClick={() => stepPeriod(1)}
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <select
            aria-label="Calendar date property"
            value={dateProp.id}
            onChange={(e) => void updateViewConfig(view.id, { datePropertyId: e.target.value })}
            className="h-7 rounded border border-border bg-background px-2 text-xs"
          >
            {dateProps.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>

          <div className="flex rounded-md border border-border">
            {(["month", "week"] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => void updateViewConfig(view.id, { calendarLayout: mode })}
                className={cn(
                  "px-2.5 py-1 text-xs capitalize cursor-pointer",
                  layout === mode ? "bg-accent font-medium" : "text-muted-foreground"
                )}
              >
                {mode}
              </button>
            ))}
          </div>
        </div>
      </div>

      <DndContext
        id={`calendar-dnd-${view.id}`}
        sensors={sensors}
        collisionDetection={pointerWithin}
        onDragStart={handleDragStart}
        onDragEnd={handleDragEnd}
        onDragCancel={() => setDraggingRow(null)}
      >
        <div className="overflow-hidden rounded-lg border-l border-t border-border">
          <div className="grid grid-cols-7 border-b border-border bg-muted/40 text-center text-[11px] font-medium text-muted-foreground">
            {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
              <div key={d} className="border-r border-border py-1.5">
                {d}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7">
            {days.map((iso) => {
              const parts = parseIsoDateParts(iso);
              const inMonth = layout === "week" || parts?.month === anchorParts.month;
              return (
                <CalendarDayCell
                  key={iso}
                  iso={iso}
                  inMonth={inMonth}
                  rows={rowsByDay.get(iso) ?? []}
                  workspaceId={workspaceId}
                  onCreateOnDay={() =>
                    void createRow({
                      title: "Untitled",
                      properties: { [dateProp.id]: { start: iso } },
                    })
                  }
                />
              );
            })}
          </div>
        </div>

        <DragOverlay>
          {draggingRow && (
            <div className="rounded border border-border bg-background px-2 py-1 text-xs font-medium shadow-lg">
              {draggingRow.title || "Untitled"}
            </div>
          )}
        </DragOverlay>
      </DndContext>
    </div>
  );
}
