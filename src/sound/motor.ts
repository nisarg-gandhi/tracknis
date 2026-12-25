// A V8 or V10 worked out sample by sample: every cylinder lets out its own puff, and each side of the engine blows through its own pipe.
// No page or sound-card code in here, so it runs in the browser's sound thread, and in the tools and tests.
import { seeded } from '../dots/random';

export interface Voice {
  id: string; name: string;
  /** When each cylinder fires, in degrees of two turns, and which side of the engine it is on. */
  fires: number[]; side: number[];
  /** Turns a minute, ticking over and flat out. Low numbers are what keep it deep. */
  idle: number; top: number;
  /** How long a puff takes down each exhaust pipe and back, in milliseconds, and how much of it comes back. */
  pipes: [number, number]; ring: number;
  /** How much of one side is heard through the other. Less makes the beat between the sides plainer. */
  cross: number;
  /** Weight at the bottom and in the throat (Hz, amount), and where the top end stops with the throttle shut and open (Hz). */
  low: [number, number]; throat: [number, number]; dull: number; bright: number;
  /** Roughness: how uneven the puffs are, how much air rushes along, how hard it is driven. */
  uneven: number; air: number; drive: number;
  /** Chance of a pop per puff just after the throttle shuts at speed. */
  pops: number;
}

const TURN = 720;
/** Even spacing, in firing order, sides taking turns; `odd` makes every second one late. */
const taking = (n: number, odd = 0) => ({ fires: Array.from({ length: n }, (_, i) => i * TURN / n + (i % 2) * odd), side: Array.from({ length: n }, (_, i) => i % 2) });
/** The big V8: in every round each side fires twice in a row once, which makes the lope. */
const loping = { fires: [0, 90, 180, 270, 360, 450, 540, 630], side: [0, 1, 0, 0, 1, 0, 1, 1] };

export const VOICES: Voice[] = [
  // a wide V10: the puffs come 90 and 54 degrees apart in turn
  { id: 'v10-low', name: 'V10 low', ...taking(10, 18), idle: 900, top: 5200, pipes: [8.2, 7.7], ring: .62, cross: .20, low: [78, 2.6], throat: [600, .3], dull: 900, bright: 6400, uneven: .10, air: .30, drive: 1.5, pops: .010 },
  { id: 'v10-race', name: 'V10 racing', ...taking(10), idle: 1300, top: 6600, pipes: [5.5, 5.2], ring: .60, cross: .34, low: [80, 5], throat: [478, .2], dull: 1100, bright: 6800, uneven: .07, air: .34, drive: 1.6, pops: .012 },
  { id: 'v8-rumble', name: 'V8 rumble', ...loping, idle: 750, top: 5400, pipes: [8.7, 10.3], ring: .43, cross: .08, low: [76, 2], throat: [478, .1], dull: 900, bright: 6400, uneven: .13, air: .26, drive: 1.8, pops: .018 },
  { id: 'v8-race', name: 'V8 racing', ...loping, idle: 1100, top: 6800, pipes: [6.4, 6.6], ring: .32, cross: .28, low: [80, 4], throat: [650, .15], dull: 1000, bright: 6800, uneven: .09, air: .32, drive: 1.5, pops: .012 },
];

