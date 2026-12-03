import { NextRequest, NextResponse } from "next/server";
import { unsubscribeByToken } from "@/server/services/notifications";

export async function GET(req: NextRequest) {
  const token = req.nextUrl.searchParams.get("token") ?? "";
  if (!token) {
    return NextResponse.json({ error: "Missing token" }, { status: 400 });
  }
  const ok = await unsubscribeByToken(token);
  if (!ok) {
    return NextResponse.json({ error: "Invalid unsubscribe token" }, { status: 404 });
  }
  return new NextResponse(
    "<html><body style='font-family:sans-serif;padding:2rem'><h2>Unsubscribed</h2><p>You have been unsubscribed from email notifications.</p></body></html>",
    { headers: { "Content-Type": "text/html" } }
  );
}
