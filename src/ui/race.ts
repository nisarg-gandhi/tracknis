import type { Pedals } from '../race/car';
import { clock, goodCode, tidyCode, type Row } from '../race/board';
import { times, type Split } from '../race/times';
import type { Report } from '../race/wheel';
import { all, isOpen, keepInside, moving, one, overlay, root } from './dom';
import { isGarage } from '../world/garages';
import type { Garages } from './garage';
import type { Lap } from './lap';
import { sound } from './sound';
import { createTilt } from './tilt';

const KEYS: Record<string, 'gas' | 'brake' | 'left' | 'right'> = { KeyW: 'gas', KeyS: 'brake', KeyA: 'left', KeyD: 'right', ArrowUp: 'gas', ArrowDown: 'brake', ArrowLeft: 'left', ArrowRight: 'right', Space: 'brake' };
const nth = (n: number) => `${n}${n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`;
const WHY: Record<string, string> = { code: 'Please pick three other letters.', busy: 'That was a lot of laps in a minute. Please try again shortly.', rules: 'The track has changed since you opened the page. Reload it to save new times.', lap: 'The board could not check this lap, so it was not saved.' };

/** The visitor at the wheel: keys and touch, what is on screen, the timed lap and the board. */
export function createRace(lap: Lap, garages: Garages) {
  const hud = one('.hud'), board = one('.board'), today = one('#board-today', board), tops = one('.tops', board), lists = { today: one('.today', board), result: one('.result .rows', hud) }, result = one('.result', hud), form = one<HTMLFormElement>('.sign', hud), field = one<HTMLInputElement>('#code', hud), swap = one('.swap', hud), store = times(hud.dataset.boardAt!);
  const speed = one('.speed b', hud), limiter = one('.speed em', hud), gear = one('.gear', hud), park = one('.park', hud), time = one('.clock', hud), lamps = all('.lamps i', hud), wait = one('.wait', hud), start = wait.textContent!, react = one('.react', hud), took = one('.took', hud), thirds = all('.thirds i', hud), parts = one('.sectors', hud), near = all<HTMLAnchorElement>('[data-near]', hud);
  const down = new Set<string>(), ear = one('[data-race="sound"]', hud), heard = () => ear.setAttribute('aria-pressed', String(sound.on)); heard();
  let shown: Report | null = null, waiting: 'take' | 'timed' | null = null, opener: HTMLElement | null = null, tape: number[] | null = null, driven: { sectors: number[]; than: Split | null } | null = null;

  function press() {
    const on = (k: string) => [...down].some((d) => d === k || KEYS[d] === k), p: Pedals = { steer: 8 * (Number(on('right')) - Number(on('left'))) || tilt.steer, gas: on('gas'), brake: on('brake') };
    lap.wheel?.press(p);
  }
  const tilt = createTilt(one('[data-race="tilt"]', hud), press);
  /** Which button each thumb is on. */
  const thumbs = new Map<number, HTMLElement>();
  const let_go = () => { down.clear(); thumbs.clear(); all('[data-pad]', hud).forEach((b) => b.classList.remove('on')); press(); };

  /** Takes the wheel, or remembers to as soon as the 3D is there. */
  function take(timed = false) {
    shut(false); tilt.start();
    if (lap.wheel) { waiting = null; lap.wheel.take(timed); press(); } else if (moving()) waiting = timed ? 'timed' : 'take';
  }
  function timed() { shut(false); let_go(); result.hidden = true; shown ? lap.wheel?.timed() : take(true); }
  function leave() { lap.wheel?.leave(); }

  /** How to drive is on screen for a moment, and then leaves the road alone. */
  let how = 0; function tell_how() { clearTimeout(how); hud.classList.remove('settled'); how = window.setTimeout(() => hud.classList.add('settled'), 9000); }

  /** Called for every picture while driving, and with null when it ends. */
  function show(r: Report | null) {
    const before = shown; shown = r; sound.hear(r); if (r && !before) (document.activeElement as HTMLElement | null)?.blur(); garages.show(r);
    if (!r) { hud.hidden = true; result.hidden = true; delete root.dataset.drive; one('main').inert = isOpen(); down.clear(); tilt.stop(); return; }
    if (!before) { hud.hidden = false; one('main').inert = true; tell_how(); press(); }
    if (r.phase !== before?.phase) { root.dataset.drive = r.phase; if (r.phase === 'done') finished(r); else result.hidden = true; if (r.phase === 'lights') void store.listen(); }
    const set = (el: HTMLElement, text: string) => { if (el.textContent !== text) el.textContent = text; };
    set(speed, String(r.kmh)); set(time, clock(r.ms, r.phase === 'done' ? 3 : 1)); set(gear, r.gear ? `Gear ${r.gear}` : 'Reverse'); limiter.hidden = !r.limiter; const project = !!r.near && !isGarage(r.near), hint = project ? r.kmh >= 9 : r.ahead && !r.near; park.hidden = !hint; if (hint) set(park, park.dataset[project ? 'project' : 'pits']!); lamps.forEach((l, i) => l.classList.toggle('on', i < r.lights));
    set(wait, r.early ? wait.dataset.early! : start);
    // how quick the start was, for the first straight
    if (r.reaction !== null) set(react, `Reaction ${secs(r.reaction)}`); react.classList.toggle('on', r.phase === 'timed' && r.reaction !== null && r.ms < r.reaction + 5000);
    if (r.phase === 'timed' && r.sectors.length !== before?.sectors.length || r.phase !== before?.phase) thirds.forEach((e, i) => judge(e, r.sectors[i]!, i));
    for (const a of near) a.hidden = a.dataset.near !== r.near;
  }

  /** Colours a sector: the fastest of everyone today, or else quicker or slower than in the lap it is compared with. Gives the difference to that lap, if there is one to give. */
  function judge(e: HTMLElement, ms: number | undefined, i: number, lap = store.split): number | null {
    const than = lap?.sectors[i]; if (ms === undefined) { delete e.dataset.is; return null; }
    e.dataset.is = store.purple(i, ms) ? 'best' : than === undefined ? 'set' : ms < than ? 'quick' : 'slow'; return than === undefined ? null : ms - than;
  }
  /** As exact as a picture sixty times a second can be. */
  const secs = (ms: number) => `${(ms / 1000).toFixed(2)} s`;
  const short = (ms: number) => (ms < 60_000 ? (ms / 1000).toFixed(3) : clock(ms));
  /** The three sectors of the lap that has just been driven. */
  function tell() {
    if (!driven) return; const { sectors, than } = driven;
    parts.replaceChildren(...sectors.map((t, i) => { const li = document.createElement('li'), gap = judge(li, t, i, than); li.innerHTML = `<span>Sector ${i + 1}</span> <b>${short(t)}</b>${gap === null ? '' : ` <i>${gap < 0 ? '−' : '+'}${(Math.abs(gap) / 1000).toFixed(3)}</i>`}${li.dataset.is === 'best' ? ' <span class="sr">fastest today</span>' : ''}`; return li; }));
  }
  /** The sectors in which nobody was quicker today, in words. */
  function purples() { const n = (driven?.sectors ?? []).flatMap((t, i) => (store.purple(i, t) ? [i + 1] : [])); return n.length ? `Fastest today in ${n.length === 3 ? 'all three sectors' : n.length === 2 ? `sectors ${n[0]} and ${n[1]}` : `sector ${n[0]}`}.` : ''; }

  function finished({ ms, sectors, reaction }: Report) {
    const than = store.split; driven = { sectors, than }; tell();
    const best = store.add(ms, sectors), gap = best === null ? 0 : Math.abs(ms - best); tape = lap.wheel?.tape() ?? null; let_go();
    one('#result-time').textContent = clock(ms); took.hidden = reaction === null; if (reaction !== null) one('b', took).textContent = secs(reaction);
    one('.versus', result).textContent = best === null ? 'Your first timed lap today.' : ms < best ? `Your best today, by ${(gap / 1000).toFixed(3)} seconds.` : gap ? `${(gap / 1000).toFixed(3)} seconds off your best today.` : 'Exactly your best time again.';
    // the letters are asked for once. From then on a better time goes to the board by itself
    const signed = store.signed, goes = store.shared && !!tape && (store.news(ms) || !!purples());
    form.hidden = !goes || signed; swap.hidden = goes || !store.shared || !tape || !signed; field.value = store.code; say(result, store.shared ? '' : 'Your time is kept on this device.'); rows(lists.result, []);
    result.hidden = false; if (goes && signed) void post(store.code);
    // wait until the driving keys are up before typing can go into the box
    setTimeout(() => { if (!result.hidden && !isOpen()) (form.hidden || matchMedia('(pointer: coarse)').matches ? one('#result-time') : field).focus({ preventScroll: true }); }, 700);
    if (store.shared && !goes) store.top().then((t) => rows(lists.result, t.laps.slice(0, 5)), () => {});
  }
  const say = (box: Element, text: string) => { one('.said', box).textContent = text; };
  function flag(country: string) {
    const i = new Image(24, 16); i.src = `${hud.dataset.flagsAt}${country}.svg`; i.alt = i.title = new Intl.DisplayNames(['en'], { type: 'region' }).of(country) ?? country; i.onerror = () => i.remove(); return i;
  }
  function rows(list: Element, laps: Row[]) {
    let mine = false;
    list.replaceChildren(...laps.map((l, i) => {
      const li = document.createElement('li'), cell = (tag: string, text: string) => { const e = document.createElement(tag); e.textContent = text; li.append(e); };
      cell('span', String(i + 1)); cell('b', l.code); if (l.country) li.lastElementChild!.append(flag(l.country)); cell('span', i ? `+${((l.ms - laps[0]!.ms) / 1000).toFixed(3)}` : ''); cell('span', clock(l.ms));
      if (!mine && l.code === store.code && l.ms === store.sent) { mine = true; li.className = 'you'; const s = document.createElement('span'); s.className = 'sr'; s.textContent = ' (you)'; li.children[1]!.append(s); }
      return li;
    }));
  }
  /** Sends the lap that has just been driven. If that fails, the letters and the button are there for another try. */
  async function post(code: string) {
    const mine = tape, button = one<HTMLButtonElement>('button', form); if (!mine) return;
    button.disabled = true; say(result, 'Saving…');
    try { const saved = await store.send(code, mine); if (tape !== mine) return; const typed = !form.hidden; form.hidden = true; swap.hidden = false; tell(); say(result, saved.ms > saved.best ? purples() : `You are ${nth(saved.place)} today.`); rows(lists.result, saved.laps.slice(0, 5)); if (typed) one('#result-time').focus({ preventScroll: true }); }
    catch (error) { if (tape === mine) { form.hidden = false; swap.hidden = true; say(result, WHY[(error as Error).message] ?? 'The board can’t be reached right now. Your time is kept on this device.'); } }
    finally { button.disabled = false; }
  }
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const code = tidyCode(field.value); field.value = code;
    const short = code.length < 3; if (!goodCode(code)) { say(result, short ? 'Please type three letters.' : WHY.code!); field.focus(); return; }
    void post(code);
  });
  swap.addEventListener('click', () => { swap.hidden = true; form.hidden = false; say(result, ''); field.focus({ preventScroll: true }); field.select(); });
  field.addEventListener('input', () => { const t = tidyCode(field.value); if (t !== field.value) field.value = t; });

  /** The fastest sectors and the laps of today. */
  function fill(laps: Row[], sectors: (Row | null)[] = []) {
    tops.hidden = !sectors.some(Boolean); one('ol', tops).replaceChildren(...sectors.map((r, i) => { const li = document.createElement('li'); li.innerHTML = `<span>Sector ${i + 1}</span> <b></b> <i></i>`; if (r) { li.dataset.is = 'best'; one('b', li).textContent = r.code; if (r.country) one('b', li).append(flag(r.country)); one('i', li).textContent = short(r.ms); } return li; }));
    today.hidden = !laps.length; rows(lists.today, laps);
  }
  function openBoard(from: HTMLElement | null) {
    if (isOpen()) return;
    opener = from; let_go(); board.hidden = false; overlay('board', true); one('#board-title').focus({ preventScroll: true });
    const own = store.best === null ? 'You haven’t set a time today.' : `Your best today is ${clock(store.best)}.`; one('.own', board).textContent = own; fill([]);
    if (!store.shared) { say(board, 'Times are kept on this device for now.'); rows(lists.today, store.laps.map((ms) => ({ code: store.code || 'YOU', ms }))); return; }
    say(board, 'Loading…');
    store.top().then(({ laps, sectors }) => { say(board, laps.length ? '' : 'No laps yet today. Yours could be the first.'); fill(laps, sectors); }, () => { say(board, 'The board can’t be reached right now.'); });
  }
  function shut(giveBack = true) { if (board.hidden) return; board.hidden = true; overlay('board', false); if (shown) one('main').inert = true; if (giveBack) opener?.focus({ preventScroll: true }); }

  document.addEventListener('click', (e) => {
    const b = (e.target as Element).closest<HTMLElement>('[data-race]'); if (!b) return;
    ({ take: () => take(), timed, sound: () => { sound.toggle(); heard(); }, tilt: () => { let_go(); tilt.toggle(); tell_how(); }, board: () => openBoard(b), leave, free: () => { result.hidden = true; lap.wheel?.free(); b.blur(); }, shut: () => shut() } as Record<string, () => void>)[b.dataset.race!]?.();
    if (b.dataset.race !== 'board' && b.dataset.race !== 'shut') b.blur();
  });
  // A thumb presses the nearest button of its side: it may land beside one, slide to the other and wander off, and the car still does as it is told
  const pads = one('.pads', hud), sides = [['left', 'right'], ['brake', 'gas']].map((side) => side.map((k) => one(`[data-pad="${k}"]`, pads)));
  const far = (b: HTMLElement, x: number) => { const r = b.getBoundingClientRect(); return Math.abs(x - r.x - r.width / 2) / r.width; }, nearest = (some: HTMLElement[], x: number) => some.reduce((p, q) => (far(q, x) < far(p, x) ? q : p));
  const put = (id: number, b: HTMLElement | null) => { if (thumbs.get(id) === b) return; b ? thumbs.set(id, b) : thumbs.delete(id); for (const pad of sides.flat()) { const on = [...thumbs.values()].includes(pad); pad.classList.toggle('on', on); on ? down.add(pad.dataset.pad!) : down.delete(pad.dataset.pad!); } press(); };
  pads.addEventListener('pointerdown', (e) => {
    const b = nearest(sides.flat(), e.clientX); if (far(b, e.clientX) > 1.15) return;
    e.preventDefault(); try { pads.setPointerCapture(e.pointerId); } catch { /* the finger is already up */ } put(e.pointerId, b);
  });
  pads.addEventListener('pointermove', (e) => { const b = thumbs.get(e.pointerId); if (b) put(e.pointerId, nearest(sides.find((side) => side.includes(b))!, e.clientX)); });
  for (const t of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) pads.addEventListener(t, (e) => { if (thumbs.has(e.pointerId)) put(e.pointerId, null); });
  pads.addEventListener('contextmenu', (e) => e.preventDefault());
  document.addEventListener('keyup', (e) => { if (down.delete(e.code)) press(); });
  addEventListener('blur', let_go);
  /** The visitor is going through the buttons with Tab, and not driving or using the mouse. */
  let tabbing = false; document.addEventListener('pointerdown', () => { tabbing = false; }, true);
  addEventListener('ui:overlay', () => let_go());

  return {
    show,
    get driving() { return !!shown; },
    /** The 3D has just appeared. */
    ready() { if (waiting && !isOpen()) take(waiting === 'timed'); waiting = null; },
    get boardOpen() { return !board.hidden; },
    boardKey(e: KeyboardEvent) { keepInside(e, board); if (e.key === 'Escape' || e.code === 'KeyL') { e.preventDefault(); shut(); } },
    /** A key pressed while nothing lies over the lap. True when it was for the car. */
    key(e: KeyboardEvent): boolean {
      const typing = (e.target as Element).closest?.('input'), k = KEYS[e.code], button = (e.target as Element).closest?.<HTMLElement>('button, a');
      if (e.key === 'Tab') tabbing = true; else if (k && e.code !== 'Space') tabbing = false;
      if (typing) { if (e.key === 'Escape') { e.preventDefault(); field.blur(); return true; } return !!shown; }
      if (!shown) {
        if (!k || !e.code.startsWith('Key') || !moving()) return false;
        e.preventDefault(); if (!e.repeat) { down.add(e.code); take(); } return true;
      }
      // Enter and Space still press a button that has been reached with Tab. One that was only clicked lets go of Space: that is the brake
      if (button && (e.key === 'Enter' || e.code === 'Space' && (tabbing || shown.phase === 'done' || shown.garage?.inside))) return true;
      if (button && e.code === 'Space') button.blur();
      if (shown.phase === 'pit') {
        // whoever still holds W when the car is theirs again has the throttle open. The arrows and Space move the text on the screen
        if (k && !e.repeat && (e.code.startsWith('Key') || !shown.garage?.inside)) { down.add(e.code); press(); }
        if (e.code === 'KeyM' && !e.repeat) { sound.toggle(); heard(); return true; }
        return garages.key(e);
      }
      if (k) { e.preventDefault(); if (shown.phase === 'done') return true; if (!e.repeat) { down.add(e.code); press(); } return true; }
      if (e.repeat) return true;
      if (e.key === 'Escape') { e.preventDefault(); leave(); }
      else if (e.code === 'KeyM') { sound.toggle(); heard(); }
      else if (e.code === 'KeyT') timed();
      else if (e.code === 'KeyR') shown.phase === 'free' ? lap.wheel?.reset() : timed();
      else if (e.code === 'KeyL') openBoard(null);
      else if (e.code === 'KeyE') near.find((a) => !a.hidden)?.click();
      else return e.key !== 'Tab';
      return true;
    },
  };
}
