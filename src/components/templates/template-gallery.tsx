"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { LayoutTemplate, Loader2, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { BUILTIN_STARTER_TEMPLATES, type TemplateDTO } from "@/lib/templates";

interface TemplateGalleryProps {
  workspaceId: string;
  initialTemplates: TemplateDTO[];
}

export function TemplateGallery({ workspaceId, initialTemplates }: TemplateGalleryProps) {
  const router = useRouter();
  const [templates, setTemplates] = React.useState<TemplateDTO[]>(initialTemplates);
  const [creatingId, setCreatingId] = React.useState<string | null>(null);

  async function handleUseBuiltin(builtinId: string) {
    setCreatingId(builtinId);
    try {
      const res = await fetch(`/api/workspaces/${workspaceId}/templates/instantiate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ builtinId }),
      });
      if (res.ok) {
        const data = (await res.json()) as { page: { id: string } };
        router.push(`/w/${workspaceId}/${data.page.id}`);
        router.refresh();
      }
    } finally {
      setCreatingId(null);
    }
  }

  async function handleUseTemplate(templateId: string) {
    setCreatingId(templateId);
    try {
      const res = await fetch(`/api/workspaces/${workspaceId}/templates/instantiate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ templateId }),
      });
      if (res.ok) {
        const data = (await res.json()) as { page: { id: string } };
        router.push(`/w/${workspaceId}/${data.page.id}`);
        router.refresh();
      }
    } finally {
      setCreatingId(null);
    }
  }

  async function handleDeleteTemplate(templateId: string) {
    const res = await fetch(`/api/workspaces/${workspaceId}/templates/${templateId}`, {
      method: "DELETE",
    });
    if (res.ok) {
      setTemplates((prev) => prev.filter((t) => t.id !== templateId));
    }
  }

  const pageTemplates = templates.filter((t) => t.kind === "page");

  return (
    <div className="mx-auto max-w-5xl space-y-8" data-testid="template-gallery-page">
      <div className="flex items-center gap-2.5">
        <LayoutTemplate className="h-6 w-6 text-muted-foreground" />
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Template Gallery</h1>
          <p className="text-xs text-muted-foreground">
            Start from a built-in starter or reuse your workspace&apos;s saved page templates.
          </p>
        </div>
      </div>

      {/* Saved Workspace Page Templates */}
      <section className="space-y-3">
        <h2 className="text-sm font-semibold">Saved workspace templates</h2>
        {pageTemplates.length === 0 ? (
          <p className="rounded-lg border border-dashed border-border p-4 text-xs text-muted-foreground">
            No saved page templates yet. Open any page and click &quot;Save as template&quot; to add
            one.
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {pageTemplates.map((tpl) => (
              <div
                key={tpl.id}
                data-testid={`saved-template-card-${tpl.id}`}
                className="flex flex-col justify-between rounded-lg border border-border bg-background p-4 space-y-3"
              >
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold">
                      {tpl.icon ?? "📄"} {tpl.name}
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleDeleteTemplate(tpl.id)}
                      aria-label={`Delete ${tpl.name}`}
                      className="rounded p-1 text-muted-foreground hover:bg-accent hover:text-destructive cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  {tpl.description && (
                    <p className="text-xs text-muted-foreground">{tpl.description}</p>
                  )}
                </div>
                <Button
                  type="button"
                  size="sm"
                  disabled={creatingId === tpl.id}
                  onClick={() => void handleUseTemplate(tpl.id)}
                  data-testid={`use-template-${tpl.id}`}
                >
                  {creatingId === tpl.id && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  Use template
                </Button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Built-in Starters */}
      <section className="space-y-3">
        <h2 className="text-sm font-semibold">Built-in starters</h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {BUILTIN_STARTER_TEMPLATES.map((starter) => (
            <div
              key={starter.id}
              data-testid={`starter-card-${starter.id}`}
              className="flex flex-col justify-between rounded-lg border border-border bg-background p-4 space-y-3"
            >
              <div className="space-y-1">
                <div className="text-sm font-semibold">
                  {starter.icon} {starter.name}
                </div>
                <p className="text-xs text-muted-foreground">{starter.description}</p>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={creatingId === starter.id}
                onClick={() => void handleUseBuiltin(starter.id)}
                data-testid={`use-starter-${starter.id}`}
              >
                {creatingId === starter.id && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Use starter
              </Button>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
