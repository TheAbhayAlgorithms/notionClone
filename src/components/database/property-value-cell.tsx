"use client";

import * as React from "react";
import { Paperclip, Plus, X } from "lucide-react";
import { RelationPicker } from "@/components/database/relation-picker";
import { Input } from "@/components/ui/input";
import {
  formatNumberProperty,
  SELECT_COLORS,
  type DatePropertyData,
  type FileAttachment,
  type PropertyValue,
  type SelectOption,
} from "@/lib/database-properties";
import type { DbMemberDTO, DbPropertyDTO } from "@/server/services/databases";
import type { RelatedPageSummary } from "@/server/services/relations";

function getOptionColors(colorId: string) {
  return SELECT_COLORS.find((c) => c.id === colorId) ?? SELECT_COLORS[0];
}

interface PropertyValueCellProps {
  property: DbPropertyDTO;
  value: PropertyValue;
  members: DbMemberDTO[];
  workspaceId: string;
  rowId: string;
  onChange: (nextValue: unknown) => void;
  onChangeRelations?: (targetPageIds: string[]) => void;
  relatedPages?: Record<string, RelatedPageSummary>;
  onCreateSelectOption?: (propertyId: string, name: string) => Promise<SelectOption | null>;
}

export function PropertyValueCell({
  property,
  value,
  members,
  workspaceId,
  rowId,
  onChange,
  onChangeRelations,
  relatedPages = {},
  onCreateSelectOption,
}: PropertyValueCellProps) {
  const [selectOpen, setSelectOpen] = React.useState(false);
  const [newOptionName, setNewOptionName] = React.useState("");
  const [uploadingFile, setUploadingFile] = React.useState(false);

  const options = property.config.options ?? [];

  if (property.type === "relation") {
    const linkedIds = value.type === "relation" ? value.value : [];
    return (
      <RelationPicker
        workspaceId={workspaceId}
        targetDatabaseId={property.config.relationTargetDatabaseId ?? ""}
        selectedIds={linkedIds}
        relatedPages={relatedPages}
        onChange={(nextIds) => {
          if (onChangeRelations) onChangeRelations(nextIds);
          else onChange(nextIds);
        }}
      />
    );
  }

  if (property.type === "rollup") {
    const raw = value.type === "rollup" ? value.value : null;
    if (Array.isArray(raw)) {
      return (
        <div className="flex flex-wrap gap-1" data-testid={`prop-val-${property.id}`}>
          {raw.length === 0 ? (
            <span className="text-xs text-muted-foreground">—</span>
          ) : (
            raw.map((item, idx) => (
              <span key={`${item}-${idx}`} className="rounded bg-muted px-1.5 py-0.5 text-[11px]">
                {item}
              </span>
            ))
          )}
        </div>
      );
    }
    return (
      <span className="text-xs font-medium" data-testid={`prop-val-${property.id}`}>
        {raw === null || raw === "" ? "—" : String(raw)}
      </span>
    );
  }

  if (property.type === "formula") {
    const raw = value.type === "formula" ? value.value : null;
    return (
      <span className="text-xs font-medium" data-testid={`prop-val-${property.id}`}>
        {raw === null || raw === "" ? "—" : String(raw)}
      </span>
    );
  }

  if (property.type === "created_time" || property.type === "last_edited_time") {
    const iso =
      value.type === "created_time" || value.type === "last_edited_time" ? value.value : null;
    return (
      <span className="text-xs text-muted-foreground" data-testid={`prop-val-${property.id}`}>
        {iso ? new Date(iso).toLocaleString() : "—"}
      </span>
    );
  }

  if (property.type === "created_by") {
    const uid = value.type === "created_by" ? value.value : null;
    const member = members.find((m) => m.userId === uid);
    return (
      <span className="text-xs text-muted-foreground" data-testid={`prop-val-${property.id}`}>
        {member ? (member.name ?? member.email) : "—"}
      </span>
    );
  }

  if (property.type === "checkbox") {
    const checked = value.type === "checkbox" ? value.value : false;
    return (
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        aria-label={property.name}
        data-testid={`prop-input-${property.id}`}
        className="h-4 w-4 cursor-pointer accent-foreground"
      />
    );
  }

  if (property.type === "number") {
    const numVal = value.type === "number" ? value.value : null;
    return (
      <div className="flex items-center gap-1.5">
        <Input
          type="number"
          step="any"
          defaultValue={numVal ?? ""}
          onBlur={(e) => {
            const raw = e.target.value.trim();
            onChange(raw === "" ? null : Number(raw));
          }}
          placeholder="Empty"
          data-testid={`prop-input-${property.id}`}
          className="h-7 w-28 text-xs"
        />
        {numVal !== null && property.config.format !== "number" && (
          <span className="text-[11px] text-muted-foreground">
            {formatNumberProperty(numVal, property.config)}
          </span>
        )}
      </div>
    );
  }

  if (
    property.type === "title" ||
    property.type === "text" ||
    property.type === "url" ||
    property.type === "email" ||
    property.type === "phone"
  ) {
    const strVal =
      value.type === "title" || value.type === "text"
        ? value.value
        : value.type === "url" || value.type === "email" || value.type === "phone"
          ? (value.value ?? "")
          : "";
    const inputType =
      property.type === "url"
        ? "url"
        : property.type === "email"
          ? "email"
          : property.type === "phone"
            ? "tel"
            : "text";

    return (
      <Input
        type={inputType}
        defaultValue={strVal}
        key={`${rowId}-${property.id}-${strVal}`}
        onBlur={(e) => {
          if (e.target.value !== strVal) {
            onChange(e.target.value);
          }
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            (e.target as HTMLInputElement).blur();
          }
        }}
        placeholder={property.type === "title" ? "Untitled" : "Empty"}
        data-testid={`prop-input-${property.id}`}
        className="h-7 text-xs"
      />
    );
  }

  if (property.type === "date") {
    const dateVal: DatePropertyData | null = value.type === "date" ? value.value : null;
    const includeTime = Boolean(dateVal?.includeTime);
    const hasEnd = Boolean(dateVal?.end);
    const inputType = includeTime ? "datetime-local" : "date";

    return (
      <div className="flex flex-wrap items-center gap-1.5" data-testid={`prop-date-${property.id}`}>
        <Input
          type={inputType}
          value={dateVal?.start ?? ""}
          onChange={(e) => {
            const start = e.target.value;
            if (!start) {
              onChange(null);
            } else {
              onChange({
                start,
                end: dateVal?.end ?? null,
                includeTime,
              });
            }
          }}
          data-testid={`prop-input-${property.id}`}
          className="h-7 w-40 text-xs"
        />
        {hasEnd && dateVal && (
          <Input
            type={inputType}
            value={dateVal.end ?? ""}
            onChange={(e) =>
              onChange({
                start: dateVal.start,
                end: e.target.value || null,
                includeTime,
              })
            }
            className="h-7 w-40 text-xs"
          />
        )}
        <button
          type="button"
          onClick={() => {
            if (!dateVal?.start) return;
            onChange({
              start: dateVal.start,
              end: hasEnd ? null : dateVal.start,
              includeTime,
            });
          }}
          className="rounded border border-border px-1.5 py-0.5 text-[10px] text-muted-foreground hover:bg-accent cursor-pointer"
        >
          {hasEnd ? "Remove end" : "+ End"}
        </button>
        <button
          type="button"
          onClick={() => {
            if (!dateVal?.start) return;
            const nextTime = !includeTime;
            const nextStart = nextTime
              ? dateVal.start.includes("T")
                ? dateVal.start
                : `${dateVal.start}T09:00`
              : dateVal.start.slice(0, 10);
            onChange({
              start: nextStart,
              end: dateVal.end ?? null,
              includeTime: nextTime,
            });
          }}
          className="rounded border border-border px-1.5 py-0.5 text-[10px] text-muted-foreground hover:bg-accent cursor-pointer"
        >
          {includeTime ? "Date only" : "+ Time"}
        </button>
      </div>
    );
  }

  if (property.type === "select" || property.type === "multi_select") {
    const selectedIds =
      value.type === "select"
        ? value.value
          ? [value.value]
          : []
        : value.type === "multi_select"
          ? value.value
          : [];

    async function handleCreateOption(e: React.FormEvent) {
      e.preventDefault();
      const trimmed = newOptionName.trim();
      if (!trimmed || !onCreateSelectOption) return;
      const created = await onCreateSelectOption(property.id, trimmed);
      if (created) {
        setNewOptionName("");
        if (property.type === "select") {
          onChange(created.id);
          setSelectOpen(false);
        } else {
          onChange([...selectedIds, created.id]);
        }
      }
    }

    function toggleOption(optionId: string) {
      if (property.type === "select") {
        onChange(selectedIds.includes(optionId) ? null : optionId);
        setSelectOpen(false);
      } else {
        const next = selectedIds.includes(optionId)
          ? selectedIds.filter((id) => id !== optionId)
          : [...selectedIds, optionId];
        onChange(next);
      }
    }

    return (
      <div className="relative">
        <button
          type="button"
          onClick={() => setSelectOpen((prev) => !prev)}
          data-testid={`prop-select-trigger-${property.id}`}
          className="flex min-h-7 flex-wrap items-center gap-1 rounded border border-border/70 px-2 py-0.5 text-xs hover:bg-accent/50 cursor-pointer"
        >
          {selectedIds.length === 0 ? (
            <span className="text-muted-foreground">Select...</span>
          ) : (
            selectedIds.map((id) => {
              const opt = options.find((o) => o.id === id);
              if (!opt) return null;
              const palette = getOptionColors(opt.color);
              return (
                <span
                  key={opt.id}
                  className="rounded px-1.5 py-0.5 text-[11px] font-medium"
                  style={{ backgroundColor: palette.bg, color: palette.text }}
                >
                  {opt.name}
                </span>
              );
            })
          )}
        </button>

        {selectOpen && (
          <div className="absolute left-0 top-full z-40 mt-1 w-56 rounded-lg border border-border bg-background p-2 shadow-xl space-y-2">
            <div className="max-h-40 space-y-1 overflow-y-auto">
              {options.map((opt) => {
                const palette = getOptionColors(opt.color);
                const active = selectedIds.includes(opt.id);
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => toggleOption(opt.id)}
                    className="flex w-full items-center justify-between rounded px-2 py-1 text-xs hover:bg-accent cursor-pointer"
                  >
                    <span
                      className="rounded px-1.5 py-0.5 font-medium"
                      style={{ backgroundColor: palette.bg, color: palette.text }}
                    >
                      {opt.name}
                    </span>
                    {active && <span className="text-[11px]">✓</span>}
                  </button>
                );
              })}
            </div>

            {onCreateSelectOption && (
              <form
                onSubmit={handleCreateOption}
                className="flex gap-1 border-t border-border pt-1.5"
              >
                <Input
                  value={newOptionName}
                  onChange={(e) => setNewOptionName(e.target.value)}
                  placeholder="Create option..."
                  data-testid={`prop-select-create-${property.id}`}
                  className="h-7 text-xs"
                />
                <button
                  type="submit"
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded bg-foreground text-background cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </form>
            )}
          </div>
        )}
      </div>
    );
  }

  if (property.type === "person") {
    const selectedIds = value.type === "person" ? value.value : [];
    return (
      <div className="flex flex-wrap items-center gap-1">
        {selectedIds.map((uid) => {
          const m = members.find((mem) => mem.userId === uid);
          return (
            <span
              key={uid}
              className="inline-flex items-center gap-1 rounded bg-muted px-1.5 py-0.5 text-[11px]"
            >
              {m?.name ?? m?.email ?? uid}
              <button
                type="button"
                onClick={() => onChange(selectedIds.filter((id) => id !== uid))}
                className="cursor-pointer"
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          );
        })}
        <select
          aria-label={`Add person to ${property.name}`}
          value=""
          onChange={(e) => {
            const uid = e.target.value;
            if (uid && !selectedIds.includes(uid)) {
              onChange([...selectedIds, uid]);
            }
          }}
          data-testid={`prop-input-${property.id}`}
          className="h-7 rounded border border-border bg-background px-1.5 text-xs"
        >
          <option value="">+ Person</option>
          {members.map((m) => (
            <option key={m.userId} value={m.userId}>
              {m.name ?? m.email}
            </option>
          ))}
        </select>
      </div>
    );
  }

  if (property.type === "files") {
    const files: FileAttachment[] = value.type === "files" ? value.value : [];

    async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
      const file = e.target.files?.[0];
      if (!file) return;
      setUploadingFile(true);
      try {
        const formData = new FormData();
        formData.append("file", file);
        const res = await fetch(`/api/workspaces/${workspaceId}/pages/${rowId}/assets`, {
          method: "POST",
          body: formData,
        });
        if (res.ok) {
          const data = (await res.json()) as { url: string };
          onChange([...files, { name: file.name, url: data.url, mime: file.type }]);
        }
      } finally {
        setUploadingFile(false);
        e.target.value = "";
      }
    }

    return (
      <div className="flex flex-wrap items-center gap-1.5">
        {files.map((f, idx) => (
          <span
            key={`${f.url}-${idx}`}
            className="inline-flex items-center gap-1 rounded border border-border bg-muted/40 px-1.5 py-0.5 text-[11px]"
          >
            <a href={f.url} target="_blank" rel="noopener noreferrer" className="hover:underline">
              {f.name}
            </a>
            <button
              type="button"
              onClick={() => onChange(files.filter((_, i) => i !== idx))}
              className="cursor-pointer"
            >
              <X className="h-3 w-3" />
            </button>
          </span>
        ))}
        <label className="inline-flex h-7 cursor-pointer items-center gap-1 rounded border border-border px-2 text-xs hover:bg-accent">
          <Paperclip className="h-3 w-3" />
          <span>{uploadingFile ? "Uploading..." : "Upload"}</span>
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif"
            className="hidden"
            onChange={handleFileUpload}
            data-testid={`prop-input-${property.id}`}
          />
        </label>
      </div>
    );
  }

  return null;
}
