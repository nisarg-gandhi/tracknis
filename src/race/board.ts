// What the page and the leaderboard agree on.
/** `country`: where the visitor was, as two letters such as IN. Missing when that is not known. */
export interface Row { code: string; ms: number; country?: string }
/** `laps`: the fastest of today. `record`: the fastest there ever was. `sectors`: the fastest of everyone today in each sector, whatever the rest of that lap was like. */
export interface Times { laps: Row[]; record: Row | null; sectors: (Row | null)[] }
/** `best` is this driver's best of today and `ever` their best of all. `day`: the day it was counted for. `place` is among today's. */
export interface Saved extends Times { ms: number; best: number; ever: number; day: number; place: number; country: string }
export const SHOWN = 10;
/** The board is empty again every day at midnight in India, 5:30 ahead of the world clock. A day is a number that goes up by one. */
export const dayOf = (now: number) => Math.floor((now + 19_800_000) / 86_400_000);

/** 62483 -> 1:02.483 */
export const clock = (ms: number, digits = 3) => { const s = Math.floor(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}.${String(Math.floor(ms % 1000)).padStart(3, '0').slice(0, digits)}`; };

/** Three letters, like the codes on the timing screens. A few are turned away. */
const NO = new Set('ASS CUM CUN COC COK DIC DIK FAG FAP FUC FUK FUX FKU GAY GOK HOE JEW JIZ JAP KIK KKK KUM KYS NGR NIG NGA NZI PIS POO PUS RAP SEX SHT SLT SUK TIT TWT VAG WOG WTF XXX'.split(' '));
export const tidyCode = (text: string) => text.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 3);
export const goodCode = (code: unknown): code is string => typeof code === 'string' && /^[A-Z]{3}$/.test(code) && !NO.has(code);
