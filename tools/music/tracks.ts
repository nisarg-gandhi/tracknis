// The music, written down as notes. Three quiet instrumentals made for this site, so there is nothing to license or download.
import { seeded } from '../../src/dots/random';

export type Voice = 'pad' | 'bass' | 'arp' | 'keys' | 'lead' | 'kick' | 'snare' | 'hat';
/** `t` and `long` in beats from the start of the piece, `pitch` as a piano key number (69 is the A of a tuning fork), `v` 0 to 1. */
export interface Note { t: number; long: number; pitch: number; v: number; voice: Voice }
export interface Track {
  id: string; bpm: number;
  /** Bass note, then the chord above it. Two bars each; four of them make one round. */
  chords: [number, number[]][];
  /** The tune over one round: beat, length, pitch. */
  tune: [number, number, number][]; sung: 'keys' | 'lead';
  /** Order in which the chord is picked, over and over; 4 and up are the same notes an octave higher. `each`: beats between notes. */
  pick: number[]; each: number;
  /** Beats of the bar on which the bass plays, how long, and how many keys higher. */
  bass: [number, number, number][];
  /** How loud each part is in each round, 0 to 9. */
  parts: Partial<Record<Exclude<Voice, 'keys' | 'lead'> | 'tune' | 'comp', string>>;
}

export const TRACKS: Track[] = [
  { id: 'out-lap', bpm: 88, sung: 'keys',
    chords: [[45, [55, 59, 60, 64]], [41, [57, 60, 64, 67]], [48, [55, 59, 62, 64]], [43, [57, 59, 62, 64]]],
    tune: [[0, 1.5, 76], [1.5, .5, 74], [2, 1.5, 72], [3.5, .5, 71], [4, 3, 67], [8, 1.5, 69], [9.5, .5, 72], [10, 1.5, 76], [11.5, .5, 79], [12, 3, 76], [16, 1, 74], [17, 1, 76], [18, 2, 79], [20, 1.5, 76], [21.5, .5, 74], [22, 2, 71], [24, 1.5, 74], [25.5, .5, 71], [26, 2, 69], [28, 3, 71]],
    pick: [0, 2, 4, 3, 5, 3, 4, 2], each: .5, bass: [[0, 1.4, 0], [1.5, .5, 0], [2.5, 1.2, 0]],
    parts: { pad: '67777776', arp: '35445553', bass: '07770770', kick: '00770770', snare: '00050660', hat: '00450550', tune: '00670770' } },
  { id: 'night-stint', bpm: 112, sung: 'lead',
    chords: [[38, [53, 57, 60, 64]], [34, [53, 57, 60, 62]], [31, [53, 57, 58, 62]], [33, [52, 55, 60, 64]]],
    tune: [[0, 3, 69], [3, 1, 72], [4, 3, 74], [7, 1, 76], [8, 3, 77], [11, 1, 76], [12, 4, 74], [16, 3, 74], [19, 1, 72], [20, 3, 70], [23, 1, 69], [24, 3, 67], [27, 1, 69], [28, 4, 76]],
    pick: [0, 4, 2, 5, 1, 4, 3, 6], each: .25, bass: [[0, .4, 0], [.5, .4, 0], [1, .4, 0], [1.5, .4, 12], [2, .4, 0], [2.5, .4, 0], [3, .4, 0], [3.5, .4, 12]],
    parts: { pad: '6666676666', arp: '2344524452', bass: '0777707770', kick: '0077707770', snare: '0005500660', hat: '0045505560', tune: '0000660760' } },
  { id: 'cool-down', bpm: 70, sung: 'keys',
    chords: [[40, [56, 59, 63, 66]], [37, [56, 59, 63, 64]], [33, [56, 59, 61, 64]], [35, [54, 59, 61, 64]]],
    tune: [[0, 2, 71], [2, 1, 75], [3, 1, 78], [4, 3.5, 76], [8, 2, 75], [10, 2, 71], [12, 3, 68], [16, 1.5, 73], [17.5, .5, 76], [18, 2, 80], [20, 3, 76], [24, 2, 78], [26, 1, 76], [27, 1, 73], [28, 3.5, 71]],
    pick: [0, 1, 2, 3, 4, 3, 2, 1], each: .5, bass: [[0, 3.5, 0]],
    parts: { pad: '566666', bass: '045650', comp: '344443', tune: '066076' } },
];
export const ROUND = 32;
export const rounds = (t: Track) => t.parts.pad!.length;
/** Length in seconds, without the last echo. */
export const lengthOf = (t: Track) => rounds(t) * ROUND * 60 / t.bpm;

/** Every note of one round, in order. The same round always sounds the same. */
export function notesIn(track: Track, round: number): Note[] {
  const out: Note[] = [], r = seeded(round * 31 + track.bpm), from = round * ROUND, loud = (p: keyof Track['parts']) => Number(track.parts[p]?.[round] ?? 0) / 9;
  // nobody plays exactly on the beat, or twice equally loud
  const put = (voice: Voice, t: number, long: number, pitch: number, v: number, loose = .012) => { if (v > 0) out.push({ voice, t: from + Math.max(0, t + (r() - .4) * loose), long, pitch, v: v * (.88 + .24 * r()) }); };
  track.chords.forEach(([low, chord], c) => {
    const at = c * 8, high = (k: number) => chord[k % 4]! + (k > 3 ? 12 : 0);
    for (const p of chord) put('pad', at, 7.6, p, loud('pad'), 0);
    for (let i = 0; i < 8 / track.each; i++) {
      const p = track.pick[i % track.pick.length]!, first = i % track.pick.length === 0 ? 1 : .72;
      put('arp', at + i * track.each, track.each, high(p) + 12, loud('arp') * first); if (i % 16 < 12) put('keys', at + i * track.each, track.each * 2.5, high(p), loud('comp') * first * .8, .03);
    }
    for (let bar = 0; bar < 2; bar++) for (const [b, long, up] of track.bass) put('bass', at + bar * 4 + b, long, low + up, loud('bass'));
  });
  for (const [t, long, p] of track.tune) put(track.sung, t, long, p, loud('tune'), .03);
  for (let b = 0; b < ROUND; b++) {
    if (track.bpm > 100 || b % 2 === 0) put('kick', b, .3, 36, loud('kick'), 0); else if (b % 8 === 7) put('kick', b + .5, .3, 36, loud('kick') * .7, 0);
    if (b % 2 === 1) put('snare', b, .2, 50, loud('snare'), .008);
    put('hat', b + .5, .1, 80, loud('hat')); if (b % 4 === 3) put('hat', b + .75, .1, 80, loud('hat') * .6);
  }
  return out.sort((a, b) => a.t - b.t);
}
