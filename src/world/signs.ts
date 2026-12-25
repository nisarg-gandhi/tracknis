// Lettering for the gantries and boards, drawn once with the site's own fonts and handed over as plain brightness.
import type { Mask } from './kit';
function draw(w: number, h: number, paint: (c: CanvasRenderingContext2D) => void): Mask { const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const c = cv.getContext('2d', { willReadFrequently: true })!; c.fillStyle = '#fff'; c.textBaseline = 'middle'; c.textAlign = 'center'; paint(c); const px = c.getImageData(0, 0, w, h).data, data = new Uint8Array(w * h); for (let i = 0; i < data.length; i++) data[i] = Math.round(px[i * 4]! * px[i * 4 + 3]! / 255); return { w, h, data }; }
export async function signs(names: Record<string, string>, more: string[]) {
  await Promise.all([document.fonts.load('700 100px Bodoni', 'abc'), document.fonts.load('600 100px Geist', 'abc')]).catch(() => {});
  const out: Record<string, Mask> = {}, serif = '700 118px Bodoni, serif', sans = '700 150px Geist, sans-serif';
  for (const [id, text] of Object.entries(names)) { const probe = document.createElement('canvas').getContext('2d')!; probe.font = serif; const w = Math.ceil(probe.measureText(text).width) + 20; out[id] = draw(w, 150, c => { c.font = serif; c.lineWidth = 2.5; c.strokeStyle = '#fff'; c.strokeText(text, w / 2, 76); c.fillText(text, w / 2, 76); }); }
  for (const n of ['150', '100', '50']) out[n] = draw(300, 200, c => { c.font = sans; c.fillText(n, 150, 108); });
  out.more = draw(640, 440, c => { c.font = '500 74px Bodoni, serif'; more.forEach((t, i) => c.fillText(t, 320, 440 / (more.length + 1) * (i + 1))); });
  return out;
}
/** A photo as brightness, cut to the shape of a frame. Missing or broken pictures are left out. */
export async function photo(url: string): Promise<Mask | null> {
  try { const img = await createImageBitmap(await (await fetch(url)).blob()), w = 360, h = 300, k = Math.max(w / img.width, h / img.height); return draw(w, h, c => c.drawImage(img, (w - img.width * k) / 2, (h - img.height * k) / 2, img.width * k, img.height * k)); } catch { return null; }
}
