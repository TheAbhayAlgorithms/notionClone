import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/server/auth";
import { handleApiError } from "@/server/errors";
import { getObjectFromS3 } from "@/server/s3";

export async function GET(_req: NextRequest, context: { params: Promise<{ path: string[] }> }) {
  try {
    await requireUser();
    const { path } = await context.params;
    if (path.some((segment) => segment === ".." || segment.includes("\\"))) {
      return NextResponse.json({ error: "Invalid file path" }, { status: 400 });
    }

    const key = path.join("/");
    const result = await getObjectFromS3(key);
    if (!result) {
      return NextResponse.json({ error: "File not found" }, { status: 404 });
    }

    return new NextResponse(Buffer.from(result.body), {
      headers: {
        "Content-Type": result.contentType,
        "Cache-Control": "private, max-age=3600",
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
