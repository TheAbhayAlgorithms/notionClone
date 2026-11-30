import { AppShell } from "@/components/shell/app-shell";

export default function HomePage() {
  return (
    <AppShell>
      <div className="mx-auto max-w-3xl space-y-4">
        <h1 className="text-3xl font-bold tracking-tight">Welcome to NotionClone</h1>
        <p className="text-muted-foreground">
          Project foundation is ready. Authentication, pages, and the block editor will be added in
          subsequent modules.
        </p>
      </div>
    </AppShell>
  );
}
