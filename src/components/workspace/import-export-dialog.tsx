"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, CheckCircle2, Download, FileUp, Loader2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { PropertyType } from "@/lib/database-properties";
import type { CsvColumnMapping, CsvPreviewResult } from "@/lib/import-export/csv";
import type { TransferJobDTO } from "@/server/services/import-export";

interface ImportExportDialogProps {
  open: boolean;
  onClose: () => void;
  workspaceId: string;
}

const IMPORTABLE_TYPES: PropertyType[] = [
  "title",
  "text",
  "number",
  "select",
  "multi_select",
  "date",
  "checkbox",
  "url",
  "email",
  "phone",
];

export function ImportExportDialog({ open, onClose, workspaceId }: ImportExportDialogProps) {
  const router = useRouter();
  const [tab, setTab] = React.useState<"export" | "import">("export");
  const [exportFormat, setExportFormat] = React.useState<"markdown" | "html" | "pdf" | "json">(
    "markdown"
  );
  const [importFormat, setImportFormat] = React.useState<
    "markdown" | "html" | "csv" | "notion_zip"
  >("markdown");
  const [fileName, setFileName] = React.useState("");
  const [textContent, setTextContent] = React.useState("");
  const [selectedFile, setSelectedFile] = React.useState<File | null>(null);
  const [csvPreview, setCsvPreview] = React.useState<CsvPreviewResult | null>(null);
  const [csvMappings, setCsvMappings] = React.useState<CsvColumnMapping[]>([]);
  const [databaseTitle, setDatabaseTitle] = React.useState("");
  const [job, setJob] = React.useState<TransferJobDTO | null>(null);
  const [busy, setBusy] = React.useState(false);

  React.useEffect(() => {
    if (!open || !job || (job.status !== "queued" && job.status !== "running")) return;
    const timer = window.setInterval(async () => {
      const res = await fetch(`/api/workspaces/${workspaceId}/transfers/${job.id}`);
      if (res.ok) {
        const data = (await res.json()) as { job: TransferJobDTO };
        setJob(data.job);
      }
    }, 400);
    return () => window.clearInterval(timer);
  }, [open, job, workspaceId]);

  if (!open) return null;

  async function handleStartWorkspaceExport() {
    setBusy(true);
    setJob(null);
    try {
      const res = await fetch(`/api/workspaces/${workspaceId}/export`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ format: exportFormat }),
      });
      if (res.ok) {
        const data = (await res.json()) as { job: TransferJobDTO };
        setJob(data.job);
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setSelectedFile(file);
    setFileName(file.name);
    setCsvPreview(null);

    if (importFormat !== "notion_zip") {
      const text = await file.text();
      setTextContent(text);
      if (importFormat === "csv") {
        setDatabaseTitle(file.name.replace(/\.csv$/i, ""));
        await runCsvPreview(text);
      }
    }
  }

  async function runCsvPreview(csvText: string) {
    const res = await fetch(`/api/workspaces/${workspaceId}/import`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "preview_csv",
        format: "csv",
        fileName: fileName || "import.csv",
        contentText: csvText,
      }),
    });
    if (res.ok) {
      const data = (await res.json()) as { preview: CsvPreviewResult };
      setCsvPreview(data.preview);
      setCsvMappings(
        data.preview.columns.map((c, idx) => ({
          column: c.column,
          propertyName: c.column,
          type: c.inferredType,
          isTitle: idx === 0,
        }))
      );
    }
  }

  async function handleStartImport() {
    setBusy(true);
    setJob(null);
    try {
      let res: Response;
      if (importFormat === "notion_zip" && selectedFile) {
        const form = new FormData();
        form.set("format", "notion_zip");
        form.set("file", selectedFile);
        res = await fetch(`/api/workspaces/${workspaceId}/import`, {
          method: "POST",
          body: form,
        });
      } else {
        res = await fetch(`/api/workspaces/${workspaceId}/import`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "import",
            format: importFormat,
            fileName: fileName || `import.${importFormat}`,
            contentText: textContent,
            databaseTitle: databaseTitle || undefined,
            csvMappings: importFormat === "csv" ? csvMappings : undefined,
          }),
        });
      }

      if (res.ok) {
        const data = (await res.json()) as { job: TransferJobDTO };
        setJob(data.job);
        router.refresh();
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      onClick={onClose}
      data-testid="import-export-backdrop"
    >
      <div
        role="dialog"
        aria-label="Import and Export"
        data-testid="import-export-dialog"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl rounded-lg border border-border bg-background shadow-xl"
      >
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <div className="flex items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant={tab === "export" ? "outline" : "ghost"}
              data-testid="tab-export"
              onClick={() => {
                setTab("export");
                setJob(null);
              }}
            >
              <Download className="h-3.5 w-3.5" />
              Export Workspace
            </Button>
            <Button
              type="button"
              size="sm"
              variant={tab === "import" ? "outline" : "ghost"}
              data-testid="tab-import"
              onClick={() => {
                setTab("import");
                setJob(null);
              }}
            >
              <FileUp className="h-3.5 w-3.5" />
              Import
            </Button>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Close import export dialog"
            onClick={onClose}
          >
            <X className="h-4 w-4" />
          </Button>
        </div>

        <div className="space-y-4 p-4 text-sm">
          {tab === "export" ? (
            <div className="space-y-3">
              <p className="text-xs text-muted-foreground">
                Export all pages, child page folders, images, and databases as a zip archive.
              </p>
              <div className="flex items-center gap-2">
                <select
                  value={exportFormat}
                  onChange={(e) =>
                    setExportFormat(e.target.value as "markdown" | "html" | "pdf" | "json")
                  }
                  data-testid="workspace-export-format"
                  className="h-9 rounded-md border border-border bg-background px-2.5 text-sm"
                >
                  <option value="markdown">Markdown &amp; CSV (Zip)</option>
                  <option value="html">HTML &amp; CSV (Zip)</option>
                  <option value="pdf">PDF (Zip)</option>
                  <option value="json">JSON Full Fidelity (Zip)</option>
                </select>
                <Button
                  type="button"
                  disabled={busy}
                  data-testid="start-workspace-export-button"
                  onClick={() => void handleStartWorkspaceExport()}
                >
                  {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  Export Workspace
                </Button>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <select
                  value={importFormat}
                  onChange={(e) => {
                    setImportFormat(e.target.value as "markdown" | "html" | "csv" | "notion_zip");
                    setCsvPreview(null);
                  }}
                  data-testid="import-format-select"
                  className="h-9 rounded-md border border-border bg-background px-2.5 text-sm"
                >
                  <option value="markdown">Markdown (.md)</option>
                  <option value="html">HTML (.html)</option>
                  <option value="csv">CSV Database (.csv)</option>
                  <option value="notion_zip">Notion Export (.zip)</option>
                </select>
                <input
                  type="file"
                  data-testid="import-file-input"
                  onChange={(e) => void handleFileSelect(e)}
                  className="text-xs"
                />
              </div>

              {importFormat !== "notion_zip" && (
                <div className="space-y-2">
                  <Input
                    placeholder="File / Page title (e.g. notes.md)"
                    value={fileName}
                    onChange={(e) => setFileName(e.target.value)}
                    data-testid="import-filename-input"
                  />
                  <textarea
                    rows={4}
                    placeholder={`Paste ${importFormat.toUpperCase()} content or choose a file above...`}
                    value={textContent}
                    onChange={(e) => setTextContent(e.target.value)}
                    data-testid="import-text-input"
                    className="w-full rounded-md border border-border bg-background p-2 font-mono text-xs"
                  />
                  {importFormat === "csv" && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      data-testid="preview-csv-button"
                      onClick={() => void runCsvPreview(textContent)}
                    >
                      Preview CSV Columns
                    </Button>
                  )}
                </div>
              )}

              {csvPreview && (
                <div
                  data-testid="csv-mapping-preview"
                  className="space-y-2 rounded-md border border-border p-3"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold">
                      Column Mapping ({csvPreview.totalRows} rows detected)
                    </span>
                    <Input
                      placeholder="Database title"
                      value={databaseTitle}
                      onChange={(e) => setDatabaseTitle(e.target.value)}
                      className="h-7 w-44 text-xs"
                      data-testid="csv-database-title-input"
                    />
                  </div>
                  <div className="max-h-40 space-y-1.5 overflow-y-auto">
                    {csvMappings.map((m, idx) => (
                      <div key={m.column} className="flex items-center gap-2 text-xs">
                        <span className="w-28 truncate font-medium">{m.column}</span>
                        <select
                          value={m.type}
                          data-testid={`csv-col-type-${idx}`}
                          onChange={(e) => {
                            const nextType = e.target.value as PropertyType;
                            setCsvMappings((prev) =>
                              prev.map((item, i) =>
                                i === idx ? { ...item, type: nextType } : item
                              )
                            );
                          }}
                          className="h-7 rounded border border-border bg-background px-1.5 text-xs"
                        >
                          {IMPORTABLE_TYPES.map((t) => (
                            <option key={t} value={t}>
                              {t}
                            </option>
                          ))}
                        </select>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <Button
                type="button"
                disabled={busy}
                data-testid="confirm-import-button"
                onClick={() => void handleStartImport()}
              >
                {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Import
              </Button>
            </div>
          )}

          {job && (
            <div
              data-testid="transfer-job-status"
              className="space-y-2 rounded-md border border-border bg-muted/30 p-3 text-xs"
            >
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 font-medium">
                  {job.status === "completed" ? (
                    <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                  ) : job.status === "failed" ? (
                    <AlertCircle className="h-4 w-4 text-red-500" />
                  ) : (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  )}
                  Status: {job.status} ({job.progress}%)
                </span>
                {job.direction === "export" && job.status === "completed" && (
                  <a
                    href={`/api/workspaces/${workspaceId}/transfers/${job.id}/download`}
                    data-testid="transfer-download-link"
                    className="inline-flex items-center gap-1 font-medium text-primary underline"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Download {job.fileName}
                  </a>
                )}
              </div>

              <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                <div
                  data-testid="transfer-progress-bar"
                  className="h-full bg-primary transition-all"
                  style={{ width: `${job.progress}%` }}
                />
              </div>

              {job.errors.length > 0 && (
                <div data-testid="transfer-error-report" className="space-y-1 pt-1">
                  <p className="font-medium text-amber-600">
                    Conversion warnings ({job.errors.length}):
                  </p>
                  <ul className="max-h-24 list-disc space-y-0.5 overflow-y-auto pl-4 text-muted-foreground">
                    {job.errors.map((err, idx) => (
                      <li key={idx}>
                        {err.item}: {err.reason}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
