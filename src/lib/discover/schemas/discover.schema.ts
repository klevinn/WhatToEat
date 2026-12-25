import { z } from "zod";

import { FOOD_CATEGORIES } from "../types";

export const discoverRequestSchema = z
  .object({
    location: z
      .object({
        latitude: z.number().min(1.1).max(1.5),
        longitude: z.number().min(103.5).max(104.1),
      })
      .strict(),

    radius: z.number().int().min(100).max(5000).default(1500),

    filters: z
      .object({
        categories: z
          .array(z.enum(FOOD_CATEGORIES))
          .min(1)
          .max(FOOD_CATEGORIES.length)
          .optional(),
      })
      .strict()
      .optional(),
  })
  .strict();

export type DiscoverRequest = z.infer<typeof discoverRequestSchema>;
