import * as React from "react";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { AppShell } from "@/components/shell/app-shell";
import { WorkspacePagesProvider } from "@/components/workspace/workspace-pages-context";
import { auth } from "@/server/auth";
import { ForbiddenError } from "@/server/errors";
import { requireMember } from "@/server/permissions";
import { listChildren, listFavorites, listRecentPages } from "@/server/services/pages";
import { listUserWorkspaces } from "@/server/services/workspaces";
import { uuidParamSchema } from "@/server/validation/auth-workspaces";

async function WorkspaceShellLoader({
  params,
  children,
}: {
  params: Promise<{ workspaceId: string }>;
  children: React.ReactNode;
}) {
  await connection();
  const { workspaceId } = await params;

  const parsed = uuidParamSchema.safeParse(workspaceId);
  if (!parsed.success) {
    notFound();
  }

  const session = await auth();
  if (!session?.user?.id || !session.user.email) {
    redirect(`/sign-in?callbackUrl=/w/${workspaceId}`);
  }

  try {
    await requireMember(workspaceId, "guest");
  } catch (error) {
    if (error instanceof ForbiddenError) {
      notFound();
    }
    throw error;
  }

  const [workspaces, initialRootPages, initialFavorites, initialRecent] = await Promise.all([
    listUserWorkspaces(session.user.id),
    listChildren(workspaceId, null),
    listFavorites(workspaceId),
    listRecentPages(workspaceId),
  ]);

  const currentWorkspace = workspaces.find((w) => w.id === workspaceId);
  if (!currentWorkspace) {
    notFound();
  }

  return (
    <WorkspacePagesProvider
      workspaceId={workspaceId}
      initialRootPages={initialRootPages}
      initialFavorites={initialFavorites}
      initialRecent={initialRecent}
    >
      <AppShell
        currentWorkspace={currentWorkspace}
        workspaces={workspaces}
        user={{
          id: session.user.id,
          name: session.user.name ?? null,
          email: session.user.email,
          avatarUrl: session.user.avatarUrl ?? session.user.image ?? null,
        }}
      >
        {children}
      </AppShell>
    </WorkspacePagesProvider>
  );
}

export default function WorkspaceLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ workspaceId: string }>;
}) {
  return (
    <React.Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center text-sm text-muted-foreground">
          Loading workspace...
        </div>
      }
    >
      <WorkspaceShellLoader params={params}>{children}</WorkspaceShellLoader>
    </React.Suspense>
  );
}
