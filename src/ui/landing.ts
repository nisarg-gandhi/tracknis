import type { High } from '../lap/index';
import { one, root } from './dom';

/** The words on the landing page, which leave as the camera sets off. */
export function createLanding() {
  const box = one('#landing');
  return {
    /** Every picture while the landing page can be seen, and null when it no longer can. */
    show(v: High | null) { box.style.setProperty('--clear', (v?.clear ?? 0).toFixed(3)); root.toggleAttribute('data-below', !v || v.clear < .02); root.toggleAttribute('data-taking', !!v?.taking); },
    /** The 3D has gone: back to the still picture. */
    rest() { box.style.removeProperty('--clear'); root.removeAttribute('data-below'); root.removeAttribute('data-taking'); },
  };
}
