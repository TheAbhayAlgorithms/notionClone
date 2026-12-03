"use client";

import * as React from "react";
import {
  ArrowUpDown,
  Filter,
  Layers,
  Loader2,
  Plus,
  RotateCcw,
  Save,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  getOperatorsForPropertyType,
  type FilterCondition,
  type FilterGroup,
  type FilterOperator,
  type FilterSubGroup,
  type SortRule,
} from "@/lib/database-filters";
import type { DbViewDTO } from "@/lib/database-views";
import type { RowQueryClient } from "@/lib/row-query";
import type { DbMemberDTO, DbPropertyDTO } from "@/server/services/databases";

interface ViewQueryToolbarProps {
  rowQuery: RowQueryClient;
  view: DbViewDTO;
}

function createEmptyCondition(properties: ReadonlyArray<DbPropertyDTO>): FilterCondition | null {
  const firstProp = properties[0];
  if (!firstProp) return null;
  const ops = getOperatorsForPropertyType(firstProp.type);
  const firstOp = ops[0]?.value ?? "contains";
  return {
    kind: "condition",
    id: crypto.randomUUID(),
    propertyId: firstProp.id,
    operator: firstOp,
    value: "",
  };
}

function FilterValueInput({
  property,
  operator,
  value,
  members,
  onChange,
}: {
  property: DbPropertyDTO;
  operator: FilterOperator;
  value: unknown;
  members: ReadonlyArray<DbMemberDTO>;
  onChange: (next: unknown) => void;
}) {
  const opMeta = getOperatorsForPropertyType(property.type).find((o) => o.value === operator);
  if (!opMeta || !opMeta.needsValue) return null;

  if (opMeta.valueKind === "number_range") {
    const range =
      value && typeof value === "object" ? (value as { min?: unknown; max?: unknown }) : {};
    return (
      <div className="flex items-center gap-1">
        <Input
          type="number"
          value={range.min !== undefined && range.min !== null ? String(range.min) : ""}
          onChange={(e) =>
            onChange({
              min: e.target.value === "" ? undefined : Number(e.target.value),
              max: range.max,
            })
          }
          placeholder="Min"
          className="h-7 w-16 text-xs"
          data-testid="filter-value-min"
        />
        <span className="text-[11px] text-muted-foreground">–</span>
        <Input
          type="number"
          value={range.max !== undefined && range.max !== null ? String(range.max) : ""}
          onChange={(e) =>
            onChange({
              min: range.min,
              max: e.target.value === "" ? undefined : Number(e.target.value),
            })
          }
          placeholder="Max"
          className="h-7 w-16 text-xs"
          data-testid="filter-value-max"
        />
      </div>
    );
  }

  if (opMeta.valueKind === "number" || opMeta.valueKind === "days") {
    return (
      <Input
        type="number"
        value={typeof value === "number" || typeof value === "string" ? String(value) : ""}
        onChange={(e) => onChange(e.target.value === "" ? "" : Number(e.target.value))}
        placeholder={opMeta.valueKind === "days" ? "Days" : "Value"}
        className="h-7 w-24 text-xs"
        data-testid="filter-value-input"
      />
    );
  }

  if (opMeta.valueKind === "date") {
    return (
      <Input
        type="date"
        value={typeof value === "string" ? value.slice(0, 10) : ""}
        onChange={(e) => onChange(e.target.value)}
        className="h-7 w-32 text-xs"
        data-testid="filter-value-input"
      />
    );
  }

  if (opMeta.valueKind === "select") {
    const options = property.config.options ?? [];
    return (
      <select
        value={typeof value === "string" ? value : ""}
        onChange={(e) => onChange(e.target.value)}
        className="h-7 max-w-[140px] rounded border border-border bg-background px-1.5 text-xs"
        data-testid="filter-value-select"
      >
        <option value="">Select...</option>
        {options.map((opt) => (
          <option key={opt.id} value={opt.id}>
            {opt.name}
          </option>
        ))}
      </select>
    );
  }

  if (opMeta.valueKind === "multi_select") {
    const options = property.config.options ?? [];
    const selected = Array.isArray(value)
      ? value.filter((v): v is string => typeof v === "string")
      : [];
    return (
      <div className="flex flex-wrap gap-1 max-w-[180px]">
        {options.map((opt) => {
          const active = selected.includes(opt.id);
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() =>
                onChange(active ? selected.filter((id) => id !== opt.id) : [...selected, opt.id])
              }
              className={`rounded px-1.5 py-0.5 text-[11px] border ${
                active
                  ? "border-primary bg-primary/10 font-medium"
                  : "border-border text-muted-foreground"
              }`}
            >
              {opt.name}
            </button>
          );
        })}
      </div>
    );
  }

  if (opMeta.valueKind === "person") {
    return (
      <select
        value={typeof value === "string" ? value : ""}
        onChange={(e) => onChange(e.target.value)}
        className="h-7 max-w-[140px] rounded border border-border bg-background px-1.5 text-xs"
        data-testid="filter-value-select"
      >
        <option value="">Select person...</option>
        {members.map((m) => (
          <option key={m.userId} value={m.userId}>
            {m.name ?? m.email}
          </option>
        ))}
      </select>
    );
  }

  return (
    <Input
      value={typeof value === "string" ? value : ""}
      onChange={(e) => onChange(e.target.value)}
      placeholder="Value..."
      className="h-7 w-28 text-xs"
      data-testid="filter-value-input"
    />
  );
}

