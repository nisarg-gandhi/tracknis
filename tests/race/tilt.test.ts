import { describe, expect, it } from 'vitest';
import { lean, tilted } from '../../src/race/tilt';

describe('tilting the phone', () => {
  it('knows which side hangs down, however upright the phone is held', () => {
    for (const beta of [5, 40, 60]) { expect(lean(beta, 0)).toBeCloseTo(0); expect(lean(beta, 25)).toBeGreaterThan(8); expect(lean(beta, -25)).toBeCloseTo(-lean(beta, 25)); }
    // held straight up and turned like a wheel, 20 degrees to the right: the browser says it in quite other numbers
    expect(lean(70, 90)).toBeCloseTo(20); expect(lean(110, -90)).toBeCloseTo(20); expect(lean(70, -90)).toBeCloseTo(-20);
  });
  it('works with the phone on either side, and upside down', () => { expect(lean(20, -50, 90)).toBeCloseTo(20); expect(lean(-20, 50, 270)).toBeCloseTo(20); expect(lean(-20, 50, 90)).toBeCloseTo(-20); expect(lean(0, 25, 180)).toBeCloseTo(-25); });
  it('is straight on when nearly level, and on full lock well before the picture turns over', () => { for (const d of [-2, 0, 2]) expect(tilted(d)).toBe(0); for (const d of [20, 35, 80]) { expect(tilted(d)).toBe(8); expect(tilted(-d)).toBe(-8); } expect(tilted(11)).toBe(4); let was = -8; for (let d = -20; d <= 20; d++) { const now = tilted(d, was); expect(now).toBeGreaterThanOrEqual(was); was = now; } expect(was).toBe(8); });
  it('does not flutter between two steps when the hand shakes a little', () => { const seen = new Set<number>(); let was = 0; for (let n = 0; n < 200; n++) { was = tilted(12 + .4 * Math.sin(n), was); if (n > 5) seen.add(was); } expect(seen.size).toBe(1); });
  it('comes back to the middle', () => { expect(tilted(0, 1)).toBe(0); expect(tilted(1, -1)).toBe(0); });
});
