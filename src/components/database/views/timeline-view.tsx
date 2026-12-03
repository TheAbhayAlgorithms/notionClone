"use client";

import * as React from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  computeTimelineBar,
  getRowDateRange,
  shiftDateString,
  type DbViewDTO,
  type TimelineZoom,
} from "@/lib/database-views";
import type { RowQueryClient } from "@/lib/row-query";
import { cn } from "@/lib/utils";

interface TimelineViewProps {
  rowQuery: RowQueryClient;
  view: DbViewDTO;
}

const ZOOM_DAYS: Record<TimelineZoom, number> = {
  day: 14,
  week: 28,
  month: 60,
};

export function TimelineView({ rowQuery, view }: TimelineViewProps) {
  const { workspaceId, properties, rows, updateRowProperty, updateViewConfig } = rowQuery;

  const zoom: TimelineZoom = view.config.timelineZoom ?? "week";
  const windowDays = ZOOM_DAYS[zoom];
  const [windowStart, setWindowStart] = React.useState(() =>
    shiftDateString(new Date().toISOString().slice(0, 10), -3)
  );
  const trackRef = React.useRef<HTMLDivElement>(null);

  const dateProps = React.useMemo(() => properties.filter((p) => p.type === "date"), [properties]);

  const startProp =
    dateProps.find((p) => p.id === view.config.timelineStartPropertyId) ?? dateProps[0];
  const endProp = dateProps.find((p) => p.id === view.config.timelineEndPropertyId) ?? startProp;

  function startBarDrag(
    e: React.MouseEvent,
    rowId: string,
    origStart: string,
    origEnd: string,
    mode: "move" | "resize-left" | "resize-right"
  ) {
    e.preventDefault();
    e.stopPropagation();
    if (!startProp) return;

    const startX = e.clientX;
    const trackWidth = trackRef.current?.clientWidth ?? 600;
    const pxPerDay = trackWidth / windowDays;

    function onUp(upEvent: MouseEvent) {
      document.removeEventListener("mouseup", onUp);
      const deltaDays = Math.round((upEvent.clientX - startX) / Math.max(1, pxPerDay));
      if (deltaDays === 0 || !startProp) return;

      let nextStart = origStart;
      let nextEnd = origEnd;

      if (mode === "move") {
        nextStart = shiftDateString(origStart, deltaDays);
        nextEnd = shiftDateString(origEnd, deltaDays);
      } else if (mode === "resize-left") {
        const candidate = shiftDateString(origStart, deltaDays);
        nextStart = candidate <= origEnd ? candidate : origEnd;
      } else if (mode === "resize-right") {
        const candidate = shiftDateString(origEnd, deltaDays);
        nextEnd = candidate >= origStart ? candidate : origStart;
      }

      if (!endProp || endProp.id === startProp.id) {
        void updateRowProperty(rowId, startProp.id, {
          start: nextStart,
          end: nextEnd !== nextStart ? nextEnd : null,
        });
      } else {
        void updateRowProperty(rowId, startProp.id, { start: nextStart });
        void updateRowProperty(rowId, endProp.id, { start: nextEnd });
      }
    }

    document.addEventListener("mouseup", onUp);
  }

  if (!startProp) {
    return (
      <div className="rounded-lg border border-dashed border-border p-6 text-center text-xs text-muted-foreground">
        Add a <strong>Date</strong> property to display rows in Timeline view.
      </div>
    );
  }

  const windowEnd = shiftDateString(windowStart, windowDays - 1);

  return (
    <div data-testid="database-timeline-view" className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Previous timeline window"
            onClick={() => setWindowStart((prev) => shiftDateString(prev, -7))}
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <span className="font-medium">
            {windowStart} → {windowEnd}
          </span>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Next timeline window"
            onClick={() => setWindowStart((prev) => shiftDateString(prev, 7))}
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Start date property"
            value={startProp.id}
            onChange={(e) =>
              void updateViewConfig(view.id, { timelineStartPropertyId: e.target.value })
            }
            className="h-7 rounded border border-border bg-background px-2 text-xs"
          >
            {dateProps.map((p) => (
              <option key={p.id} value={p.id}>
                Start: {p.name}
              </option>
            ))}
          </select>

          <select
            aria-label="End date property"
            value={endProp?.id ?? startProp.id}
            onChange={(e) =>
              void updateViewConfig(view.id, { timelineEndPropertyId: e.target.value })
            }
            className="h-7 rounded border border-border bg-background px-2 text-xs"
          >
            {dateProps.map((p) => (
              <option key={p.id} value={p.id}>
                End: {p.name}
              </option>
            ))}
          </select>

          <div className="flex rounded-md border border-border">
            {(["day", "week", "month"] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => void updateViewConfig(view.id, { timelineZoom: mode })}
                className={cn(
                  "px-2 py-1 text-xs capitalize cursor-pointer",
                  zoom === mode ? "bg-accent font-medium" : "text-muted-foreground"
                )}
              >
                {mode}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="overflow-hidden rounded-lg border border-border">
        <div ref={trackRef} className="divide-y divide-border">
          {rows.map((row) => {
            const range = getRowDateRange(row, startProp.id, endProp?.id);
            const bar = range ? computeTimelineBar(range, windowStart, windowDays) : null;

            return (
              <div
                key={row.id}
                data-testid={`timeline-row-${row.id}`}
                className="relative flex h-10 items-center px-2"
              >
                {bar?.visible && range ? (
                  <div
                    onMouseDown={(e) =>
                      startBarDrag(e, row.id, range.startDay, range.endDay, "move")
                    }
                    style={{ left: `${bar.leftPct}%`, width: `${bar.widthPct}%` }}
                    data-testid={`timeline-bar-${row.id}`}
                    className="group absolute flex h-7 items-center justify-between rounded-md border border-border bg-accent px-2 text-xs font-medium shadow-xs cursor-grab active:cursor-grabbing"
                  >
                    <div
                      onMouseDown={(e) =>
                        startBarDrag(e, row.id, range.startDay, range.endDay, "resize-left")
                      }
                      className="h-full w-1.5 cursor-ew-resize"
                    />
                    <Link
                      href={`/w/${workspaceId}/${row.id}`}
                      onClick={(e) => e.stopPropagation()}
                      className="truncate hover:underline"
                    >
                      {row.title || "Untitled"}
                    </Link>
                    <div
                      onMouseDown={(e) =>
                        startBarDrag(e, row.id, range.startDay, range.endDay, "resize-right")
                      }
                      className="h-full w-1.5 cursor-ew-resize"
                    />
                  </div>
                ) : (
                  <Link
                    href={`/w/${workspaceId}/${row.id}`}
                    className="text-xs text-muted-foreground hover:underline"
                  >
                    {row.title || "Untitled"} (no date in window)
                  </Link>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
