import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/server/auth";
import { handleApiError } from "@/server/errors";
import { updateUserProfile, updateUserAvatar } from "@/server/services/profile";
import { updateProfileSchema } from "@/server/validation/auth-workspaces";

export async function GET() {
  try {
    const user = await requireUser();
    return NextResponse.json({ user });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const user = await requireUser();
    const contentType = req.headers.get("content-type") ?? "";

    if (contentType.includes("multipart/form-data")) {
      const formData = await req.formData();
      const file = formData.get("avatar");

      if (file instanceof File) {
        const buffer = Buffer.from(await file.arrayBuffer());
        const result = await updateUserAvatar(user.id, {
          buffer,
          mimeType: file.type,
          size: file.size,
        });
        return NextResponse.json(result);
      }

      const name = formData.get("name");
      if (typeof name === "string") {
        const parsed = updateProfileSchema.parse({ name });
        const updated = await updateUserProfile(user.id, parsed);
        return NextResponse.json({ user: updated });
      }

      return NextResponse.json({ error: "No data provided" }, { status: 400 });
    }

    const body: unknown = await req.json();
    const parsed = updateProfileSchema.parse(body);
    const updated = await updateUserProfile(user.id, parsed);
    return NextResponse.json({ user: updated });
  } catch (error) {
    return handleApiError(error);
  }
}
