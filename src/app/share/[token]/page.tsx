import * as React from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PublicPageView } from "@/components/workspace/public-page-view";
import { getPublicSharedPage } from "@/server/services/sharing";

type PageProps = { params: Promise<{ token: string }> };

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { token } = await params;
  const shared = await getPublicSharedPage(token);
  if (!shared) {
    return {
      title: "Page not found",
      robots: { index: false, follow: false },
    };
  }
  return {
    title: shared.page.title || "Untitled",
    robots: shared.allowSearchIndex
      ? { index: true, follow: true }
      : { index: false, follow: false },
  };
}

async function PublicShareLoader({ params }: PageProps) {
  const { token } = await params;
  const shared = await getPublicSharedPage(token);
  if (!shared) {
    notFound();
  }
  return <PublicPageView shared={shared} />;
}

export default function PublicSharePage({ params }: PageProps) {
  return (
    <React.Suspense fallback={<div className="p-8 text-sm text-muted-foreground">Loading...</div>}>
      <PublicShareLoader params={params} />
    </React.Suspense>
  );
}
