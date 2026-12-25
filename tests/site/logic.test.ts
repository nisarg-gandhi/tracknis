/// <reference types="node" />
import { readdirSync, readFileSync } from 'node:fs';
import { parse } from 'yaml';
import { describe, expect, it } from 'vitest';
import { bold } from '../../src/data/format';
import { SHARES } from '../../src/data/outline';
import { STOPS, isStop } from '../../src/data/stops';
import { workSchema } from '../../src/data/work-schema';
import { HOLD } from '../../src/world/drive';
import { SONGS } from '../../src/data/songs';
import { spots, PLACES, dust, EACH } from '../../src/world/landing';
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
  it('has the landing page from -1 to 0, and the outline waits there', () => {
    const low = tops.map((t) => t + 900);
    expect([-20, 0, 450, 900, 1700].map((y) => progressAt(y, low))).toEqual([-1, -1, -0.5, 0, 0.5]);
    for (const y of [0, 100, 450, 900, 3000]) expect(scrollAt(progressAt(y, low), low)).toBeCloseTo(y);
    expect(settle(-0.4)).toBe(0);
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
  it('names each song once, with a YouTube id and a length', () => {
    expect(new Set(SONGS.map((s) => s.id)).size).toBe(SONGS.length); expect(new Set(SONGS.map((s) => s.name)).size).toBe(SONGS.length); for (const s of SONGS) { expect(s.id).toMatch(/^[\w-]{11}$/); expect(s.time).toMatch(/^\d+:[0-5]\d$/); expect(s.by).not.toBe(''); }
  });
  it('puts every place inside the landing picture, apart from the others', () => {
    expect(PLACES.map((p) => p.id)).toEqual(STOPS.slice(0, 5));
    for (const tall of [false, true]) { const at = spots(tall); for (const [i, [x, y]] of at.entries()) { expect(x).toBeGreaterThan(0.08); expect(x).toBeLessThan(0.92); expect(y).toBeGreaterThan(0.15); expect(y).toBeLessThan(0.6); for (const [u, v] of at.slice(i + 1)) expect(Math.hypot((x - u) * (tall ? 390 : 1440), (y - v) * (tall ? 844 : 810))).toBeGreaterThan(44); } }
  });
  it('draws the same lap at every visit, and a thinner one for phones', () => {
    const a = dust(), b = dust(0.6); expect(a.length % EACH).toBe(0); expect(a.length / EACH).toBeGreaterThan(150000); expect(a.length / EACH).toBeLessThan(210000); expect(b.length / a.length).toBeCloseTo(0.6, 1); expect(a.every(Number.isFinite)).toBe(true); expect(dust().slice(0, 600)).toEqual(a.slice(0, 600));
  });
  it('knows its stops', () => { expect(isStop('finish')).toBe(true); expect(isStop('toString')).toBe(false); });
});
