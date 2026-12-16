import { z } from "zod";

/**
 * Equipment is data, not code: adding a ship means adding a file that passes this schema.
 * Steps 4 to 6 add sensors, weapons and more fields.
 */
export const PlatformSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/, "lowercase letters, digits and dashes only"),
  name: z.string().min(1),
  domain: z.enum(["surface", "air", "subsurface", "land"]),
  /** Maximum speed in knots. Approximate public figure. */
  maxSpeedKn: z.number().positive(),
});

export type Platform = z.infer<typeof PlatformSchema>;
