// Engine sound on or off. Off until the visitor asks for it; the choice is kept on their device. Nothing is loaded or worked out before that.
import type { Engine } from '../sound/engine';
import type { Report } from '../race/wheel';

let on = false, ctx: AudioContext | undefined, engine: Engine | undefined, asked = false, rest = 0, voice = 'v10-low';
const kept = (key: string, value?: string) => { try { if (value === undefined) return localStorage.getItem(key); localStorage.setItem(key, value); } catch { /* the choice lasts for this visit only */ } return null; };
on = kept('sound') === 'on'; voice = kept('engine') ?? voice;

async function make() {
  asked = true;
  try { const { Engine } = await import('../sound/engine'); ctx = new AudioContext(); engine = await Engine.start(ctx, ctx.destination, voice); engine.voice(voice); if (!on) void ctx.suspend(); } catch (error) { console.error(error); asked = false; on = false; }
}
// Browsers only allow sound after a key or a tap. A choice kept from last time may have to wait for one.
const wake = () => { if (on && ctx?.state === 'suspended' && rest === 0) ctx.resume().catch(() => {}); };
for (const e of ['pointerdown', 'keydown']) addEventListener(e, wake, true);

export const sound = {
  get on() { return on; },
  get voice() { return voice; },
  toggle() {
    on = !on; kept('sound', on ? 'on' : 'off');
    if (!on) void ctx?.suspend(); else if (ctx) { rest = 0; void ctx.resume(); }
  },
  /** Another engine (see VOICES in sound/motor.ts), and the sound on. */
  pick(id: string) { voice = id; kept('engine', id); engine?.voice(id); if (!on) this.toggle(); },
  /** Every picture while driving, and null when it ends. */
  hear(r: Report | null) {
    if (!on) return;
    if (!r) { if (ctx && !rest) rest = window.setTimeout(() => void ctx?.suspend(), 900); return; }
    if (rest) { clearTimeout(rest); rest = 0; wake(); }
    if (engine) engine.hear(r); else if (!asked) void make();
  },
};
