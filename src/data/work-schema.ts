import { z } from 'astro/zod';

const text = z.string().trim().min(1);

/** What every project write-up must have. Leave `cost` or `results` out when they are not known. */
export const workSchema = z.strictObject({
  title: text,
  order: z.number().int().positive(),
  line: text,
  /** One more sentence, shown on the version without motion. */
  fact: text,
  numbers: z.array(z.strictObject({ value: text, label: text })).min(1).max(3),
  did: text,
  cost: text.optional(),
  results: z
    .strictObject({
      columns: z.array(text).min(2),
      rows: z.array(z.array(text)).min(1),
      /** The row to pick out, counted from 1. */
      best: z.number().int().positive().optional(),
      note: text.optional(),
    })
    .refine((r) => r.rows.every((row) => row.length === r.columns.length), 'every row needs one cell for each column')
    .refine((r) => !r.best || r.best <= r.rows.length, 'best must be one of the rows')
    .optional(),
  note: text.optional(),
  code: z.url({ protocol: /^https$/ }),
  alt: text,
  /** What the picture means, shown under it. */
  scene: text,
});
export type Work = z.infer<typeof workSchema>;
