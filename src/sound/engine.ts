// The sound of the car, made on the spot: a V6 as it fires, plus wind, tyres, kerbs and knocks. No recordings.
// `hear` takes what the car is doing, once per picture. If nobody calls it for a moment, it falls silent by itself.
import { seeded } from '../dots/random';
import { GRID, IDLE, SHIFT, revs } from '../race/gears';
import { hiss } from './noise';

export interface Heard {
  phase: string; kmh: number; gear: number; gas: boolean; limiter: boolean;
  /** How hard a wall was hit, and from 0 to 1: kerb under the wheels, tyres sliding. */
  hit: number; kerb: number; slide: number;
}
/** The loop is recorded at this many turns a minute and played faster or slower. */
const BASE = 9000, CYCLES = 48;
/** When the six cylinders fire, in degrees of two turns. Uneven, as in the real engine, which is where the growl comes from. */
const FIRES = [0, 96, 240, 336, 480, 576], LOUD = [1, .84, .95, .8, 1.05, .9];

/** Many turns of the engine as one seamless loop. `hard`: throttle open. */
function loop(ctx: BaseAudioContext, hard: boolean) {
  const cycle = ctx.sampleRate * 120 / BASE, n = Math.round(cycle * CYCLES), b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0), r = seeded(hard ? 21 : 22), w = 2 * Math.PI / ctx.sampleRate;
  const long = Math.round(ctx.sampleRate * .012), fade = hard ? 430 : 300;
  for (let c = 0; c < CYCLES; c++) for (let k = 0; k < 6; k++) {
    const at = Math.round((c + FIRES[k]! / 720 + (r() - .5) * .006) * cycle), a = LOUD[k]! * (1 + (r() - .5) * (hard ? .16 : .5)), f = (hard ? 410 : 250) * (1 + (r() - .5) * .05);
    for (let i = 0; i < long; i++) {
      const t = i / ctx.sampleRate, up = Math.min(1, i / (hard ? 5 : 16)), e = Math.exp(-t * fade) * up;
      d[(at + i) % n]! += a * e * (Math.sin(w * f * i) + (hard ? .55 * Math.sin(w * f * 2.63 * i + .4) + .30 * Math.sin(w * f * 5.4 * i) * Math.exp(-t * 500) + .16 * (r() * 2 - 1) : .12 * (r() * 2 - 1)));
    }
  }
  let mean = 0, top = 0; for (const x of d) mean += x / n; for (const x of d) top = Math.max(top, Math.abs(x - mean)); for (let i = 0; i < n; i++) d[i] = (d[i]! - mean) / top;
  return b;
}

export class Engine {
  private rpm = IDLE; private load = 0; private last = -1; private gear = 1; private gas = false; private hit = 0; private knock = 0;
  private hard: AudioBufferSourceNode; private soft: AudioBufferSourceNode; private spin: OscillatorNode; private spin2: OscillatorNode; private bumps: OscillatorNode;
  private g: Record<'hard' | 'soft' | 'body' | 'cut' | 'pulse' | 'spin' | 'wind' | 'road' | 'slide' | 'kerb' | 'all', GainNode>; private tone: BiquadFilterNode; private air: BiquadFilterNode; private squeal: BiquadFilterNode; private noise: AudioBuffer;

  constructor(private ctx: BaseAudioContext, out: AudioNode) {
    const gain = (v: number, to?: AudioNode | AudioParam) => { const g = ctx.createGain(); g.gain.value = v; if (to) g.connect(to as AudioNode); return g; };
    const filter = (type: BiquadFilterType, f: number, q: number, to: AudioNode, db = 0) => { const n = ctx.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = q; n.gain.value = db; n.connect(to); return n; };
    const play = (b: AudioBuffer, to: AudioNode) => { const s = ctx.createBufferSource(); s.buffer = b; s.loop = true; s.connect(to); s.start(); return s; };
    const osc = (type: OscillatorType, f: number, to: AudioNode) => { const o = ctx.createOscillator(); o.type = type; o.frequency.value = f; o.connect(to); o.start(); return o; };
    this.noise = hiss(ctx);
    // everything ends in one place that keeps the loudest moments in check
    const press = ctx.createDynamicsCompressor(); press.threshold.value = -16; press.ratio.value = 5; press.attack.value = .004; press.release.value = .16; press.connect(gain(.42, out));
    const all = gain(0, press), body = gain(0, all), cut = gain(1, body), pulse = gain(1, cut);
    // the exhaust: a little grit, then the pipes, then how bright it is
    this.tone = filter('lowpass', 2000, .5, pulse); const pipes = filter('peaking', 290, 1, filter('peaking', 1150, 1.1, filter('highpass', 70, .7, this.tone), 5), 4), grit = ctx.createWaveShaper(), curve = new Float32Array(1025); for (let i = 0; i < 1025; i++) { const x = i / 512 - 1; curve[i] = Math.tanh(x * 2.1) / Math.tanh(2.1); } grit.curve = curve; grit.connect(pipes);
    const hard = gain(0, grit), soft = gain(0, grit); this.hard = play(loop(ctx, true), hard); this.soft = play(loop(ctx, false), soft);
    // the pit limiter chops the sound; the turbo whistles above it
    const chop = gain(0, pulse.gain); osc('square', 13, chop);
    const spin = gain(0, all); this.spin = osc('sine', 3000, spin); this.spin2 = osc('sine', 4510, gain(.4, spin));
    const wind = gain(0, all), road = gain(0, all), slide = gain(0, all), kerb = gain(0, all);
    this.air = filter('bandpass', 700, .45, wind); play(this.noise, this.air).playbackRate.value = .93; play(this.noise, filter('lowpass', 170, .6, road)).playbackRate.value = .71;
    this.squeal = filter('bandpass', 1050, 7, slide); play(this.noise, this.squeal); this.bumps = osc('sawtooth', 30, filter('lowpass', 240, .8, kerb));
    this.g = { hard, soft, body, cut, pulse: chop, spin, wind, road, slide, kerb, all };
  }

