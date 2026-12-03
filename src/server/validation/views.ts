import { z } from "zod";
import { DB_VIEW_TYPES, dbViewConfigSchema } from "@/lib/database-views";

export const createViewSchema = z.object({
  name: z.string().trim().min(1, "View name is required").max(80),
  type: z.enum(DB_VIEW_TYPES),
  config: dbViewConfigSchema.optional(),
});

export const updateViewSchema = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  config: dbViewConfigSchema.optional(),
});

export const reorderViewSchema = z.object({
  afterId: z.string().uuid().nullable(),
});

export const moveRowSchema = z.object({
  afterId: z.string().uuid().nullable(),
  propertyUpdate: z
    .object({
      propertyId: z.string().uuid(),
      value: z.unknown(),
    })
    .optional(),
});
