// Turns the notes in tracks.ts into the songs in public/music/. Run by hand after changing the notes or the instruments:
//   node tools/music/make.mjs <id>          for example out-lap. Needs GStreamer with its LAME part.
// The browser works the sound out here, once, because doing it on every visit would keep a phone far too busy.
import { chromium } from '@playwright/test'; import { execFileSync } from 'node:child_process'; import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'; import { stripTypeScriptTypes } from 'node:module'; import { homedir, tmpdir } from 'node:os'; import { join, resolve } from 'node:path';
const id = process.argv[2], root = resolve(import.meta.dirname, '../..'), RATE = 44100, TAIL = 4.5, LOUD = .135; if (!id) throw new Error('Which song? out-lap, night-stint or cool-down');
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH ?? homedir() + '/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome' }), page = await browser.newPage(); page.on('pageerror', e => { console.error(e); process.exitCode = 1; });
await page.route('http://127.0.0.1:9/**', r => { const path = join(root, new URL(r.request().url()).pathname), file = existsSync(path + '.ts') ? path + '.ts' : ''; return file ? r.fulfill({ contentType: 'text/javascript', body: stripTypeScriptTypes(readFileSync(file, 'utf8'), { mode: 'transform' }) }) : r.fulfill({ contentType: 'text/html', body: '' }); });
await page.goto('http://127.0.0.1:9/');
const sides = (await page.evaluate(async ([id, RATE, TAIL]) => {
  const { Band } = await import('/tools/music/band'), { TRACKS, notesIn, rounds, lengthOf } = await import('/tools/music/tracks'), song = TRACKS.find(t => t.id === id), beat = 60 / song.bpm, S = lengthOf(song) + TAIL;
  const ctx = new OfflineAudioContext(2, Math.ceil(S * RATE), RATE), press = ctx.createDynamicsCompressor(); press.threshold.value = -20; press.ratio.value = 2.5; press.attack.value = .02; press.release.value = .25; press.connect(ctx.destination);
  const band = new Band(ctx, press, song); let round = 0, q = [];
  // a second and a half of notes at a time: thousands of waiting notes would make this crawl
  const more = () => { const until = (ctx.currentTime + 1.5) / beat; for (;;) { if (!q.length) { if (round >= rounds(song)) return; q = notesIn(song, round++); } while (q.length) { if (q[0].t > until) return; const n = q.shift(); band.play(n, .05 + n.t * beat, beat); } } };
  more(); for (let t = .5; t < S; t += .5) ctx.suspend(t).then(() => { more(); ctx.resume(); });
  const b = await ctx.startRendering(); return [0, 1].map(c => { const u = new Uint8Array(b.getChannelData(c).buffer); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s); });
}, [id, RATE, TAIL])).map(s => new Float32Array(new Uint8Array(Buffer.from(s, 'base64')).buffer)); await browser.close();
// all songs equally loud, and nothing over the top: above .7 the curve bends
let sum = 0; for (const c of sides) for (const x of c) sum += x * x; const n = sides[0].length, k = LOUD / Math.sqrt(sum / n / 2), bend = x => { const a = Math.abs(x); return a < .7 ? x : Math.sign(x) * (.7 + .25 * Math.tanh((a - .7) / .25)); }; let top = 0, bent = 0;
const w = Buffer.alloc(44 + n * 4); w.write('RIFF', 0); w.writeUInt32LE(36 + n * 4, 4); w.write('WAVEfmt ', 8); w.writeUInt32LE(16, 16); w.writeUInt16LE(1, 20); w.writeUInt16LE(2, 22); w.writeUInt32LE(RATE, 24); w.writeUInt32LE(RATE * 4, 28); w.writeUInt16LE(4, 32); w.writeUInt16LE(16, 34); w.write('data', 36); w.writeUInt32LE(n * 4, 40);
for (let i = 0; i < n; i++) { const out = Math.min(1, (n - i) / (RATE * 2.5)); sides.forEach((c, s) => { const x = c[i] * k * out, y = bend(x); top = Math.max(top, Math.abs(y)); if (x !== y) bent++; w.writeInt16LE(Math.round(y * 32767), 44 + i * 4 + s * 2); }); }
const wav = join(tmpdir(), `${id}-${process.pid}.wav`); writeFileSync(wav, w); mkdirSync(join(root, 'public/music'), { recursive: true });
execFileSync('gst-launch-1.0', ['-q', 'filesrc', `location=${wav}`, '!', 'wavparse', '!', 'audioconvert', '!', 'lamemp3enc', 'target=quality', 'quality=5', '!', 'xingmux', '!', 'filesink', `location=${join(root, `public/music/${id}.mp3`)}`]); if (process.env.KEEP) execFileSync('cp', [wav, process.env.KEEP]); rmSync(wav);
console.log(id, 'length', (n / RATE).toFixed(1), 's  peak', top.toFixed(2), ' bent', (bent / n / 2 * 100).toFixed(3) + '%  gain', k.toFixed(2), ' MB', (readFileSync(join(root, `public/music/${id}.mp3`)).length / 1e6).toFixed(2));
