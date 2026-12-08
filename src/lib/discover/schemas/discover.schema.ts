import { z } from "zod";

import { FOOD_CATEGORIES } from "../types";

export const discoverRequestSchema = z
  .object({
    location: z
      .object({
        latitude: z.number().min(-90).max(90),
        longitude: z.number().min(-180).max(180),
      })
      .strict(),

    radius: z.number().int().min(100).max(5000).default(1500),

    filters: z
      .object({
        categories: z.array(z.enum(FOOD_CATEGORIES)).min(1).optional(),
      })
      .strict()
      .optional(),
  })
  .strict();

export type DiscoverRequest = z.infer<typeof discoverRequestSchema>;
