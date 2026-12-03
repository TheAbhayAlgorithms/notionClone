import * as React from "react";
import type { TipTapNode } from "@/lib/editor-schema";
import type { PublicSharedPageDTO } from "@/server/services/sharing";

function renderNode(node: TipTapNode, idx: number): React.ReactNode {
  const children = (node.content ?? []).map((c, i) => renderNode(c, i));
  switch (node.type) {
    case "text":
      return <React.Fragment key={idx}>{node.text ?? ""}</React.Fragment>;
    case "heading": {
      const level = Number(node.attrs?.level ?? 2);
      if (level === 1)
        return (
          <h1 key={idx} className="text-3xl font-bold mt-6 mb-2">
            {children}
          </h1>
        );
      if (level === 3)
        return (
          <h3 key={idx} className="text-lg font-semibold mt-4 mb-1">
            {children}
          </h3>
        );
      return (
        <h2 key={idx} className="text-2xl font-semibold mt-5 mb-1.5">
          {children}
        </h2>
      );
    }
    case "bulletList":
      return (
        <ul key={idx} className="list-disc pl-6 my-2 space-y-1">
          {children}
        </ul>
      );
    case "orderedList":
      return (
        <ol key={idx} className="list-decimal pl-6 my-2 space-y-1">
          {children}
        </ol>
      );
    case "listItem":
      return <li key={idx}>{children}</li>;
    case "taskList":
      return (
        <ul key={idx} className="my-2 space-y-1">
          {children}
        </ul>
      );
    case "taskItem":
      return (
        <li key={idx} className="flex items-start gap-2">
          <input type="checkbox" checked={Boolean(node.attrs?.checked)} readOnly className="mt-1" />
          <span>{children}</span>
        </li>
      );
    case "blockquote":
      return (
        <blockquote
          key={idx}
          className="border-l-2 border-border pl-4 italic text-muted-foreground my-2"
        >
          {children}
        </blockquote>
      );
    case "codeBlock":
      return (
        <pre key={idx} className="rounded-md bg-muted p-3 font-mono text-xs overflow-x-auto my-2">
          <code>{children}</code>
        </pre>
      );
    case "horizontalRule":
      return <hr key={idx} className="my-4 border-border" />;
    default:
      return (
        <p key={idx} className="my-1.5 leading-relaxed">
          {children}
        </p>
      );
  }
}

export function PublicPageView({ shared }: { shared: PublicSharedPageDTO }) {
  return (
    <main className="mx-auto max-w-3xl px-6 py-12 space-y-6" data-testid="public-shared-page">
      <div className="flex items-center justify-between border-b border-border pb-3 text-xs text-muted-foreground">
        <span>Shared read-only page</span>
        {shared.allowDuplicate && (
          <span className="rounded bg-muted px-2 py-0.5 font-medium text-foreground">
            Duplicate enabled
          </span>
        )}
      </div>

      {shared.page.coverUrl && (
        <div
          className="h-40 w-full rounded-lg bg-cover bg-center"
          style={
            shared.page.coverUrl.startsWith("linear-gradient")
              ? { background: shared.page.coverUrl }
              : { backgroundImage: `url(${shared.page.coverUrl})` }
          }
        />
      )}

      <div className="flex items-center gap-3">
        {shared.page.icon && <span className="text-4xl">{shared.page.icon}</span>}
        <h1 className="text-4xl font-bold tracking-tight" data-testid="public-page-title">
          {shared.page.title || "Untitled"}
        </h1>
      </div>

      <article
        className="prose prose-neutral dark:prose-invert max-w-none"
        data-testid="public-page-body"
      >
        {shared.content.doc.content.map((node, i) => renderNode(node, i))}
      </article>
    </main>
  );
}
