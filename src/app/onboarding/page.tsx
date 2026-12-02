import * as React from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { auth } from "@/server/auth";
import { listUserWorkspaces } from "@/server/services/workspaces";
import { OnboardingForm } from "@/components/workspace/onboarding-form";

async function OnboardingGate() {
  await connection();
  const session = await auth();
  if (!session?.user?.id) {
    redirect("/sign-in");
  }

  const workspaces = await listUserWorkspaces(session.user.id);
  if (workspaces.length > 0) {
    redirect(`/w/${workspaces[0]!.id}`);
  }

  return <OnboardingForm userName={session.user.name ?? session.user.email ?? "there"} />;
}

export default function OnboardingPage() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-4">
      <React.Suspense fallback={<div className="text-sm text-muted-foreground">Loading...</div>}>
        <OnboardingGate />
      </React.Suspense>
    </div>
  );
}
