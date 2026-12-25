import { seeded } from '../dots/random';
/** Two seconds of even hiss: wind, tyres, drums. */
export function hiss(ctx: BaseAudioContext, seconds = 2) {
  const b = ctx.createBuffer(1, Math.round(ctx.sampleRate * seconds), ctx.sampleRate), d = b.getChannelData(0), r = seeded(5);
  for (let i = 0; i < d.length; i++) d[i] = r() * 2 - 1;
  return b;
}
