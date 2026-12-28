import { lean, tilted } from '../race/tilt';
import { root } from './dom';

/** An iPhone says nothing until the visitor has allowed it, and may only be asked while a button is being pressed. Other browsers have this too, but talk without it. */
const ask = (window as { DeviceOrientationEvent?: { requestPermission?(): Promise<string> } }).DeviceOrientationEvent?.requestPermission?.bind(DeviceOrientationEvent);
const KEEP = 'steer';

/** Steering by tilting the phone, wherever a phone can tell how it is held. The arrows are for everybody else, and for whoever likes them better. */
export function createTilt(button: HTMLElement, moved: () => void) {
  let wanted = true, steer = 0, live = false, hears = false, asked: '' | 'yes' | 'no' = '';
  try { wanted = localStorage.getItem(KEEP) !== 'arrows'; } catch { /* then the choice is not remembered */ }
  const phone = matchMedia('(pointer: coarse)');
  function label() { root.toggleAttribute('data-tilt', wanted && live); button.hidden = !phone.matches || !live && (!ask || !!asked); button.textContent = wanted && live ? 'Use arrows' : 'Tilt to steer'; }
  function hear(e: DeviceOrientationEvent) {
    if (e.beta === null || e.gamma === null) return; if (!live) { live = true; label(); }
    const now = tilted(lean(e.beta, e.gamma, screen.orientation?.angle ?? (window as { orientation?: number }).orientation ?? 0), steer); if (now !== steer) { steer = now; if (wanted) moved(); }
  }
  function listen() { if (!hears) { hears = true; addEventListener('deviceorientation', hear); } }
  label();
  const tilt = {
    /** -8 to 8, and 0 while the arrows steer. */
    get steer() { return wanted && live ? steer : 0; },
    /** The visitor takes the wheel. Called while they press the button for it. */
    start() {
      if (!phone.matches) return; listen(); if (!ask || asked || !wanted) return;
      ask().then((said) => { asked = said === 'granted' ? 'yes' : 'no'; label(); }, () => { /* no button was being pressed: the next one asks again */ });
    },
    stop() { removeEventListener('deviceorientation', hear); hears = live = false; steer = 0; label(); },
    toggle() { wanted = !(wanted && live); try { localStorage.setItem(KEEP, wanted ? 'tilt' : 'arrows'); } catch { /* for this visit only */ } if (wanted) tilt.start(); label(); moved(); },
  };
  return tilt;
}
