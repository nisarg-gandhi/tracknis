// Turns the approved pictures into the web stills in public/stills/. Run by hand from the project root:
// Files that are already there are kept; delete one to make it again.
//   node src/data/make-stills.mjs <folder with the approved PNGs>
import { existsSync } from 'node:fs';
import sharp from 'sharp';
const from = process.argv[2];
const stops = {
  'start': ['night-lap-v6-a-chase', 'phone-1-opening'],
  'serving-labs': ['corner-2-serving-labs', 'phone-2-serving-labs'],
  'stylelens': ['corner-3-stylelens', 'phone-3-stylelens'],
  'cifar-diffusion': ['corner-4-diffusion', 'phone-4-diffusion'],
  'moon-crossing': ['night-lap-v6-b-moon-crossing', 'phone-5-moon-crossing'],
  'finish': ['finish-singapore', 'phone-6-finish-singapore'],
};
// [width, avif quality, webp quality]: dots compress badly, so bigger pictures get a lower quality.
const sizes = { wide: [[800, 50, 58], [1600, 36, 38], [2400, 24, 16]], tall: [[585, 44, 46], [880, 32, 15]] };
for (const [stop, files] of Object.entries(stops)) for (const [i, shape] of ['wide', 'tall'].entries())
  await Promise.all(sizes[shape].flatMap(([w, avif, webp]) => Object.entries({ avif, webp }).map(([type, quality]) => {
    const out = `public/stills/${stop}-${shape}-${w}.${type}`;
    return existsSync(out) || sharp(`${from}/${files[i]}.png`).resize(w).toFormat(type, { quality, effort: 5 }).toFile(out);
  })));
