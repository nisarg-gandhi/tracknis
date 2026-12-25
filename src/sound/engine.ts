// The sound of the car, made on the spot: the engine itself (motor.ts), plus wind, tyres, kerbs and knocks. No recordings.
// `hear` takes what the car is doing, once per picture. If nobody calls it for a moment, it falls silent by itself.
import { GRID, IDLE, SHIFT, revs } from '../race/gears';
import { Motor, VOICES, told, type Word } from './motor';
import address from './motor.worklet.ts?worker&url';
import { hiss } from './noise';

export interface Heard {
  phase: string; kmh: number; gear: number; gas: boolean; limiter: boolean;
  /** How hard a wall was hit, and from 0 to 1: kerb under the wheels, tyres sliding. */
  hit: number; kerb: number; slide: number;
}

/** The engine as part of the sound graph, and a way to talk to it. */
async function motor(ctx: BaseAudioContext, voice: string): Promise<[AudioNode, (w: Word) => void]> {
  // the sound thread is only there on https and on this computer; elsewhere the page itself does the work
  if (ctx.audioWorklet) { await ctx.audioWorklet.addModule(address); const n = new AudioWorkletNode(ctx, 'motor', { numberOfInputs: 0, outputChannelCount: [2] }), say = (w: Word) => n.port.postMessage(w); say({ voice }); return [n, say]; }
  let m = told(new Motor(ctx.sampleRate, VOICES[0]!), { voice }, ctx.sampleRate); const n = ctx.createScriptProcessor(2048, 0, 2);
  n.onaudioprocess = ({ outputBuffer: o }) => { const l = o.getChannelData(0), r = o.getChannelData(1); l.fill(0); r.fill(0); for (let i = 0; i < l.length; i += 128) m.run(l.subarray(i, i + 128), r.subarray(i, i + 128)); }; return [n, (w) => { m = told(m, w, ctx.sampleRate); }];
}

export class Engine {
  private rpm = IDLE; private last = -1; private gear = 1; private hit = 0; private knock = 0; private bumps: OscillatorNode; private g: Record<'wind' | 'road' | 'slide' | 'kerb' | 'all', GainNode>; private air: BiquadFilterNode; private squeal: BiquadFilterNode; private noise: AudioBuffer; private v = VOICES[0]!;
  static async start(ctx: BaseAudioContext, out: AudioNode, voice: string) { const [node, say] = await motor(ctx, voice), e = new Engine(ctx, out, node, say); e.voice(voice); return e; }

  private constructor(private ctx: BaseAudioContext, out: AudioNode, node: AudioNode, private say: (w: Word) => void) {
    const gain = (v: number, to: AudioNode) => { const g = ctx.createGain(); g.gain.value = v; g.connect(to); return g; };
    const filter = (type: BiquadFilterType, f: number, q: number, to: AudioNode) => { const n = ctx.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = q; n.connect(to); return n; };
    const play = (to: AudioNode, speed = 1) => { const s = ctx.createBufferSource(); s.buffer = this.noise; s.loop = true; s.playbackRate.value = speed; s.connect(to); s.start(); };
    this.noise = hiss(ctx);
    // everything ends in one place that keeps the loudest moments in check
    const press = ctx.createDynamicsCompressor(); press.threshold.value = -12; press.ratio.value = 4; press.attack.value = .006; press.release.value = .18; press.connect(gain(.86, out));
    const all = gain(0, press); node.connect(gain(.75, all));
    const wind = gain(0, all), road = gain(0, all), slide = gain(0, all), kerb = gain(0, all);
    this.air = filter('bandpass', 500, .4, wind); play(this.air, .93); play(filter('lowpass', 150, .6, road), .71); this.squeal = filter('bandpass', 760, 3, slide); play(this.squeal);
    this.bumps = ctx.createOscillator(); this.bumps.type = 'sawtooth'; this.bumps.connect(filter('lowpass', 200, .8, kerb)); this.bumps.start();
    this.g = { wind, road, slide, kerb, all };
  }
  voice(id: string) { this.v = VOICES.find((v) => v.id === id) ?? this.v; this.say({ voice: this.v.id }); }

  /** A knock against a wall. */
  private thud(at: number, long: number, f: number, q: number, v: number) {
    const s = this.ctx.createBufferSource(), n = this.ctx.createBiquadFilter(), g = this.ctx.createGain(); s.buffer = this.noise; n.type = 'bandpass'; n.frequency.value = f; n.Q.value = q;
    g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(v, at + .002); g.gain.setTargetAtTime(0, at + .003, long / 4); s.connect(n).connect(g).connect(this.g.all); s.start(at, Math.random() * 1.5, long * 2);
  }

  hear(h: Heard, at = this.ctx.currentTime) {
    const dt = this.last < 0 ? .03 : Math.min(.1, Math.max(0, at - this.last)), G = this.g, to = (p: AudioParam, v: number, t: number) => { p.setTargetAtTime(v, at, t); }, waiting = h.phase === 'lights'; this.last = at;
    const want = waiting ? (h.gas ? GRID : IDLE) : revs(h.kmh, h.gear, h.gas), shifted = h.gear !== this.gear && h.gear > 0 && this.gear > 0 && !waiting && h.kmh > 20, quick = shifted ? .02 : waiting ? (h.gas ? .22 : .38) : .07;
    this.rpm += (want - this.rpm) * (1 - Math.exp(-dt / quick)); const { idle, top } = this.v, fast = Math.min(1, Math.abs(h.kmh) / 300);
    this.say({ rpm: idle + (top - idle) * (this.rpm - IDLE) / (SHIFT - IDLE), load: Number(h.gas), limiter: h.limiter && h.gas, ...(shifted && { shift: h.gear > this.gear ? 'up' as const : 'down' as const }) });
    to(G.wind.gain, .13 * fast * fast, .12); to(this.air.frequency, 300 + 500 * fast, .12); to(G.road.gain, .40 * fast, .12); to(G.slide.gain, .30 * h.slide, .05); to(this.squeal.frequency, 620 + 260 * h.slide, .08); to(G.kerb.gain, .26 * h.kerb, .02); to(this.bumps.frequency, Math.max(12, Math.abs(h.kmh) / 3.6 / 1.3), .03);
    if (h.hit > this.hit + 1.5 && at > this.knock) { this.knock = at + .14; const v = Math.min(1, h.hit / 14); this.thud(at, .16, 130, .7, 1.5 * v); this.thud(at, .09, 900, .8, .4 * v); }
    this.hit = h.hit; this.gear = h.gear;
    // up now, and down again soon unless the next picture says otherwise
    G.all.gain.cancelScheduledValues(at); G.all.gain.setTargetAtTime(1, at, .06); G.all.gain.setTargetAtTime(0, at + .30, .07);
  }
}
