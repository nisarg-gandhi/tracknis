import type { High } from '../lap/index';
import { one, root } from './dom';

/** The mark on the landing page's lap, and its card. The 3D says where on the page the mark stands. */
export function createLanding() {
  const box = one('#landing'), mark = one('.mark', box);
  return {
    /** Every picture while the landing page can be seen, and null when it no longer can. */
    show(v: High | null) {
      box.style.setProperty('--clear', (v?.clear ?? 0).toFixed(3));
      root.toggleAttribute('data-below', !v || v.clear < .02); root.toggleAttribute('data-taking', !!v?.taking);
      if (v) { mark.style.left = mark.style.top = '0'; mark.style.translate = `${v.at[0].toFixed(1)}px ${v.at[1].toFixed(1)}px`; }
    },
    /** The 3D has gone: back to the mark on the still picture. */
    rest() { box.style.removeProperty('--clear'); root.removeAttribute('data-below'); root.removeAttribute('data-taking'); for (const k of ['left', 'top', 'translate']) mark.style.removeProperty(k); },
  };
}
