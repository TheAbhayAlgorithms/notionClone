import * as React from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { AppShell } from "@/components/shell/app-shell";
import { Button } from "@/components/ui/button";
import { auth } from "@/server/auth";
import { listUserWorkspaces } from "@/server/services/workspaces";

async function HomeSessionContent() {
  await connection();
  const session = await auth();

  if (session?.user?.id) {
    const workspaces = await listUserWorkspaces(session.user.id);
    if (workspaces.length === 0) {
      redirect("/onboarding");
    }
    redirect(`/w/${workspaces[0]!.id}`);
  }

  return (
    <AppShell>
      <div className="mx-auto max-w-3xl space-y-6">
        <div className="space-y-2">
          <h1 className="text-3xl font-bold tracking-tight">Welcome to NotionClone</h1>
          <p className="text-muted-foreground">
            Your all-in-one workspace for notes, docs, wikis, databases, and tasks.
          </p>
        </div>
        <div>
          <Link href="/sign-in">
            <Button data-testid="home-sign-in-link">Sign in to get started</Button>
          </Link>
        </div>
      </div>
    </AppShell>
  );
}

export default function HomePage() {
  return (
    <React.Suspense
      fallback={
        <AppShell>
          <div className="mx-auto max-w-3xl text-sm text-muted-foreground">Loading...</div>
        </AppShell>
      }
    >
      <HomeSessionContent />
    </React.Suspense>
  );
}
