// Turns pictures of the live 3D into the web stills in public/stills/. Run by hand from the project root after a picture changes:
//   node tools/capture.mjs stills wide && node tools/capture.mjs stills tall --keep && node src/data/make-stills.mjs
// Add part of a file name to make only those again, for example: node src/data/make-stills.mjs pit-lane-wide
import sharp from 'sharp';
const stops = ['start', 'serving-labs', 'stylelens', 'cifar-diffusion', 'pit-lane', 'finish'];
// [width, avif quality, webp quality]: dots compress badly, so bigger pictures get a lower quality.
const sizes = { wide: [[800, 50, 58], [1600, 36, 38], [2400, 24, 2]], tall: [[585, 44, 46], [880, 32, 15]] };
await Promise.all(stops.flatMap((stop) => Object.entries(sizes).flatMap(([shape, list]) => list.flatMap(([w, avif, webp]) => Object.entries({ avif, webp }).filter(([type]) => `${stop}-${shape}-${w}.${type}`.includes(process.argv[2] ?? '')).map(([type, quality]) =>
  sharp(`captures/still-${shape}-${stop}.png`).resize(w).toFormat(type, { quality, effort: type === 'avif' ? 3 : 4 }).toFile(`public/stills/${stop}-${shape}-${w}.${type}`))))));
