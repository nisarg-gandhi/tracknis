// Browsers and servers do not agree on the last digit of sin, cos, atan2, exp, hypot and powers. In the pit lane the limiter holds
// the car exactly at its speed, so there one digit decides about one more push: the lap becomes another one, and the board turned
// real laps through the pits away. So the driving may not use them.
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { atan2, cos, exp, hypot, pow, sin } from '../../src/world/exact';

const SAME = ['sin', 'cos', 'atan2', 'exp', 'hypot'] as const, real = Object.fromEntries(SAME.map((f) => [f, Math[f]]));
afterEach(() => { Object.assign(Math, real); vi.resetModules(); });
const off = () => { for (const f of SAME) (Math as unknown as Record<string, unknown>)[f] = (...a: number[]) => (real[f] as (...a: number[]) => number)(...a) * (1 + 2 ** -52); };
/** Half a minute leaning on the walls, by keys that do not depend on the car. */
async function lean() { vi.resetModules(); const { TimedLap } = await import('../../src/race/lap'), l = new TimedLap(); for (let n = 0; n < 120 * 30; n++) l.go({ steer: [0, 8, 0, -8, -4, 8][Math.floor(n / 70) % 6]!, gas: true, brake: false }); return [l.car.s, l.car.off, l.car.v, l.car.a]; }

describe('the same lap in every browser and on the board', () => {
  it('does not depend on how a browser rounds', async () => {
    const here = await lean(); off(); expect(await lean()).toEqual(here);
  });
  it('the board takes laps through the pit lane from any browser', async () => {
    const { TimedLap } = await import('../../src/race/lap'), { pilot } = await import('./pilot'), laps = [.6, .7, .8, .9, 1].map((brave) => { const l = new TimedLap(), press = pilot({ late: 14, brave, pit: true }); while (!l.over) l.go(press(l.car)); return l; });
    off(); vi.resetModules(); const { replay } = await import('../../src/race/lap'); for (const l of laps) { expect(l.ms).not.toBeNull(); expect(replay(l.tape)).toBe(l.ms); }
  });
  it('uses no function that may differ', () => { for (const file of ['race/car', 'race/lap', 'world/circuit', 'world/exact']) { const text = readFileSync(`src/${file}.ts`, 'utf8').replace(/\/\*[^]*?\*\/|\/\/.*/g, ''); expect(text.match(/\*\*|Math\.(a?sinh?|a?cosh?|a?tanh?|atan2|exp|expm1|hypot|pow|cbrt|log\w*)\b|\b(sin|cos|atan2|exp|hypot|pow)\b[^;=]*\} = Math/g), file).toBeNull(); } });
  it('is right all the same', () => {
    const near = (a: number, b: number) => expect(Math.abs(a - b)).toBeLessThanOrEqual(4e-16 * Math.max(1, Math.abs(b)));
    for (let x = -12; x < 12; x += .0137) { near(sin(x), Math.sin(x)); near(cos(x), Math.cos(x)); near(exp(x / 3) / Math.exp(x / 3), 1); near(hypot(x, 1.3 - x), Math.hypot(x, 1.3 - x)); near(pow(Math.abs(x) / 10, 2.2), (Math.abs(x) / 10) ** 2.2); for (const y of [-3, -.2, 0, .4, 9]) near(atan2(x, y), Math.atan2(x, y)); }
    for (const [y, x] of [[0, 1], [0, -1], [1, 0], [-1, 0], [0, 0], [1, 1], [-1, -1]] as const) near(atan2(y, x), Math.atan2(y, x)); expect(exp(0)).toBe(1); expect(sin(0)).toBe(0); expect(cos(0)).toBe(1); expect(pow(0, 2.2)).toBe(0); expect(pow(1, 2.2)).toBe(1); expect(exp(-800)).toBe(0);
  });
});
