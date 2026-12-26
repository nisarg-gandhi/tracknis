import { z } from 'astro/zod';

const text = z.string().trim().min(1);

/** What every project page must have. Leave `results` out when there are none. The words come from the project's page on GitHub: keep them short and plain. */
export const workSchema = z.strictObject({
  title: text,
  order: z.number().int().positive(),
  line: text,
  text: z.array(text).min(1).max(3),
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
  code: z.url({ protocol: /^https$/ }),
  alt: text,
});
export type Work = z.infer<typeof workSchema>;