function ConditionRow({
  condition,
  properties,
  members,
  onUpdate,
  onRemove,
}: {
  condition: FilterCondition;
  properties: ReadonlyArray<DbPropertyDTO>;
  members: ReadonlyArray<DbMemberDTO>;
  onUpdate: (next: FilterCondition) => void;
  onRemove: () => void;
}) {
  const prop = properties.find((p) => p.id === condition.propertyId) ?? properties[0];
  if (!prop) return null;
  const operators = getOperatorsForPropertyType(prop.type);

  return (
    <div
      className="flex flex-wrap items-center gap-1.5"
      data-testid={`filter-condition-${condition.id}`}
    >
      <select
        aria-label="Filter property"
        value={prop.id}
        onChange={(e) => {
          const nextProp = properties.find((p) => p.id === e.target.value);
          if (!nextProp) return;
          const nextOps = getOperatorsForPropertyType(nextProp.type);
          onUpdate({
            ...condition,
            propertyId: nextProp.id,
            operator: nextOps[0]?.value ?? "contains",
            value: "",
          });
        }}
        className="h-7 rounded border border-border bg-background px-1.5 text-xs"
        data-testid="filter-property-select"
      >
        {properties.map((p) => (
          <option key={p.id} value={p.id}>
            {p.name}
          </option>
        ))}
      </select>

      <select
        aria-label="Filter operator"
        value={condition.operator}
        onChange={(e) =>
          onUpdate({
            ...condition,
            operator: e.target.value as FilterOperator,
          })
        }
        className="h-7 rounded border border-border bg-background px-1.5 text-xs"
        data-testid="filter-operator-select"
      >
        {operators.map((op) => (
          <option key={op.value} value={op.value}>
            {op.label}
          </option>
        ))}
      </select>

      <FilterValueInput
        property={prop}
        operator={condition.operator}
        value={condition.value}
        members={members}
        onChange={(val) => onUpdate({ ...condition, value: val })}
      />

      <button
        type="button"
        onClick={onRemove}
        aria-label="Remove filter"
        className="rounded p-1 text-muted-foreground hover:bg-accent hover:text-destructive"
      >
        <Trash2 className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}

export function ViewQueryToolbar({ rowQuery, view }: ViewQueryToolbarProps) {
  const {
    properties,
    members,
    canEditView,
    hasUnsavedChanges,
    queryLoading,
    totalCount,
    updateViewConfig,
    resetViewChanges,
    saveViewChanges,
  } = rowQuery;

  const [filterOpen, setFilterOpen] = React.useState(false);
  const [sortOpen, setSortOpen] = React.useState(false);
  const [groupOpen, setGroupOpen] = React.useState(false);
  const [searchDraft, setSearchDraft] = React.useState(view.config.search ?? "");
  const searchTimerRef = React.useRef<number | null>(null);

  React.useEffect(() => {
    return () => {
      if (searchTimerRef.current !== null) window.clearTimeout(searchTimerRef.current);
    };
  }, []);

  function handleSearchChange(nextValue: string) {
    setSearchDraft(nextValue);
    if (searchTimerRef.current !== null) window.clearTimeout(searchTimerRef.current);
    searchTimerRef.current = window.setTimeout(() => {
      void updateViewConfig(view.id, { search: nextValue });
    }, 200);
  }

  const filters: FilterGroup = view.config.filters ?? { conjunction: "and", items: [] };
  const sorts: SortRule[] = view.config.sorts ?? [];
  const groupableProps = properties.filter(
    (p) => p.type === "select" || p.type === "multi_select" || p.type === "person"
  );

  function setFilters(next: FilterGroup) {
    void updateViewConfig(view.id, { filters: next });
  }

  function setSorts(next: SortRule[]) {
    void updateViewConfig(view.id, { sorts: next });
  }

  function handleAddFilterCondition() {
    const cond = createEmptyCondition(properties);
    if (!cond) return;
    setFilters({ ...filters, items: [...filters.items, cond] });
  }

  function handleAddFilterGroup() {
    const cond = createEmptyCondition(properties);
    const subGroup: FilterSubGroup = {
      kind: "group",
      id: crypto.randomUUID(),
      conjunction: filters.conjunction === "and" ? "or" : "and",
      conditions: cond ? [cond] : [],
    };
    setFilters({ ...filters, items: [...filters.items, subGroup] });
  }

  function handleAddSort() {
    const first = properties[0];
    if (!first) return;
    setSorts([...sorts, { propertyId: first.id, direction: "asc" }]);
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="relative flex flex-wrap items-center gap-1.5">
          {/* Filter button & popover */}
          <div className="relative">
            <Button
              type="button"
              variant={filters.items.length > 0 ? "default" : "outline"}
              size="sm"
              onClick={() => {
                setFilterOpen((v) => !v);
                setSortOpen(false);
                setGroupOpen(false);
              }}
              data-testid="view-filter-button"
            >
              <Filter className="h-3.5 w-3.5" />
              Filter
              {filters.items.length > 0 && (
                <span className="ml-1 rounded-full bg-primary/15 px-1.5 text-[10px]">
                  {filters.items.length}
                </span>
              )}
            </Button>

            {filterOpen && (
              <div
                data-testid="filter-builder-popover"
                className="absolute left-0 top-full z-40 mt-1 w-[460px] max-w-[92vw] rounded-lg border border-border bg-background p-3 shadow-xl space-y-2.5"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5 text-xs font-medium">
                    <span>Match</span>
                    <select
                      aria-label="Root filter conjunction"
                      value={filters.conjunction}
                      onChange={(e) =>
                        setFilters({
                          ...filters,
                          conjunction: e.target.value as "and" | "or",
                        })
                      }
                      className="h-6 rounded border border-border bg-background px-1.5 text-xs"
                      data-testid="filter-root-conjunction"
                    >
                      <option value="and">All (AND)</option>
                      <option value="or">Any (OR)</option>
                    </select>
                  </div>
                  <button
                    type="button"
                    onClick={() => setFilterOpen(false)}
                    className="rounded p-1 text-muted-foreground hover:bg-accent"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>

                {filters.items.length === 0 ? (
                  <p className="text-xs text-muted-foreground">No filters applied.</p>
                ) : (
                  <div className="space-y-2">
                    {filters.items.map((item, idx) =>
                      item.kind === "condition" ? (
                        <ConditionRow
                          key={item.id}
                          condition={item}
                          properties={properties}
                          members={members}
                          onUpdate={(next) =>
                            setFilters({
                              ...filters,
                              items: filters.items.map((it, i) => (i === idx ? next : it)),
                            })
                          }
                          onRemove={() =>
                            setFilters({
                              ...filters,
                              items: filters.items.filter((_, i) => i !== idx),
                            })
                          }
                        />
                      ) : (
                        <div
                          key={item.id}
                          data-testid={`filter-subgroup-${item.id}`}
                          className="rounded-md border border-border bg-muted/30 p-2 space-y-1.5"
                        >
                          <div className="flex items-center justify-between">
                            <select
                              aria-label="Sub-group conjunction"
                              value={item.conjunction}
                              onChange={(e) =>
                                setFilters({
                                  ...filters,
                                  items: filters.items.map((it, i) =>
                                    i === idx && it.kind === "group"
                                      ? { ...it, conjunction: e.target.value as "and" | "or" }
                                      : it
                                  ),
                                })
                              }
                              className="h-6 rounded border border-border bg-background px-1.5 text-[11px]"
                            >
                              <option value="and">AND group</option>
                              <option value="or">OR group</option>
                            </select>
                            <button
                              type="button"
                              onClick={() =>
                                setFilters({
                                  ...filters,
                                  items: filters.items.filter((_, i) => i !== idx),
                                })
                              }
                              className="text-[11px] text-muted-foreground hover:text-destructive"
                            >
                              Remove group
                            </button>
                          </div>

                          {item.conditions.map((cond, cIdx) => (
                            <ConditionRow
                              key={cond.id}
                              condition={cond}
                              properties={properties}
                              members={members}
                              onUpdate={(next) =>
                                setFilters({
                                  ...filters,
                                  items: filters.items.map((it, i) =>
                                    i === idx && it.kind === "group"
                                      ? {
                                          ...it,
                                          conditions: it.conditions.map((c, ci) =>
                                            ci === cIdx ? next : c
                                          ),
                                        }
                                      : it
                                  ),
                                })
                              }
                              onRemove={() =>
                                setFilters({
                                  ...filters,
                                  items: filters.items.map((it, i) =>
                                    i === idx && it.kind === "group"
                                      ? {
                                          ...it,
                                          conditions: it.conditions.filter((_, ci) => ci !== cIdx),
                                        }
                                      : it
                                  ),
                                })
                              }
                            />
                          ))}

                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => {
                              const cond = createEmptyCondition(properties);
                              if (!cond) return;
                              setFilters({
                                ...filters,
                                items: filters.items.map((it, i) =>
                                  i === idx && it.kind === "group"
                                    ? { ...it, conditions: [...it.conditions, cond] }
                                    : it
                                ),
                              });
                            }}
                          >
                            <Plus className="h-3 w-3" />
                            Add condition
                          </Button>
                        </div>
                      )
                    )}
                  </div>
                )}

                <div className="flex items-center gap-2 pt-1 border-t border-border">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleAddFilterCondition}
                    data-testid="add-filter-condition-button"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add filter
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={handleAddFilterGroup}
                    data-testid="add-filter-group-button"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add group
                  </Button>
                  {filters.items.length > 0 && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setFilters({ conjunction: "and", items: [] })}
                      className="ml-auto text-muted-foreground"
                    >
                      Clear
                    </Button>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Sort button & popover */}
          <div className="relative">
            <Button
              type="button"
              variant={sorts.length > 0 ? "default" : "outline"}
              size="sm"
              onClick={() => {
                setSortOpen((v) => !v);
                setFilterOpen(false);
                setGroupOpen(false);
              }}
              data-testid="view-sort-button"
            >
              <ArrowUpDown className="h-3.5 w-3.5" />
              Sort
              {sorts.length > 0 && (
                <span className="ml-1 rounded-full bg-primary/15 px-1.5 text-[10px]">
                  {sorts.length}
                </span>
              )}
            </Button>

            {sortOpen && (
              <div
                data-testid="sort-builder-popover"
                className="absolute left-0 top-full z-40 mt-1 w-80 rounded-lg border border-border bg-background p-3 shadow-xl space-y-2"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium">Sorts</span>
                  <button
                    type="button"
                    onClick={() => setSortOpen(false)}
                    className="rounded p-1 text-muted-foreground hover:bg-accent"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>

                {sorts.length === 0 ? (
                  <p className="text-xs text-muted-foreground">No sorts applied.</p>
                ) : (
                  <div className="space-y-1.5">
                    {sorts.map((sort, idx) => (
                      <div key={`${sort.propertyId}-${idx}`} className="flex items-center gap-1.5">
                        <select
                          aria-label="Sort property"
                          value={sort.propertyId}
                          onChange={(e) =>
                            setSorts(
                              sorts.map((s, i) =>
                                i === idx ? { ...s, propertyId: e.target.value } : s
                              )
                            )
                          }
                          className="h-7 flex-1 rounded border border-border bg-background px-1.5 text-xs"
                          data-testid="sort-property-select"
                        >
                          {properties.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name}
                            </option>
                          ))}
                        </select>
                        <select
                          aria-label="Sort direction"
                          value={sort.direction}
                          onChange={(e) =>
                            setSorts(
                              sorts.map((s, i) =>
                                i === idx
                                  ? { ...s, direction: e.target.value as "asc" | "desc" }
                                  : s
                              )
                            )
                          }
                          className="h-7 rounded border border-border bg-background px-1.5 text-xs"
                          data-testid="sort-direction-select"
                        >
                          <option value="asc">Ascending</option>
                          <option value="desc">Descending</option>
                        </select>
                        <button
                          type="button"
                          onClick={() => setSorts(sorts.filter((_, i) => i !== idx))}
                          aria-label="Remove sort"
                          className="rounded p-1 text-muted-foreground hover:bg-accent hover:text-destructive"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                <div className="flex items-center gap-2 pt-1 border-t border-border">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleAddSort}
                    data-testid="add-sort-rule-button"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add sort
                  </Button>
                  {sorts.length > 0 && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setSorts([])}
                      className="ml-auto text-muted-foreground"
                    >
                      Clear
                    </Button>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Group / Sub-group button & popover */}
          {groupableProps.length > 0 && (
            <div className="relative">
              <Button
                type="button"
                variant={view.config.groupByPropertyId ? "default" : "outline"}
                size="sm"
                onClick={() => {
                  setGroupOpen((v) => !v);
                  setFilterOpen(false);
                  setSortOpen(false);
                }}
                data-testid="view-group-button"
              >
                <Layers className="h-3.5 w-3.5" />
                Group
              </Button>

              {groupOpen && (
                <div
                  data-testid="group-builder-popover"
                  className="absolute left-0 top-full z-40 mt-1 w-64 rounded-lg border border-border bg-background p-3 shadow-xl space-y-2.5"
                >
                  <div className="space-y-1">
                    <label className="text-[11px] font-medium text-muted-foreground">
                      Group by
                    </label>
                    <select
                      aria-label="Group by property"
                      value={view.config.groupByPropertyId ?? ""}
                      onChange={(e) =>
                        void updateViewConfig(view.id, {
                          groupByPropertyId: e.target.value || null,
                        })
                      }
                      className="h-7 w-full rounded border border-border bg-background px-1.5 text-xs"
                      data-testid="group-by-select"
                    >
                      <option value="">None</option>
                      {groupableProps.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label className="text-[11px] font-medium text-muted-foreground">
                      Sub-group by
                    </label>
                    <select
                      aria-label="Sub-group by property"
                      value={view.config.subGroupByPropertyId ?? ""}
                      onChange={(e) =>
                        void updateViewConfig(view.id, {
                          subGroupByPropertyId: e.target.value || null,
                        })
                      }
                      className="h-7 w-full rounded border border-border bg-background px-1.5 text-xs"
                      data-testid="subgroup-by-select"
                    >
                      <option value="">None</option>
                      {groupableProps
                        .filter((p) => p.id !== view.config.groupByPropertyId)
                        .map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name}
                          </option>
                        ))}
                    </select>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Search box + row count */}
        <div className="flex items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={searchDraft}
              onChange={(e) => handleSearchChange(e.target.value)}
              placeholder="Search in view..."
              className="h-8 w-48 pl-7 text-xs"
              data-testid="view-search-input"
            />
          </div>
          <span className="text-xs text-muted-foreground" data-testid="view-total-count">
            {queryLoading ? (
              <Loader2 className="inline h-3.5 w-3.5 animate-spin" />
            ) : (
              `${totalCount} rows`
            )}
          </span>
        </div>
      </div>

      {/* Unsaved changes bar (shown when editing filters/sorts without edit rights) */}
      {hasUnsavedChanges && (
        <div
          data-testid="unsaved-view-bar"
          className="flex items-center justify-between rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-1.5 text-xs"
        >
          <span>Unsaved view changes (read-only mode)</span>
          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => resetViewChanges(view.id)}
              data-testid="reset-view-changes-button"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={!canEditView}
              onClick={() => void saveViewChanges(view.id)}
              title={
                !canEditView ? "You need member role or higher to save view changes" : undefined
              }
              data-testid="save-view-changes-button"
            >
              <Save className="h-3.5 w-3.5" />
              Save to view
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
