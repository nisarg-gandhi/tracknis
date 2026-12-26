// What the page and the leaderboard agree on.
/** `country`: where the visitor was, as two letters such as IN. Missing when that is not known. */
export interface Row { code: string; ms: number; country?: string }
export interface Saved { ms: number; best: number; place: number; country: string; laps: Row[] }
export const SHOWN = 10;

/** 62483 -> 1:02.483 */
export const clock = (ms: number, digits = 3) => { const s = Math.floor(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}.${String(Math.floor(ms % 1000)).padStart(3, '0').slice(0, digits)}`; };

/** Three letters, like the codes on the timing screens. A few are turned away. */
const NO = new Set('ASS CUM CUN COC COK DIC DIK FAG FAP FUC FUK FUX FKU GAY GOK HOE JEW JIZ JAP KIK KKK KUM KYS NGR NIG NGA NZI PIS POO PUS RAP SEX SHT SLT SUK TIT TWT VAG WOG WTF XXX'.split(' '));
export const tidyCode = (text: string) => text.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 3);
export const goodCode = (code: unknown): code is string => typeof code === 'string' && /^[A-Z]{3}$/.test(code) && !NO.has(code);
