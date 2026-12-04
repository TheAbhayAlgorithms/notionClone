import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { previewCsvImport } from "@/lib/import-export/csv";
import { BadRequestError, handleApiError } from "@/server/errors";
import { startImportJob } from "@/server/services/import-export";
import { uuidParamSchema } from "@/server/validation/auth-workspaces";

type RouteContext = { params: Promise<{ workspaceId: string }> };

const jsonImportSchema = z.object({
  action: z.enum(["preview_csv", "import"]).default("import"),
  format: z.enum(["markdown", "html", "csv", "notion_zip"]),
  fileName: z.string().min(1),
  contentText: z.string().optional(),
  databaseTitle: z.string().optional(),
  csvMappings: z
    .array(
      z.object({
        column: z.string(),
        propertyName: z.string(),
        type: z.enum([
          "title",
          "text",
          "number",
          "select",
          "multi_select",
          "date",
          "checkbox",
          "url",
          "email",
          "phone",
        ]),
        isTitle: z.boolean().optional(),
      })
    )
    .optional(),
});

export async function POST(req: NextRequest, context: RouteContext) {
  try {
    const { workspaceId } = await context.params;
    const wsId = uuidParamSchema.parse(workspaceId);
    const contentType = req.headers.get("content-type") ?? "";

    if (contentType.includes("multipart/form-data")) {
      const form = await req.formData();
      const file = form.get("file");
      const format = String(form.get("format") ?? "notion_zip");
      if (!(file instanceof File)) {
        throw new BadRequestError("Missing uploaded file");
      }
      const buffer = Buffer.from(await file.arrayBuffer());
      if (format === "notion_zip") {
        const job = await startImportJob(wsId, {
          format: "notion_zip",
          fileName: file.name,
          zipBuffer: buffer,
        });
        return NextResponse.json({ job }, { status: 201 });
      }
      const text = buffer.toString("utf8");
      if (format === "csv" && form.get("action") === "preview_csv") {
        return NextResponse.json({ preview: previewCsvImport(text) });
      }
      const rawMappings = form.get("csvMappings");
      const csvMappings =
        typeof rawMappings === "string" && rawMappings.length > 0
          ? jsonImportSchema.shape.csvMappings.parse(JSON.parse(rawMappings))
          : undefined;
      const job = await startImportJob(wsId, {
        format: format as "markdown" | "html" | "csv",
        fileName: file.name,
        contentText: text,
        csvMappings,
      });
      return NextResponse.json({ job }, { status: 201 });
    }

    const raw = await req.json();
    const body = jsonImportSchema.parse(raw);

    if (body.action === "preview_csv") {
      if (!body.contentText) {
        throw new BadRequestError("Missing CSV content");
      }
      return NextResponse.json({ preview: previewCsvImport(body.contentText) });
    }

    const job = await startImportJob(wsId, {
      format: body.format,
      fileName: body.fileName,
      contentText: body.contentText,
      csvMappings: body.csvMappings,
      databaseTitle: body.databaseTitle,
    });
    return NextResponse.json({ job }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
