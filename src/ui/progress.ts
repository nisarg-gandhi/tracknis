/** Pure scroll arithmetic. `tops` are the page positions of the stops, in order. One leg is two screens. */
export const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));

/** Where the page is along the stops: 0 at the first, 1 at the second, and so on. */
export function progressAt(scroll: number, tops: number[]): number {
  const last = tops.length - 1;
  if (last < 1 || scroll <= tops[0]!) return 0;
  for (let i = 0; i < last; i++) {
    const a = tops[i]!, b = tops[i + 1]!;
    if (scroll < b) return b > a ? i + (scroll - a) / (b - a) : i;
  }
  return last;
}

/** The opposite: the scroll position for a place along the stops. */
export function scrollAt(p: number, tops: number[]): number {
  const i = clamp(Math.floor(p), 0, tops.length - 1);
  const a = tops[i] ?? 0;
  return a + (p - i) * ((tops[i + 1] ?? a) - a);
}

/** Text is clear while pinned (the first quarter of a leg) and faded out for the drive. */
export function textOpacity(p: number, stop: number): number {
  const d = p - stop;
  return d < 0 ? clamp(1 - (-d - 0.05) / 0.2) : clamp(1 - (d - 0.25) / 0.17);
}

/** Without the 3D, the outline waits at each stop and moves while the text is away. */
export function settle(p: number): number {
  const i = Math.floor(p), t = clamp((p - i - 0.25) / 0.6);
  return i + t * t * (3 - 2 * t);
}

/** Share of the track driven, from progress and the share at each stop (first is 0, last is 1). */
export function drivenAt(p: number, shares: number[]): number {
  const i = clamp(Math.floor(p), 0, shares.length - 1);
  const a = shares[i]!;
  return clamp(a + (p - i) * ((shares[i + 1] ?? a) - a));
}
