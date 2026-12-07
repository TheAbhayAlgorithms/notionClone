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
import { ArrowUpRight, ChevronDown, ChevronRight, Plus } from "lucide-react";
import { groupRowsByProperty, NO_VALUE_GROUP_KEY, type DbViewDTO } from "@/lib/database-views";
import type { RowQueryClient } from "@/lib/row-query";
import { cn } from "@/lib/utils";
import type { DbRowDTO } from "@/server/services/databases";

interface BoardViewProps {
  rowQuery: RowQueryClient;
  view: DbViewDTO;
}

function BoardCard({ row, workspaceId }: { row: DbRowDTO; workspaceId: string }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: row.id,
    data: { row },
  });

  return (
    <div
      ref={setNodeRef}
      {...attributes}
      {...listeners}
      data-testid={`board-card-${row.id}`}
      className={cn(
        "group rounded-md border border-border bg-background p-2.5 shadow-sm transition-opacity cursor-grab active:cursor-grabbing",
        isDragging && "opacity-40"
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <span className="text-sm font-medium">{row.title || "Untitled"}</span>
        <Link
          href={`/w/${workspaceId}/${row.id}`}
          data-testid={`open-row-${row.id}`}
          onClick={(e) => e.stopPropagation()}
          className="rounded p-0.5 text-muted-foreground opacity-0 hover:bg-accent group-hover:opacity-100"
        >
          <ArrowUpRight className="h-3.5 w-3.5" />
        </Link>
      </div>
    </div>
  );
}

function BoardColumn({
  groupKey,
  label,
  bg,
  text,
  rows,
  collapsed,
  workspaceId,
  onToggleCollapse,
  onAddCard,
}: {
  groupKey: string;
  label: string;
  bg?: string;
  text?: string;
  rows: DbRowDTO[];
  collapsed: boolean;
  workspaceId: string;
  onToggleCollapse: () => void;
  onAddCard: () => void;
}) {
  const { setNodeRef, isOver } = useDroppable({
    id: `col:${groupKey}`,
  });

  return (
    <div
      ref={setNodeRef}
      data-testid={`board-column-${groupKey}`}
      className={cn(
        "flex shrink-0 flex-col rounded-lg border border-border bg-muted/30 p-2.5",
        collapsed ? "w-14 items-center" : "w-64",
        isOver && "ring-2 ring-blue-500"
      )}
    >
      <div className="mb-2 flex w-full items-center justify-between gap-1">
        <button
          type="button"
          onClick={onToggleCollapse}
          aria-label={collapsed ? `Expand ${label}` : `Collapse ${label}`}
          className="flex items-center gap-1.5 cursor-pointer"
        >
          {collapsed ? (
            <ChevronRight className="h-3.5 w-3.5 text-muted-foreground" />
          ) : (
            <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />
          )}
          {!collapsed && (
            <span
              className="rounded px-1.5 py-0.5 text-xs font-medium"
              style={bg && text ? { backgroundColor: bg, color: text } : undefined}
            >
              {label}
            </span>
          )}
        </button>
        {!collapsed && <span className="text-xs text-muted-foreground">{rows.length}</span>}
      </div>

      {!collapsed && (
        <div className="flex-1 space-y-2">
          {rows.map((row) => (
            <BoardCard key={row.id} row={row} workspaceId={workspaceId} />
          ))}
          <button
            type="button"
            onClick={onAddCard}
            data-testid={`board-add-card-${groupKey}`}
            className="flex w-full items-center gap-1 rounded-md px-2 py-1.5 text-xs text-muted-foreground hover:bg-accent hover:text-foreground cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            New
          </button>
        </div>
      )}
    </div>
  );
}

export function BoardView({ rowQuery, view }: BoardViewProps) {
  const { workspaceId, properties, rows, members, createRow, moveRow, updateViewConfig } = rowQuery;

  const [draggingRow, setDraggingRow] = React.useState<DbRowDTO | null>(null);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }));

  const groupableProps = React.useMemo(
    () =>
      properties.filter(
        (p) => p.type === "select" || p.type === "multi_select" || p.type === "person"
      ),
    [properties]
  );

  const groupByProp =
    groupableProps.find((p) => p.id === view.config.groupByPropertyId) ?? groupableProps[0];

  const groups = React.useMemo(
    () => groupRowsByProperty(rows, groupByProp, members),
    [rows, groupByProp, members]
  );

  const collapsedSet = React.useMemo(
    () => new Set(view.config.collapsedGroups ?? []),
    [view.config.collapsedGroups]
  );

  function toggleCollapse(groupKey: string) {
    const next = new Set(collapsedSet);
    if (next.has(groupKey)) next.delete(groupKey);
    else next.add(groupKey);
    void updateViewConfig(view.id, { collapsedGroups: Array.from(next) });
  }

  function valueForGroupKey(groupKey: string): unknown {
    if (!groupByProp) return null;
    if (groupKey === NO_VALUE_GROUP_KEY) {
      return groupByProp.type === "select" ? null : [];
    }
    return groupByProp.type === "select" ? groupKey : [groupKey];
  }

  function handleDragStart(event: DragStartEvent) {
    const r = event.active.data.current?.row as DbRowDTO | undefined;
    if (r) setDraggingRow(r);
  }

  function handleDragEnd(event: DragEndEvent) {
    const rowId = String(event.active.id);
    const overId = event.over ? String(event.over.id) : null;
    setDraggingRow(null);
    if (!overId || !groupByProp) return;

    if (overId.startsWith("col:")) {
      const targetKey = overId.slice(4);
      const targetGroup = groups.find((g) => g.key === targetKey);
      const lastInGroup = targetGroup?.rows[targetGroup.rows.length - 1];
      const afterId = lastInGroup && lastInGroup.id !== rowId ? lastInGroup.id : null;
      void moveRow(rowId, afterId, {
        propertyId: groupByProp.id,
        value: valueForGroupKey(targetKey),
      });
    }
  }

  if (!groupByProp) {
    return (
      <div className="rounded-lg border border-dashed border-border p-6 text-center text-xs text-muted-foreground">
        Add a <strong>Select</strong>, <strong>Multi-select</strong>, or <strong>Person</strong>{" "}
        property to group cards in Board view.
      </div>
    );
  }

  return (
    <div data-testid="database-board-view" className="space-y-3">
      <div className="flex items-center gap-2 text-xs">
        <span className="text-muted-foreground">Group by</span>
        <select
          aria-label="Group by property"
          value={groupByProp.id}
          onChange={(e) => void updateViewConfig(view.id, { groupByPropertyId: e.target.value })}
          className="h-7 rounded border border-border bg-background px-2 text-xs"
        >
          {groupableProps.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </div>

      <DndContext
        id={`board-dnd-${view.id}`}
        sensors={sensors}
        collisionDetection={pointerWithin}
        onDragStart={handleDragStart}
        onDragEnd={handleDragEnd}
        onDragCancel={() => setDraggingRow(null)}
      >
        <div
          data-testid="board-columns-scroll"
          className="flex snap-x snap-mandatory gap-3 overflow-x-auto pb-2 md:snap-none"
        >
          {groups.map((group) => (
            <BoardColumn
              key={group.key}
              groupKey={group.key}
              label={group.label}
              bg={group.bg}
              text={group.text}
              rows={group.rows}
              collapsed={collapsedSet.has(group.key)}
              workspaceId={workspaceId}
              onToggleCollapse={() => toggleCollapse(group.key)}
              onAddCard={() =>
                void createRow({
                  title: "Untitled",
                  properties: { [groupByProp.id]: valueForGroupKey(group.key) },
                })
              }
            />
          ))}
        </div>

        <DragOverlay>
          {draggingRow && (
            <div className="w-60 rounded-md border border-border bg-background p-2.5 text-sm font-medium shadow-lg">
              {draggingRow.title || "Untitled"}
            </div>
          )}
        </DragOverlay>
      </DndContext>
    </div>
  );
}
