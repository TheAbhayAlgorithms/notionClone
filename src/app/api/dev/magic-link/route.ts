import { NextRequest, NextResponse } from "next/server";
import { devMagicLinkStore } from "@/server/auth";

export async function GET(req: NextRequest) {
  if (process.env.NODE_ENV === "production") {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const email = req.nextUrl.searchParams.get("email")?.trim().toLowerCase();
  if (!email) {
    return NextResponse.json({ error: "Email query parameter is required" }, { status: 400 });
  }

  const url = devMagicLinkStore.get(email) ?? null;
  if (!url) {
    return NextResponse.json({ error: "No magic link found for email" }, { status: 404 });
  }

  return NextResponse.json({ url });
}
