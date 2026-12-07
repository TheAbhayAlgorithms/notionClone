import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/server/errors";
import { askWorkspaceQuestion } from "@/server/services/ai";
import { uuidParamSchema } from "@/server/validation/auth-workspaces";

type RouteContext = { params: Promise<{ workspaceId: string }> };

const askSchema = z.object({
  question: z.string().trim().min(1).max(2000),
});

export async function POST(req: NextRequest, context: RouteContext) {
  try {
    const { workspaceId } = await context.params;
    const wsId = uuidParamSchema.parse(workspaceId);
    const body = askSchema.parse(await req.json());
    const result = await askWorkspaceQuestion(wsId, body.question);
    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error);
  }
}
