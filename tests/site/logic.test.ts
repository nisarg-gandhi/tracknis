/// <reference types="node" />
import { readdirSync, readFileSync } from 'node:fs';
import { parse } from 'yaml';
import { describe, expect, it } from 'vitest';
import { bold } from '../../src/data/format';
import { SHARES } from '../../src/data/outline';
import { STOPS, isStop } from '../../src/data/stops';
import { workSchema } from '../../src/data/work-schema';
import { HOLD } from '../../src/world/drive';
import { player } from '../../src/ui/player';
import { drivenAt, progressAt, scrollAt, settle, textOpacity } from '../../src/ui/progress';

const dir = 'src/content/work/';
const files = readdirSync(dir).map((f) => ({ f, data: parse(readFileSync(dir + f, 'utf8').split('---')[1]!) as Record<string, unknown> }));

describe('project text', () => {
  it.each(files)('$f has every field', ({ data }) => { workSchema.parse(data); });
  it('has one stop for each project, in order', () => {
    const names = files.sort((a, b) => Number(a.data.order) - Number(b.data.order)).map((x) => x.f.replace('.md', ''));
    expect(names).toEqual(STOPS.slice(1, 4));
  });
  const good = files[0]!.data;
  it.each([
    ['a missing line', { line: undefined }],
    ['an unknown field', { speed: 'fast' }],
    ['four main numbers', { numbers: Array(4).fill({ value: '1', label: 'x' }) }],
    ['a short table row', { results: { columns: ['a', 'b'], rows: [['1']] } }],
    ['a code link that is not https', { code: 'javascript:alert(1)' }],
  ])('refuses %s', (_, change) => { expect(workSchema.safeParse({ ...good, ...change }).success).toBe(false); });
  it('escapes everything but bold', () => { expect(bold('<i> **9%** & "x"')).toBe('&lt;i&gt; <b>9%</b> &amp; &quot;x&quot;'); });
});

describe('scroll arithmetic', () => {
  const tops = [0, 1600, 3200, 4800, 6400, 8000];
  it('gives 0 to 5 along the stops', () => {
    expect([-20, 0, 800, 1600, 7999.9, 8000, 9000].map((y) => Math.round(progressAt(y, tops) * 100) / 100)).toEqual([0, 0, 0.5, 1, 5, 5, 5]);
  });
  it('turns back into the same scroll position', () => {
    for (const y of [0, 100, 2345, 8000]) expect(scrollAt(progressAt(y, tops), tops)).toBeCloseTo(y);
  });
  it('keeps text clear while the car waits and gone while it drives', () => {
    expect([0, HOLD, 0.7, -0.05, -0.45].map((d) => Math.round(textOpacity(d) * 1000) / 1000)).toEqual([1, 1, 0, 1, 0]);
  });
  it('rests at stops and reaches the next one', () => { expect([2, 2.2, 2.9, 5].map(settle)).toEqual([2, 2, 3, 5]); });
  it('has none of the lap driven at the start and all of it at the finish', () => {
    expect(SHARES[0]).toBe(0);
    expect(SHARES.at(-1)).toBe(1);
    expect([...SHARES].sort((a, b) => a - b)).toEqual(SHARES);
    expect(drivenAt(0, SHARES)).toBe(0);
    expect(drivenAt(5, SHARES)).toBe(1);
    expect(drivenAt(1.5, SHARES)).toBeCloseTo((SHARES[1]! + SHARES[2]!) / 2);
  });
  it('turns Spotify addresses into the official player', () => {
    expect(player('https://open.spotify.com/playlist/37i9dQ?si=abc')).toBe('https://open.spotify.com/embed/playlist/37i9dQ?theme=0');
    expect(player('https://open.spotify.com/intl-de/track/1x')).toBe('https://open.spotify.com/embed/track/1x?theme=0');
    expect(player('https://example.com/playlist/1')).toBe('');
  });
  it('knows its stops', () => { expect(isStop('finish')).toBe(true); expect(isStop('toString')).toBe(false); });
});
