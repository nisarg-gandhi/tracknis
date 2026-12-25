/** Pure scroll arithmetic. `tops` are the page positions of the stops, in order. */
export const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));

/** Where the page is along the stops: 0 at the first, 1 at the second, and so on. Above the first lies the landing page, from -1. */
export function progressAt(scroll: number, tops: number[]): number {
  const last = tops.length - 1;
  if (tops[0]! > 0 && scroll < tops[0]! - 1) return Math.max(0, scroll) / tops[0]! - 1;
  if (last < 1 || scroll <= tops[0]!) return 0;
  for (let i = 0; i < last; i++) {
    const a = tops[i]!, b = tops[i + 1]!;
    if (scroll < b) return b > a ? i + (scroll - a) / (b - a) : i;
  }
  return last;
}

/** The opposite: the scroll position for a place along the stops. */
export function scrollAt(p: number, tops: number[]): number {
  if (p < 0) return (tops[0] ?? 0) * (1 + p);
  const i = clamp(Math.floor(p), 0, tops.length - 1);
  const a = tops[i] ?? 0;
  return a + (p - i) * ((tops[i + 1] ?? a) - a);
}

/** `d` is how many screens the page is past a stop. Text is clear while the car waits and gone once it is well away. */
export const textOpacity = (d: number) => (d < 0 ? clamp(1 - (-d - 0.08) / 0.32) : clamp(1 - (d - 0.38) / 0.27));

/** Without the 3D, the outline waits at each stop and moves while the text is away. */
export function settle(p: number): number {
  if (p < 0) return 0;
  const i = Math.floor(p), t = clamp((p - i - 0.25) / 0.6);
  return i + t * t * (3 - 2 * t);
}

/** Share of the track driven, from progress and the share at each stop (first is 0, last is 1). */
export function drivenAt(p: number, shares: number[]): number {
  const i = clamp(Math.floor(p), 0, shares.length - 1);
  const a = shares[i]!;
  return clamp(a + (p - i) * ((shares[i + 1] ?? a) - a));
}