  /** A short noise: a pop from the exhaust, a knock against a wall. */
  private burst(at: number, long: number, f: number, q: number, v: number) {
    const s = this.ctx.createBufferSource(), n = this.ctx.createBiquadFilter(), g = this.ctx.createGain(); s.buffer = this.noise; n.type = 'bandpass'; n.frequency.value = f; n.Q.value = q;
    g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(v, at + .002); g.gain.setTargetAtTime(0, at + .003, long / 4); s.connect(n).connect(g).connect(this.g.all); s.start(at, Math.random() * 1.5, long * 2);
  }

  hear(h: Heard, at = this.ctx.currentTime) {
    const dt = this.last < 0 ? .03 : Math.min(.1, Math.max(0, at - this.last)), G = this.g, to = (p: AudioParam, v: number, t: number) => { p.setTargetAtTime(v, at, t); }, waiting = h.phase === 'lights'; this.last = at;
    const want = waiting ? (h.gas ? GRID : IDLE) : revs(h.kmh, h.gear, h.gas), shifted = h.gear !== this.gear && h.gear > 0 && this.gear > 0 && !waiting && h.kmh > 20, quick = shifted ? .02 : waiting ? (h.gas ? .16 : .30) : .06;
    this.rpm += (want - this.rpm) * (1 - Math.exp(-dt / quick)); const flutter = waiting && h.gas && this.rpm > GRID - 500 ? Math.random() * 500 : 0, rev = this.rpm - flutter, r = rev / SHIFT, fast = Math.min(1, Math.abs(h.kmh) / 300);
    this.load += (Number(h.gas) - this.load) * (1 - Math.exp(-dt / .045));
    if (shifted) {
      const up = h.gear > this.gear; G.cut.gain.cancelScheduledValues(at); G.cut.gain.setTargetAtTime(up ? .12 : .5, at, .006); G.cut.gain.setTargetAtTime(up ? 1.12 : 1.25, at + (up ? .045 : .02), .010); G.cut.gain.setTargetAtTime(1, at + .10, .05);
      if (up) this.burst(at + .046, .05, 420, .8, .5);
    }
    // closing the throttle at high revs: a few pops
    if (this.gas && !h.gas && r > .7 && !waiting) for (let i = 0, t = .05; i < 4; i++) { t += .04 + Math.random() * .09; this.burst(at + t, .04, 380 + Math.random() * 500, 1.2, .25 + Math.random() * .35); }
    for (const s of [this.hard, this.soft]) to(s.playbackRate, rev / BASE, .02);
    to(G.hard.gain, .95 * this.load, .02); to(G.soft.gain, .20 + .55 * (1 - this.load), .03); to(G.body.gain, (.34 + .30 * r) * (.52 + .48 * this.load), .03); to(this.tone.frequency, (900 + 1500 * r) * (1 - this.load) + (1500 + 5600 * r * r) * this.load, .03);
    to(G.pulse.gain, h.limiter && h.gas ? .42 : 0, .02); to(this.spin.frequency, 2300 + 3900 * r, .16); to(this.spin2.frequency, (2300 + 3900 * r) * 1.503, .16); to(G.spin.gain, .013 * r * r * (.35 + .65 * this.load), .12);
    to(G.wind.gain, .30 * fast * fast, .12); to(this.air.frequency, 380 + 900 * fast, .12); to(G.road.gain, .55 * fast, .12); to(G.slide.gain, .55 * h.slide, .05); to(this.squeal.frequency, 850 + 500 * h.slide + 200 * fast, .08); to(G.kerb.gain, .34 * h.kerb, .02); to(this.bumps.frequency, Math.max(12, Math.abs(h.kmh) / 3.6 / 1.3), .03);
    if (h.hit > this.hit + 1.5 && at > this.knock) { this.knock = at + .14; const v = Math.min(1, h.hit / 14); this.burst(at, .16, 150, .7, 1.6 * v); this.burst(at, .09, 1500, .8, .5 * v); }
    this.hit = h.hit; this.gear = h.gear; this.gas = h.gas;
    // up now, and down again soon unless the next picture says otherwise
    G.all.gain.cancelScheduledValues(at); G.all.gain.setTargetAtTime(1, at, .06); G.all.gain.setTargetAtTime(0, at + .30, .07);
  }
}
