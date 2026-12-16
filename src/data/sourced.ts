import { z } from "zod";

/**
 * A real-world number with where it came from. CLAUDE.md rule 6: every real-world number has a
 * source and a date. When sources disagree, `range` holds the spread and `value` is its middle.
 * `estimate` marks a number we had to judge because no public figure exists; `note` says how.
 */
export const SourcedSchema = z
  .object({
    value: z.number(),
    range: z.tuple([z.number(), z.number()]).optional(),
    /** A key of SOURCES, or a URL. */
    source: z.string().min(1),
    /** When the source was published or read, YYYY-MM-DD. */
    sourceDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    estimate: z.boolean().optional(),
    note: z.string().optional(),
  })
  .refine((s) => !s.range || (s.range[0] <= s.value && s.value <= s.range[1]), "value must lie inside range");

export type Sourced = z.infer<typeof SourcedSchema>;

/** Date the catalogue was researched. */
export const READ = "2026-12-16";

interface Opts {
  range?: [number, number];
  estimate?: boolean;
  note?: string;
  date?: string;
}

/** Shorthand for a sourced number. With a range and no value, pass the range and use `mid`. */
export function n(value: number, source: string, o: Opts = {}): Sourced {
  return {
    value,
    source,
    sourceDate: o.date ?? READ,
    ...(o.range ? { range: o.range } : {}),
    ...(o.estimate ? { estimate: true } : {}),
    ...(o.note ? { note: o.note } : {}),
  };
}

/** A number known only as a range: the value is its middle. */
export function r(lo: number, hi: number, source: string, o: Omit<Opts, "range"> = {}): Sourced {
  return n(Math.round(((lo + hi) / 2) * 100) / 100, source, { ...o, range: [lo, hi] });
}
