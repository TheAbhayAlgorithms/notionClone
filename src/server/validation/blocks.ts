import { z } from "zod";
import { CURRENT_DOC_SCHEMA_VERSION, type JsonValue, type TipTapNode } from "@/lib/editor-schema";

const jsonValueSchema: z.ZodType<JsonValue> = z.lazy(() =>
  z.union([
    z.string(),
    z.number(),
    z.boolean(),
    z.null(),
    z.array(jsonValueSchema),
    z.record(z.string(), jsonValueSchema),
  ])
);

const tipTapMarkSchema = z.object({
  type: z.string().min(1).max(64),
  attrs: z.record(z.string(), jsonValueSchema).optional(),
});

export const tipTapNodeSchema: z.ZodType<TipTapNode> = z.lazy(() =>
  z.object({
    type: z.string().min(1).max(64),
    attrs: z.record(z.string(), jsonValueSchema).optional(),
    content: z.array(tipTapNodeSchema).optional(),
    marks: z.array(tipTapMarkSchema).optional(),
    text: z.string().optional(),
  })
);

export const saveContentSchema = z.object({
  schemaVersion: z.literal(CURRENT_DOC_SCHEMA_VERSION),
  doc: z.object({
    type: z.literal("doc"),
    content: z.array(tipTapNodeSchema),
  }),
});

export const bookmarkRequestSchema = z.object({
  url: z
    .string()
    .trim()
    .url("Please enter a valid URL")
    .refine((val) => val.startsWith("http://") || val.startsWith("https://"), {
      message: "Only http and https URLs are supported",
    }),
});
