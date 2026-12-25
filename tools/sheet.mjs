// Puts captures side by side (BG sets the colour between them): node tools/sheet.mjs <out> <columns> <file...>
import sharp from 'sharp';
const [, , out, cols, ...files] = process.argv, n = +cols, first = await sharp(files[0]).metadata(), W = Math.round(1800 / n), H = Math.round(W * first.height / first.width);
const parts = await Promise.all(files.map(async (f, i) => ({ input: await sharp(f).resize(W - 4, H - 4).toBuffer(), left: (i % n) * W, top: Math.floor(i / n) * H })));
await sharp({ create: { width: W * n, height: H * Math.ceil(files.length / n), channels: 3, background: process.env.BG ?? '#400040' } }).composite(parts).png().toFile(out);
