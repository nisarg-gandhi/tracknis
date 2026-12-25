// Reads the photo folder while the site is being built. Only smaller copies, without location or camera details, are published.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { z } from 'astro/zod';
import sharp from 'sharp';

const FOLDER = process.env.PHOTOS_DIR ?? 'src/photos';
const list = z.array(z.strictObject({ file: z.string().regex(/^[^/\\]+\.(jpe?g|png|webp)$/i), caption: z.string().trim().min(1) })).max(6);
/** Longest side in pixels: for the wall, and opened. */
export const SIZES = { small: 480, large: 1800 } as const;
export type Size = keyof typeof SIZES;

export const PHOTOS = list.parse(JSON.parse(readFileSync(join(FOLDER, 'captions.json'), 'utf8'))).map((p, i) => {
  const path = join(FOLDER, p.file);
  if (!existsSync(path)) throw new Error(`${FOLDER}/captions.json names ${p.file}, but that picture is not there`);
  return { ...p, id: `${i + 1}`, path };
});
/** sharp turns the picture the right way up and drops everything that is not the picture itself. */
export const copy = (path: string, size: Size) => sharp(path).rotate().resize(SIZES[size], SIZES[size], { fit: 'inside', withoutEnlargement: true }).webp({ quality: 80 }).toBuffer();
