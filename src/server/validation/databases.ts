import { z } from "zod";
import { PROPERTY_TYPES, propertyConfigSchema } from "@/lib/database-properties";

export const propertyTypeSchema = z.enum(PROPERTY_TYPES);

export const createDatabaseSchema = z.object({
  parentId: z.string().uuid().nullable().optional(),
  title: z.string().max(255).optional(),
  icon: z.string().max(16).nullable().optional(),
  inline: z.boolean().optional(),
});

export const addPropertySchema = z.object({
  name: z.string().trim().min(1, "Property name is required").max(80),
  type: propertyTypeSchema.refine((t) => t !== "title", {
    message: "Database already has a title property",
  }),
  config: propertyConfigSchema.optional(),
});

export const updatePropertySchema = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  config: propertyConfigSchema.optional(),
});

export const changePropertyTypeSchema = z.object({
  newType: propertyTypeSchema.refine((t) => t !== "title", {
    message: "Cannot convert to title property",
  }),
  preview: z.boolean().default(false),
});

export const reorderPropertySchema = z.object({
  afterId: z.string().uuid().nullable(),
});

export const createRowSchema = z.object({
  title: z.string().max(255).optional(),
  properties: z.record(z.string(), z.unknown()).optional(),
});

export const updateRowPropertySchema = z.object({
  propertyId: z.string().uuid(),
  value: z.unknown(),
});
