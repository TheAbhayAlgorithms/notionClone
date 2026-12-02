import { z } from "zod";

export const createPageSchema = z.object({
  parentId: z.string().uuid().nullable().optional(),
  title: z.string().max(255).optional(),
  icon: z.string().max(16).nullable().optional(),
});

export const updatePageSchema = z.object({
  title: z.string().max(255).optional(),
  icon: z.string().max(16).nullable().optional(),
  coverUrl: z.string().max(500).nullable().optional(),
});

export const movePageSchema = z.object({
  newParentId: z.string().uuid().nullable(),
  afterId: z.string().uuid().nullable(),
});

export const favoritePageSchema = z.object({
  isFavorite: z.boolean(),
});
