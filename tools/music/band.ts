// Plays written notes: a warm pad, bass, plucked and electric-piano notes, a soft lead and drums, in a large room.
import { seeded } from '../../src/dots/random';
import { hiss } from '../../src/sound/noise';
import type { Note, Track } from './tracks';

const hz = (key: number) => 440 * 2 ** ((key - 69) / 12);
/** The echo of a large room: noise that dies away and gets darker, different left and right. */
function room(ctx: BaseAudioContext, seconds = 2.8) {
  const n = Math.round(ctx.sampleRate * seconds), b = ctx.createBuffer(2, n, ctx.sampleRate);
  for (let c = 0; c < 2; c++) { const d = b.getChannelData(c), r = seeded(70 + c); let y = 0; for (let i = 0; i < n; i++) { const t = i / n; y += (r() * 2 - 1 - y) * (.5 - .42 * t); d[i] = y * Math.exp(-6.2 * t) * Math.min(1, i / (ctx.sampleRate * .012)); } }
  return b;
}

export class Band {
  private out: GainNode; private dry: GainNode; private wet: GainNode; private echo: GainNode; private duck: GainNode; private noise: AudioBuffer;
  constructor(private ctx: BaseAudioContext, to: AudioNode, track: Track) {
    const gain = (v: number, ...next: AudioNode[]) => { const g = ctx.createGain(); g.gain.value = v; for (const n of next) g.connect(n); return g; };
    this.noise = hiss(ctx); this.out = gain(1, this.filter('highpass', 32, .7, to)); this.dry = gain(1, this.out);
    const hall = ctx.createConvolver(); hall.buffer = room(ctx); hall.connect(gain(.62, this.out)); this.wet = gain(1, hall);
    // echoes three quarters of a beat apart, each darker than the last, some of it into the room
    const wait = ctx.createDelay(2), dark = ctx.createBiquadFilter(); wait.delayTime.value = .75 * 60 / track.bpm; dark.type = 'lowpass'; dark.frequency.value = 2100; this.echo = gain(1, wait); wait.connect(dark); dark.connect(gain(.40, wait)); dark.connect(gain(.55, this.dry, this.wet));
    this.duck = gain(1, this.dry, this.wet);
  }
  private osc(type: OscillatorType, f: number, at: number, end: number, to: AudioNode, cents = 0) { const o = this.ctx.createOscillator(); o.type = type; o.frequency.value = f; o.detune.value = cents; o.connect(to); o.start(at); o.stop(end); return o; }
  private filter(type: BiquadFilterType, f: number, q: number, to: AudioNode) { const n = this.ctx.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = q; n.connect(to); return n; }
  /** A volume that rises, holds for `long`, and dies away. */
  private shape(at: number, up: number, long: number, down: number, v: number, ...to: AudioNode[]) { const g = this.ctx.createGain(), p = g.gain; p.setValueAtTime(0, at); p.linearRampToValueAtTime(v, at + up); p.setValueAtTime(v, at + Math.max(up, long)); p.setTargetAtTime(0, at + Math.max(up, long), down); for (const t of to) g.connect(t); return g; }
  /** A volume that is loudest at once and dies away, like something struck. */
  private strike(at: number, down: number, v: number, ...to: (AudioNode | AudioParam)[]) { const g = this.ctx.createGain(), p = g.gain; p.setValueAtTime(0, at); p.linearRampToValueAtTime(v, at + .004); p.setTargetAtTime(0, at + .004, down); for (const t of to) g.connect(t as AudioNode); return g; }
  private send(v: number, to: AudioNode) { const g = this.ctx.createGain(); g.gain.value = v; g.connect(to); return g; }
  private brush(at: number, long: number, type: BiquadFilterType, f: number, v: number, wet: number) { const s = this.ctx.createBufferSource(), g = this.strike(at, long, v, this.dry, this.send(wet, this.wet)); s.buffer = this.noise; s.connect(this.filter(type, f, .7, g)); s.start(at, (at * 7.31) % 1.5, long * 8); }

  /** `at`: when, on the clock of the sound itself. `beat`: seconds in one beat. */
  play(n: Note, at: number, beat: number) {
    const long = n.long * beat, f = hz(n.pitch), v = n.v;
    if (n.voice === 'pad') {
      const end = at + long + 3.2, g = this.shape(at, .9, long, .55, .052 * v, this.duck), tone = this.filter('lowpass', 500, .6, g); tone.frequency.setValueAtTime(480, at); tone.frequency.linearRampToValueAtTime(1250, at + long * .55); tone.frequency.linearRampToValueAtTime(620, at + long + 1);
      for (const [cents, side] of [[-6, -.7], [6, .7]] as const) { const p = this.ctx.createStereoPanner(); p.pan.value = side; p.connect(tone); this.osc('sawtooth', f, at, end, p, cents); }
      this.osc('triangle', f, at, end, tone);
    } else if (n.voice === 'bass') {
      const end = at + long + .5, g = this.shape(at, .012, long * .8, .07, .19 * v, this.dry), tone = this.filter('lowpass', 620, 1.1, g); tone.frequency.setTargetAtTime(230, at + .02, .16); this.osc('sine', f, at, end, g); this.osc('sawtooth', f, at, end, this.send(.95, tone), 3);
    } else if (n.voice === 'arp') {
      const g = this.strike(at, .13, .105 * v, this.dry, this.send(.55, this.echo), this.send(.35, this.wet)), tone = this.filter('lowpass', 2600, 1.4, g); tone.frequency.setTargetAtTime(700, at, .07); this.osc('triangle', f, at, at + 1, tone); this.osc('sawtooth', f, at, at + 1, this.send(.22, tone), -4);
    } else if (n.voice === 'keys') {
      // an electric piano: one tone gently bends another, most of all when struck
      const down = .35 + long * .32, end = at + down * 6, g = this.strike(at, down, .150 * v, this.dry, this.send(.30, this.echo), this.send(.5, this.wet)), o = this.osc('sine', f, at, end, g), bend = this.strike(at, .22, f * 1.5 * v, o.frequency), bell = this.strike(at, .05, f * 1.1 * v, o.frequency);
      this.osc('sine', f, at, end, bend); this.osc('sine', f * 7, at, at + .5, bell); this.osc('sine', f, at, end, this.send(.5, g), 5);
    } else if (n.voice === 'lead') {
      const end = at + long + 1.2, g = this.shape(at, .06, long * .92, .16, .075 * v, this.dry, this.send(.45, this.echo), this.send(.5, this.wet)), tone = this.filter('lowpass', 1700, .8, g), sway = this.shape(at, long * .6, long, .2, 5); this.osc('sine', 5.1, at, end, sway);
      for (const [type, k, cents] of [['triangle', 1, 0], ['sawtooth', .32, 6], ['sawtooth', .32, -6]] as const) { const o = this.osc(type, f, at, end, this.send(k, tone), cents); sway.connect(o.detune); }
    } else if (n.voice === 'kick') {
      const g = this.strike(at, .10, .40 * v, this.dry), o = this.osc('sine', 46, at, at + .9, g); o.frequency.setValueAtTime(135, at); o.frequency.setTargetAtTime(46, at, .028);
      // the pad steps back for a moment
      const d = this.duck.gain; d.setTargetAtTime(1 - .38 * v, at, .012); d.setTargetAtTime(1, at + .09, .13);
    } else if (n.voice === 'snare') { this.brush(at, .055, 'bandpass', 1750, .34 * v, .55); this.osc('triangle', 185, at, at + .3, this.strike(at, .035, .10 * v, this.dry)); }
    else this.brush(at, .018, 'highpass', 7200, .10 * v, .12);
  }
}