/** One bell-shaped ring at a pitch. */
class Ring {
  private x1 = 0; private x2 = 0; private y1 = 0; private y2 = 0; private b: number; private a1: number; private a2: number;
  constructor(rate: number, hz: number, q: number) { const w = 2 * Math.PI * hz / rate, al = Math.sin(w) / (2 * q), a0 = 1 + al; this.b = al / a0; this.a1 = -2 * Math.cos(w) / a0; this.a2 = (1 - al) / a0; }
  go(x: number) { const y = this.b * (x - this.x2) - this.a1 * this.y1 - this.a2 * this.y2; this.x2 = this.x1; this.x1 = x; this.y2 = this.y1; return (this.y1 = y); }
}
/** One side: puffs go in, bounce off the open end of the pipe, and come out rounder. */
class Side {
  /** The same puffs three ways: the crack, the push behind it, and the long breath. */
  crack = 0; push = 0; breath = 0; private line: Float32Array; private at = 0; private damp = 0; private slow = 0; private a = 0; private b = 0; private dark = 0; private edge: number; private low: Ring; private throat: Ring; private soft: number;
  constructor(private rate: number, private v: Voice, ms: number, k: number) { this.line = new Float32Array(Math.max(8, Math.round(rate * ms / 1000))); this.low = new Ring(rate, v.low[0] * k, 1); this.throat = new Ring(rate, v.throat[0] * k, 1.2); this.soft = 1 - Math.exp(-2 * Math.PI * 1900 / rate); this.edge = 1 - Math.exp(-2 * Math.PI * 650 / rate); }
  go(x: number, cut: number, open: number) {
    const v = this.v; this.damp += (this.line[this.at]! - this.damp) * this.soft;
    const y = x - v.ring * this.damp; this.line[this.at] = y; if (++this.at === this.line.length) this.at = 0;
    // steady pressure is not sound: only the changes are
    this.slow += (y - this.slow) * (420 / this.rate); const z = y - this.slow, w = z + v.low[1] * (.35 + .65 * open) * this.low.go(z) + v.throat[1] * this.throat.go(z);
    this.a += (w - this.a) * cut; this.b += (this.a - this.b) * cut; this.dark += (this.b - this.dark) * this.edge;
    // an open pipe throws the upper part of the sound out better than the lower
    return this.b + 2.4 * (this.b - this.dark);
  }
}
/** The metal and the walls around it: four short echoes that feed each other, so no two moments are quite the same. */
class Room {
  private d: Float32Array[]; private i = [0, 0, 0, 0]; private s = [0, 0, 0, 0]; private soft: number;
  left = 0; right = 0;
  constructor(rate: number, private keep = .60) { this.d = [5.3, 8.9, 13.7, 19.1].map((ms) => new Float32Array(Math.round(rate * ms / 1000))); this.soft = 1 - Math.exp(-2 * Math.PI * 2600 / rate); }
  go(l: number, r: number) {
    const { d, i, s, soft, keep } = this; for (let k = 0; k < 4; k++) s[k]! += (d[k]![i[k]!]! - s[k]!) * soft;
    const a = s[0]! + s[1]!, b = s[0]! - s[1]!, c = s[2]! + s[3]!, e = s[2]! - s[3]!, h = keep * .5;
    d[0]![i[0]!] = l + h * (a + c); d[1]![i[1]!] = r + h * (b + e); d[2]![i[2]!] = l + h * (a - c); d[3]![i[3]!] = r + h * (b - e);
    for (let k = 0; k < 4; k++) if (++i[k]! === d[k]!.length) i[k] = 0; this.left = s[0]! + s[2]!; this.right = s[1]! + s[3]!;
  }
}

