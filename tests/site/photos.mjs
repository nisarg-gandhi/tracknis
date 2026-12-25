// Makes two pictures with camera and location details in them, to check that none of that is published: node tests/site/photos.mjs <folder>
import { mkdirSync, writeFileSync } from 'node:fs';
import sharp from 'sharp';
const dir = process.argv[2]; mkdirSync(dir, { recursive: true });
const make = (name, r, g, b) => sharp({ create: { width: 2200, height: 1500, channels: 3, background: { r, g, b } } }).withExif({ IFD0: { Make: 'TestCamera' }, IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '1/1 17/1 0/1' } }).jpeg().toFile(`${dir}/${name}.jpg`);
await Promise.all([make('one', 150, 90, 40), make('two', 40, 90, 150)]);
if (!(await sharp(`${dir}/one.jpg`).metadata()).exif) throw new Error('the test photo should have camera details');
writeFileSync(`${dir}/captions.json`, JSON.stringify([{ file: 'one.jpg', caption: 'First test photo' }, { file: 'two.jpg', caption: 'Second test photo' }]));
