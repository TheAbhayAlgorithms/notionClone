import Link from "next/link";
import { OPENAPI_SPEC } from "@/lib/openapi";

export default function DeveloperDocsPage() {
  const paths = Object.entries(OPENAPI_SPEC.paths);

  return (
    <main className="mx-auto max-w-4xl space-y-8 px-6 py-10">
      <header className="space-y-2 border-b border-border pb-6">
        <div className="flex items-center justify-between">
          <h1 className="text-3xl font-bold">{OPENAPI_SPEC.info.title}</h1>
          <Link
            href="/api/v1/openapi.json"
            data-testid="openapi-json-link"
            className="rounded-md border border-border px-3 py-1.5 text-xs font-medium hover:bg-accent"
          >
            Download OpenAPI JSON (v{OPENAPI_SPEC.info.version})
          </Link>
        </div>
        <p className="text-sm text-muted-foreground">{OPENAPI_SPEC.info.description}</p>
        <p className="text-xs text-muted-foreground">
          Base URL: <code>{OPENAPI_SPEC.servers[0]?.url}</code> · Auth:{" "}
          <code>Authorization: Bearer ntn_...</code>
        </p>
      </header>

      <section className="space-y-4" data-testid="openapi-endpoints-list">
        <h2 className="text-lg font-semibold">Endpoints</h2>
        {paths.map(([routePath, methods]) => (
          <div key={routePath} className="rounded-lg border border-border p-4 space-y-3">
            <h3 className="font-mono text-sm font-semibold">{routePath}</h3>
            <div className="space-y-2">
              {Object.entries(methods).map(([method, op]) => {
                const operation = op as { summary?: string; tags?: readonly string[] };
                return (
                  <div
                    key={method}
                    className="flex flex-wrap items-center gap-3 rounded bg-muted/40 px-3 py-2 text-xs"
                  >
                    <span className="rounded bg-primary/15 px-2 py-0.5 font-mono font-semibold uppercase text-primary">
                      {method}
                    </span>
                    <span className="font-medium">{operation.summary}</span>
                    {operation.tags && (
                      <span className="ml-auto text-muted-foreground">
                        {operation.tags.join(", ")}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </section>
    </main>
  );
}