export class Motor {
  /** Where the engine wants to be: turns a minute, and how far the throttle is open (0 to 1). */
  rpm: number; load = 0; limiter = false;
  /** Seconds left of the dip while a higher gear goes in, and of the touch of throttle before a lower one. `heat` is what is left to pop after the throttle shuts. */
  private gap = 0; private blip = 0; private heat = 0;
  private now: number; private open = 0; private gate = 1; private phase = 0; private chop = 0; private drift = 0; private want = 0; private hush = 0; private hiss = 0;
  private r = seeded(9); private sides: [Side, Side]; private room: Room; private draw: Ring; private late: Float64Array; private from: Float64Array; private prev: Float64Array;
  constructor(private rate: number, readonly v: Voice) {
    this.rpm = this.now = v.idle; const n = v.fires.length; this.from = Float64Array.from(v.fires, (f) => f / TURN); this.prev = new Float64Array(n).fill(1);
    // the way from each cylinder to the pipe is not equally long
    this.late = Float64Array.from({ length: n }, (_, i) => .0002 + .0010 * ((i * .618) % 1));
    this.sides = [new Side(rate, v, v.pipes[0], 1), new Side(rate, v, v.pipes[1], 1.12)]; this.room = new Room(rate); this.draw = new Ring(rate, v.low[0] * 2, 1.4);
  }
  shift(up: boolean) { if (up) this.gap = .09; else this.blip = .16; }
  /** Adds the next stretch of sound to the left and right. */
  run(left: Float32Array, right: Float32Array) {
    const { v, rate, from, late, prev, r, sides: [A, B], room } = this, n = from.length, slowly = (s: number) => 1 - Math.exp(-1 / (rate * s)), near = slowly(.018), opens = slowly(.05), shuts = slowly(.10), snap = slowly(.016), cools = slowly(.45), wander = slowly(.05), each = Math.sqrt(8 / n);
    const cycle = 120 / Math.max(300, this.now), open0 = this.open, keep = (s: number) => Math.exp(-1 / (rate * s));
    // how long the crack, the push and the breath last: the first in time, the others in turns of the engine
    const kCrack = keep(.00016 + .00034 * (1 - open0)), kPush = keep(.0004 + .030 * cycle), kBreath = keep(.075 * cycle);
    for (let i = 0; i < left.length; i++) {
      if (r() < 12 / rate) this.want = (r() - .5) * 2; this.drift += (this.want - this.drift) * wander;
      this.now += (this.rpm - this.now) * near; if (this.gap > 0) this.gap -= 1 / rate; if (this.blip > 0) this.blip -= 1 / rate; const foot = this.blip > 0 ? Math.max(.4, this.load) : this.load; this.open += (foot - this.open) * (foot > this.open ? opens : shuts); const open = this.open, fast = this.now / v.top, pull = .26 + .74 * fast ** 1.4; this.heat += ((open > .6 ? 1 : 0) - this.heat) * (open > .6 ? opens : cools);
      const turn = this.now * (1 + this.drift * (.005 + .034 * (1 - open) * (1 - fast) ** 2)) / 120; this.phase += turn / rate; if (this.phase >= 1) this.phase -= 1;
      // the pit limiter leaves some puffs out
      if (this.limiter) this.chop = (this.chop + 11 / rate) % 1; this.gate += ((this.gap > 0 ? .4 : this.limiter && this.chop > .55 ? .72 : 1) - this.gate) * snap;
      A.crack *= kCrack; A.push *= kPush; A.breath *= kBreath; B.crack *= kCrack; B.push *= kPush; B.breath *= kBreath; let suck = 0;
      for (let k = 0; k < n; k++) {
        let p = this.phase - from[k]! - late[k]! * turn; p -= Math.floor(p);
        if (p < prev[k]!) {
          const S = v.side[k] ? B : A, pop = open < .3 && fast > .42 && r() < v.pops * this.heat ? 1.2 + 1.4 * r() : 0, a = each * (1 + (r() - .5) * 2 * v.uneven * (1 + 2.6 * (1 - open))) * (.70 * (1 - open) + pull * open) * this.gate + pop;
          S.crack += a; S.push += a; S.breath += .55 * a;
        }
        prev[k] = p; if (p > .5 && p < .75) suck += Math.sin(Math.PI * (p - .5) * 4);
      }
      let a = A.push - A.crack + A.breath, b = B.push - B.crack + B.breath;
      // air rushing past, only while something flows
      const w = r() * 2 - 1; this.hush += (w - this.hush) * .30; this.hiss += (this.hush - this.hiss) * .04; const rush = v.air * (.3 + .7 * open) * (.4 + .6 * fast) * (this.hush - this.hiss) * 1.6; a += rush * a; b += rush * b;
      const cut = 1 - Math.exp(-2 * Math.PI * (v.dull * 1.6 + (v.bright - v.dull * 1.6) * open * (.4 + .6 * fast)) / rate), one = A.go(a, cut, open), two = B.go(b, cut, open), intake = this.draw.go(suck * each) * open * (.15 + .65 * fast * fast);
      room.go(one, two); let l = one * (1 - v.cross) + two * v.cross, q = two * (1 - v.cross) + one * v.cross; const L = l * .70 + q * .30 + intake + room.left * .34, R = q * .70 + l * .30 + intake + room.right * .34, d = v.drive * (.24 + .06 * open);
      // driven hard, pressure pushes one way more than the other
      l = L * d; q = R * d; left[i]! += Math.tanh(l + .22 * l * l) * .85; right[i]! += Math.tanh(q + .22 * q * q) * .85;
    }
  }
}

export interface Word { voice?: string; rpm?: number; load?: number; limiter?: boolean; shift?: 'up' | 'down' }
/** Does what a message says, and gives back the engine that runs from now on. */
export function told(m: Motor, w: Word, rate: number) {
  if (w.voice && w.voice !== m.v.id) m = new Motor(rate, VOICES.find((v) => v.id === w.voice) ?? VOICES[0]!);
  if (w.rpm) m.rpm = w.rpm; if (w.load !== undefined) m.load = w.load; if (w.limiter !== undefined) m.limiter = w.limiter; if (w.shift) m.shift(w.shift === 'up'); return m;
}
