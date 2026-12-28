// Scroll position -> place on the lap, and the calm follower that the camera listens to.
// Places are numbers: 0 is the start, 1 is serving-labs, 1.5 is halfway to the next stop.

/** Seconds a leg takes when nothing else is said. */
export const LEG_SECONDS = 6;
/** Further away than this, the view fades across instead of racing through scenes. */
export const FADE_BEYOND = 1.35;
const FADE_OUT = 0.35, FADE_IN = 0.6, ACCEL = 2.9;
/** Pulled along by scrolling, the car answers faster and is as quick as it ever gets: it has to stop as soon as the scrolling does. */
const QUICK = 1.5, BRISK = 6;

/** Top of every stop section (px) and where the scroll is now -> place on the lap. `hold` is how long a stop stays still. */
export function placeFromScroll(tops: number[], hold: number, y: number): number {
  for (let i = 0; i < tops.length - 1; i++) {
    const leave = tops[i] + hold;
    if (y <= leave) return i;
    if (y < tops[i + 1]) return i + (y - leave) / (tops[i + 1] - leave);
  }
  return tops.length - 1;
}

/** The same with the landing page, which lies above the first stop: -1 there, -0.5 halfway down to the start. `wait` is how long it stays still. */
export function placeOnPage(tops: number[], hold: number, wait: number, y: number): number {
  const top = tops[0]!; // a window with odd zoom can stop a part of a pixel short of a stop
  return top > 0 && y < top - 1 ? Math.max(0, y - wait) / Math.max(1, top - wait) - 1 : placeFromScroll(tops, hold, y);
}

export interface Follow { pos: number; vel: number; fade: number; phase: 'drive' | 'out' | 'in' }
export const startFollow = (pos = 0): Follow => ({ pos, vel: 0, fade: 1, phase: 'drive' });

/** One frame of following. `seconds` is what the leg the car is on takes at full speed. `fade` is 1 when the picture is fully visible. `pulled`: by scrolling, a short way at a time. */
export function follow(s: Follow, target: number, dt: number, seconds = LEG_SECONDS, pulled = false): Follow {
  dt = Math.min(dt, 0.1);
  const gap = target - s.pos;
  if (s.phase === 'out' || (s.phase === 'drive' && Math.abs(gap) > FADE_BEYOND)) {
    const fade = s.fade - dt / FADE_OUT;
    if (fade > 0) return { ...s, vel: s.vel * (1 - dt * 3), pos: s.pos, fade, phase: 'out' };
    return { pos: target, vel: 0, fade: 0, phase: 'in' };
  }
  const fade = Math.min(1, s.fade + dt / FADE_IN);
  // far behind the page: hurry a little
  const late = Math.min(1, Math.max(0, (Math.abs(gap) * seconds - 1.5) / 3)), top = (pulled ? QUICK : 1 + .5 * late) / seconds, accel = (pulled ? BRISK : ACCEL) / seconds, near = pulled ? 8 : 4, there = pulled ? .003 / seconds : 1e-5;
  // the speed that can still brake to a stop exactly at the target, limited to a calm top speed
  const want = Math.sign(gap) * Math.min(top, Math.sqrt(2 * accel * 0.6 * Math.abs(gap)), Math.abs(gap) * near);
  const dv = accel * dt, vel = Math.abs(want) < Math.abs(s.vel) && want * s.vel >= 0 ? want : s.vel + Math.max(-dv, Math.min(dv, want - s.vel));
  let pos = s.pos + vel * dt;
  if ((target - pos) * gap <= 0 || Math.abs(target - pos) < there) return { pos: target, vel: 0, fade, phase: fade < 1 ? 'in' : 'drive' };
  return { pos, vel, fade, phase: fade < 1 && s.phase === 'in' ? 'in' : 'drive' };
}
