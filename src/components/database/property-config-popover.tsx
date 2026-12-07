"use client";

import * as React from "react";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  analyzePropertyDependencies,
  evaluateFormula,
  FORMULA_FUNCTIONS,
  parseFormula,
  propertyValueToScalar,
  type FormulaScalar,
} from "@/lib/database-formulas";
import {
  PROPERTY_TYPES,
  ROLLUP_FUNCTIONS,
  SELECT_COLORS,
  type NumberFormat,
  type PropertyType,
  type RollupFunction,
  type SelectColorId,
  type SelectOption,
} from "@/lib/database-properties";
import type { DbPropertyDTO, DbRowDTO } from "@/server/services/databases";
import type { WorkspaceDatabaseSummary } from "@/server/services/relations";

interface PropertyConfigPopoverProps {
  workspaceId: string;
  databaseId: string;
  property: DbPropertyDTO;
  allProperties?: DbPropertyDTO[];
  sampleRow?: DbRowDTO;
  onClose: () => void;
  onUpdated: () => Promise<void>;
}

export function PropertyConfigPopover({
  workspaceId,
  databaseId,
  property,
  allProperties = [],
  sampleRow,
  onClose,
  onUpdated,
}: PropertyConfigPopoverProps) {
  const [name, setName] = React.useState(property.name);
  const [selectedType, setSelectedType] = React.useState<PropertyType>(property.type);
  const [lossyPreview, setLossyPreview] = React.useState<{
    newType: PropertyType;
    lossyCount: number;
    nonEmptyRows: number;
  } | null>(null);
  const [options, setOptions] = React.useState<SelectOption[]>(property.config.options ?? []);
  const [newOptionName, setNewOptionName] = React.useState("");

  // Relation / Rollup / Formula config state
  const [workspaceDbs, setWorkspaceDbs] = React.useState<WorkspaceDatabaseSummary[]>([]);
  const [targetDbId, setTargetDbId] = React.useState(
    property.config.relationTargetDatabaseId ?? ""
  );
  const [twoWay, setTwoWay] = React.useState(Boolean(property.config.twoWay));
  const [rollupRelId, setRollupRelId] = React.useState(
    property.config.rollupRelationPropertyId ?? ""
  );
  const [rollupTargetPropId, setRollupTargetPropId] = React.useState(
    property.config.rollupTargetPropertyId ?? ""
  );
  const [rollupFn, setRollupFn] = React.useState<RollupFunction>(
    property.config.rollupFunction ?? "count"
  );
  const [formulaExpr, setFormulaExpr] = React.useState(property.config.formulaExpression ?? "");
  const [aiTemplate, setAiTemplate] = React.useState(
    property.config.aiPromptTemplate ?? "Summarize {{Title}}"
  );
  const [aiCostEstimate, setAiCostEstimate] = React.useState<{
    estimatedTokens: number;
    estimatedUsd: string;
  } | null>(null);
  const [aiRunning, setAiRunning] = React.useState(false);
  const [configError, setConfigError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (property.type !== "relation" && property.type !== "rollup") return;
    let cancelled = false;
    void fetch(`/api/workspaces/${workspaceId}/databases`).then(async (res) => {
      if (!res.ok || cancelled) return;
      const data = (await res.json()) as { databases: WorkspaceDatabaseSummary[] };
      if (!cancelled) setWorkspaceDbs(data.databases);
    });
    return () => {
      cancelled = true;
    };
  }, [property.type, workspaceId]);

  const formulaParsed = React.useMemo(
    () => (property.type === "formula" ? parseFormula(formulaExpr) : null),
    [property.type, formulaExpr]
  );

  const formulaPreview = React.useMemo((): { value: FormulaScalar; error?: string } | null => {
    if (property.type !== "formula" || !formulaExpr.trim()) return null;
    if (formulaParsed?.error) return { value: null, error: formulaParsed.error };
    const nextProps = allProperties.map((p) =>
      p.id === property.id ? { ...p, config: { ...p.config, formulaExpression: formulaExpr } } : p
    );
    const { cycleError } = analyzePropertyDependencies(nextProps);
    if (cycleError) return { value: null, error: cycleError };

    const map = new Map<string, FormulaScalar>();
    if (sampleRow) {
      for (const p of allProperties) {
        map.set(p.name, propertyValueToScalar(sampleRow.properties[p.id]));
      }
    }
    return evaluateFormula(formulaExpr, map);
  }, [property.type, property.id, formulaExpr, formulaParsed, allProperties, sampleRow]);

  async function saveRelationConfig() {
    if (!targetDbId) return;
    setConfigError(null);
    const res = await fetch(
      `/api/workspaces/${workspaceId}/databases/${databaseId}/properties/${property.id}`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          config: {
            ...property.config,
            relationTargetDatabaseId: targetDbId,
            twoWay,
          },
        }),
      }
    );
    if (!res.ok) {
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      setConfigError(data.error ?? "Failed to save relation");
      return;
    }
    await onUpdated();
    onClose();
  }

  async function saveRollupConfig() {
    if (!rollupRelId || !rollupTargetPropId) return;
    setConfigError(null);
    const res = await fetch(
      `/api/workspaces/${workspaceId}/databases/${databaseId}/properties/${property.id}`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          config: {
            ...property.config,
            rollupRelationPropertyId: rollupRelId,
            rollupTargetPropertyId: rollupTargetPropId,
            rollupFunction: rollupFn,
          },
        }),
      }
    );
    if (!res.ok) {
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      setConfigError(data.error ?? "Failed to save rollup");
      return;
    }
    await onUpdated();
    onClose();
  }

  async function saveFormulaConfig() {
    setConfigError(null);
    const res = await fetch(
      `/api/workspaces/${workspaceId}/databases/${databaseId}/properties/${property.id}`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          config: {
            ...property.config,
            formulaExpression: formulaExpr,
          },
        }),
      }
    );
    if (!res.ok) {
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      setConfigError(data.error ?? "Failed to save formula");
      return;
    }
    await onUpdated();
    onClose();
  }

  async function saveName() {
    const trimmed = name.trim();
    if (!trimmed || trimmed === property.name) return;
    await fetch(
      `/api/workspaces/${workspaceId}/databases/${databaseId}/properties/${property.id}`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: trimmed }),
      }
    );
    await onUpdated();
  }

  async function handleTypeSelect(nextType: PropertyType) {
    setSelectedType(nextType);
    if (nextType === property.type) {
      setLossyPreview(null);
      return;
    }

    const res = await fetch(
      `/api/workspaces/${workspaceId}/databases/${databaseId}/properties/${property.id}/change-type`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ newType: nextType, preview: true }),
      }
    );
    if (res.ok) {
      const data = (await res.json()) as { lossyCount: number; nonEmptyRows: number };
      if (data.lossyCount > 0) {
        setLossyPreview({
          newType: nextType,
          lossyCount: data.lossyCount,
          nonEmptyRows: data.nonEmptyRows,
        });
        return;
      }
    }
    await applyTypeChange(nextType);
  }

  async function applyTypeChange(nextType: PropertyType) {
    await fetch(
      `/api/workspaces/${workspaceId}/databases/${databaseId}/properties/${property.id}/change-type`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ newType: nextType, preview: false }),
      }
    );
    setLossyPreview(null);
    await onUpdated();
    onClose();
  }

  async function saveOptions(nextOptions: SelectOption[]) {
    setOptions(nextOptions);
    await fetch(
      `/api/workspaces/${workspaceId}/databases/${databaseId}/properties/${property.id}`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ config: { ...property.config, options: nextOptions } }),
      }
    );
    await onUpdated();
  }

  async function handleNumberFormat(format: NumberFormat) {
    await fetch(
      `/api/workspaces/${workspaceId}/databases/${databaseId}/properties/${property.id}`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ config: { ...property.config, format } }),
      }
    );
    await onUpdated();
  }

  async function handleDelete() {
    await fetch(
      `/api/workspaces/${workspaceId}/databases/${databaseId}/properties/${property.id}`,
      { method: "DELETE" }
    );
    await onUpdated();
    onClose();
  }

  const isSelectType = property.type === "select" || property.type === "multi_select";

  return (
    <div
      data-testid={`property-config-${property.id}`}
      className="absolute left-0 top-full z-50 mt-1 w-72 rounded-lg border border-border bg-background p-3 shadow-xl space-y-3"
    >
      <div className="space-y-1">
        <label className="text-[11px] font-medium text-muted-foreground">Name</label>
        <div className="flex gap-1">
          <Input
            value={name}
            onChange={(e) => setName(e.target.value)}
            onBlur={() => void saveName()}
            onKeyDown={(e) => {
              if (e.key === "Enter") void saveName();
            }}
            className="h-7 text-xs"
          />
        </div>
      </div>

      {property.type !== "title" && (
        <div className="space-y-1">
          <label className="text-[11px] font-medium text-muted-foreground">Type</label>
          <select
            value={selectedType}
            onChange={(e) => void handleTypeSelect(e.target.value as PropertyType)}
            data-testid={`property-type-select-${property.id}`}
            className="h-7 w-full rounded-md border border-border bg-background px-2 text-xs"
          >
            {PROPERTY_TYPES.filter((t) => t !== "title").map((t) => (
              <option key={t} value={t}>
                {t.replace(/_/g, " ")}
              </option>
            ))}
          </select>

          {lossyPreview && (
            <div className="rounded border border-amber-500/40 bg-amber-500/10 p-2 text-xs space-y-1.5">
              <p>
                Converting to <strong>{lossyPreview.newType}</strong> will clear{" "}
                <strong>{lossyPreview.lossyCount}</strong> of {lossyPreview.nonEmptyRows} non-empty
                values.
              </p>
              <div className="flex gap-1.5">
                <Button
                  type="button"
                  size="sm"
                  onClick={() => void applyTypeChange(lossyPreview.newType)}
                >
                  Confirm
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    setSelectedType(property.type);
                    setLossyPreview(null);
                  }}
                >
                  Cancel
                </Button>
              </div>
            </div>
          )}
        </div>
      )}

      {property.type === "number" && (
        <div className="space-y-1">
          <label className="text-[11px] font-medium text-muted-foreground">Number format</label>
          <select
            value={property.config.format ?? "number"}
            onChange={(e) => void handleNumberFormat(e.target.value as NumberFormat)}
            className="h-7 w-full rounded-md border border-border bg-background px-2 text-xs"
          >
            <option value="number">Number</option>
            <option value="percent">Percent (%)</option>
            <option value="currency">Currency (USD)</option>
          </select>
        </div>
      )}

      {isSelectType && (
        <div className="space-y-1.5 border-t border-border pt-2">
          <div className="text-[11px] font-medium text-muted-foreground">Options</div>
          <div className="max-h-36 space-y-1 overflow-y-auto">
            {options.map((opt, idx) => (
              <div key={opt.id} className="flex items-center gap-1">
                <Input
                  value={opt.name}
                  onChange={(e) => {
                    const next = options.map((o) =>
                      o.id === opt.id ? { ...o, name: e.target.value } : o
                    );
                    setOptions(next);
                  }}
                  onBlur={() => void saveOptions(options)}
                  className="h-6 flex-1 text-xs"
                />
                <select
                  aria-label="Option color"
                  value={opt.color}
                  onChange={(e) => {
                    const next = options.map((o) =>
                      o.id === opt.id ? { ...o, color: e.target.value as SelectColorId } : o
                    );
                    void saveOptions(next);
                  }}
                  className="h-6 rounded border border-border bg-background text-[11px]"
                >
                  {SELECT_COLORS.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={idx === 0}
                  onClick={() => {
                    if (idx === 0) return;
                    const next = [...options];
                    const [moved] = next.splice(idx, 1);
                    next.splice(idx - 1, 0, moved!);
                    void saveOptions(next);
                  }}
                  className="p-0.5 text-muted-foreground disabled:opacity-30 cursor-pointer"
                >
                  <ArrowUp className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  disabled={idx === options.length - 1}
                  onClick={() => {
                    if (idx === options.length - 1) return;
                    const next = [...options];
                    const [moved] = next.splice(idx, 1);
                    next.splice(idx + 1, 0, moved!);
                    void saveOptions(next);
                  }}
                  className="p-0.5 text-muted-foreground disabled:opacity-30 cursor-pointer"
                >
                  <ArrowDown className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  onClick={() => void saveOptions(options.filter((o) => o.id !== opt.id))}
                  className="p-0.5 text-red-500 cursor-pointer"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            ))}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              const trimmed = newOptionName.trim();
              if (!trimmed) return;
              const color = SELECT_COLORS[options.length % SELECT_COLORS.length]?.id ?? "gray";
              const next: SelectOption[] = [
                ...options,
                { id: crypto.randomUUID(), name: trimmed, color },
              ];
              setNewOptionName("");
              void saveOptions(next);
            }}
            className="flex gap-1"
          >
            <Input
              value={newOptionName}
              onChange={(e) => setNewOptionName(e.target.value)}
              placeholder="New option..."
              className="h-7 text-xs"
            />
            <Button type="submit" size="icon" className="h-7 w-7">
              <Plus className="h-3.5 w-3.5" />
            </Button>
          </form>
        </div>
      )}

      {property.type === "relation" && (
        <div className="space-y-2 border-t border-border pt-2" data-testid="relation-config-panel">
          <label className="text-[11px] font-medium text-muted-foreground">Target database</label>
          <select
            aria-label="Target database"
            value={targetDbId}
            onChange={(e) => setTargetDbId(e.target.value)}
            data-testid="relation-target-db-select"
            className="h-7 w-full rounded border border-border bg-background px-1.5 text-xs"
          >
            <option value="">Choose database...</option>
            {workspaceDbs.map((db) => (
              <option key={db.id} value={db.id}>
                {db.icon ?? "🗃️"} {db.title}
              </option>
            ))}
          </select>
          <label className="flex items-center gap-2 text-xs cursor-pointer">
            <input
              type="checkbox"
              checked={twoWay}
              onChange={(e) => setTwoWay(e.target.checked)}
              data-testid="relation-two-way-checkbox"
            />
            <span>Show on target database (two-way)</span>
          </label>
          {configError && <p className="text-[11px] text-red-500">{configError}</p>}
          <Button
            type="button"
            size="sm"
            onClick={() => void saveRelationConfig()}
            data-testid="relation-config-save"
          >
            Save relation
          </Button>
        </div>
      )}

      {property.type === "rollup" && (
        <div className="space-y-2 border-t border-border pt-2" data-testid="rollup-config-panel">
          <label className="text-[11px] font-medium text-muted-foreground">Relation</label>
          <select
            aria-label="Rollup relation"
            value={rollupRelId}
            onChange={(e) => setRollupRelId(e.target.value)}
            data-testid="rollup-relation-select"
            className="h-7 w-full rounded border border-border bg-background px-1.5 text-xs"
          >
            <option value="">Choose relation...</option>
            {allProperties
              .filter((p) => p.type === "relation")
              .map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
          </select>

          {(() => {
            const relProp = allProperties.find((p) => p.id === rollupRelId);
            const targetDb = workspaceDbs.find(
              (d) => d.id === relProp?.config.relationTargetDatabaseId
            );
            const targetProps = targetDb?.properties ?? [];
            return (
              <>
                <label className="text-[11px] font-medium text-muted-foreground">
                  Target property
                </label>
                <select
                  aria-label="Rollup target property"
                  value={rollupTargetPropId}
                  onChange={(e) => setRollupTargetPropId(e.target.value)}
                  data-testid="rollup-target-prop-select"
                  className="h-7 w-full rounded border border-border bg-background px-1.5 text-xs"
                >
                  <option value="">Choose property...</option>
                  {targetProps.map((tp) => (
                    <option key={tp.id} value={tp.id}>
                      {tp.name}
                    </option>
                  ))}
                </select>
              </>
            );
          })()}

          <label className="text-[11px] font-medium text-muted-foreground">Calculate</label>
          <select
            aria-label="Rollup function"
            value={rollupFn}
            onChange={(e) => setRollupFn(e.target.value as RollupFunction)}
            data-testid="rollup-function-select"
            className="h-7 w-full rounded border border-border bg-background px-1.5 text-xs"
          >
            {ROLLUP_FUNCTIONS.map((fn) => (
              <option key={fn} value={fn}>
                {fn.replace(/_/g, " ")}
              </option>
            ))}
          </select>

          {configError && <p className="text-[11px] text-red-500">{configError}</p>}
          <Button
            type="button"
            size="sm"
            onClick={() => void saveRollupConfig()}
            data-testid="rollup-config-save"
          >
            Save rollup
          </Button>
        </div>
      )}

      {property.type === "formula" && (
        <div className="space-y-2 border-t border-border pt-2" data-testid="formula-config-panel">
          <label className="text-[11px] font-medium text-muted-foreground">Formula</label>
          <Input
            value={formulaExpr}
            onChange={(e) => setFormulaExpr(e.target.value)}
            placeholder='e.g. prop("Points") * 2'
            data-testid="formula-expression-input"
            className="h-8 font-mono text-xs"
          />

          {/* Autocomplete chips */}
          <div className="flex flex-wrap gap-1 max-h-24 overflow-y-auto">
            {allProperties
              .filter((p) => p.id !== property.id)
              .map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setFormulaExpr((prev) => `${prev}prop("${p.name}")`)}
                  className="rounded border border-border bg-muted/40 px-1.5 py-0.5 text-[10px] hover:bg-accent cursor-pointer"
                >
                  prop(&quot;{p.name}&quot;)
                </button>
              ))}
            {FORMULA_FUNCTIONS.filter((fn) => fn !== "prop").map((fn) => (
              <button
                key={fn}
                type="button"
                onClick={() => setFormulaExpr((prev) => `${prev}${fn}(`)}
                className="rounded border border-border px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground hover:bg-accent cursor-pointer"
              >
                {fn}()
              </button>
            ))}
          </div>

          {formulaPreview?.error ? (
            <p className="text-[11px] text-red-500" data-testid="formula-preview-error">
              {formulaPreview.error}
            </p>
          ) : (
            formulaPreview && (
              <p className="text-[11px] text-muted-foreground" data-testid="formula-preview-value">
                Preview:{" "}
                <span className="font-medium text-foreground">
                  {String(formulaPreview.value ?? "—")}
                </span>
              </p>
            )
          )}

          {configError && <p className="text-[11px] text-red-500">{configError}</p>}
          <Button
            type="button"
            size="sm"
            disabled={Boolean(formulaPreview?.error)}
            onClick={() => void saveFormulaConfig()}
            data-testid="formula-config-save"
          >
            Save formula
          </Button>
        </div>
      )}

      {property.type === "ai_autofill" && (
        <div className="space-y-2 border-t border-border pt-2">
          <div className="text-[11px] font-medium text-muted-foreground">
            AI Autofill Prompt Template
          </div>
          <Input
            value={aiTemplate}
            onChange={(e) => setAiTemplate(e.target.value)}
            placeholder="e.g. Summarize {{Title}}"
            data-testid="ai-autofill-template-input"
          />
          <div className="flex flex-wrap gap-1.5">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={async () => {
                await fetch(
                  `/api/workspaces/${workspaceId}/databases/${databaseId}/properties/${property.id}`,
                  {
                    method: "PATCH",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ config: { aiPromptTemplate: aiTemplate } }),
                  }
                );
                const estRes = await fetch(
                  `/api/workspaces/${workspaceId}/databases/${databaseId}/ai-autofill`,
                  {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ propertyId: property.id, estimateOnly: true }),
                  }
                );
                if (estRes.ok) {
                  const data = (await estRes.json()) as {
                    estimatedTokens: number;
                    estimatedUsd: string;
                  };
                  setAiCostEstimate(data);
                }
              }}
              data-testid="ai-autofill-estimate-button"
            >
              Save &amp; Estimate
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={aiRunning}
              onClick={async () => {
                setAiRunning(true);
                try {
                  await fetch(
                    `/api/workspaces/${workspaceId}/databases/${databaseId}/properties/${property.id}`,
                    {
                      method: "PATCH",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({ config: { aiPromptTemplate: aiTemplate } }),
                    }
                  );
                  const res = await fetch(
                    `/api/workspaces/${workspaceId}/databases/${databaseId}/ai-autofill`,
                    {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({ propertyId: property.id }),
                    }
                  );
                  if (res.ok) {
                    onUpdated();
                    onClose();
                  }
                } finally {
                  setAiRunning(false);
                }
              }}
              data-testid="ai-autofill-run-all"
            >
              {aiRunning ? "Running..." : "Run on all rows"}
            </Button>
          </div>
          {aiCostEstimate && (
            <p data-testid="ai-autofill-cost" className="text-[11px] text-muted-foreground">
              Est. {aiCostEstimate.estimatedTokens} tokens ({aiCostEstimate.estimatedUsd})
            </p>
          )}
        </div>
      )}

      {property.type !== "title" && (
        <div className="border-t border-border pt-2">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => void handleDelete()}
            className="w-full justify-start text-xs text-red-600 hover:bg-red-500/10"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Delete property
          </Button>
        </div>
      )}
    </div>
  );
}
