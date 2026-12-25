import { all, root } from './dom';
import { drivenAt } from './progress';

/** Draws progress on the small and the large lap outline: the driven part, and red for where you are. */
export function outline() {
  const maps = all<SVGSVGElement>('[data-track]').map((svg) => {
    const path = svg.querySelector<SVGPathElement>('.driven')!;
    return { path, here: svg.querySelector('.here')!, long: path.getTotalLength() };
  });
  const shares = document.querySelector<SVGElement>('[data-track]')!.dataset.shares!.split(' ').map(Number);
  let shown = -1;
  return (p: number) => {
    const d = drivenAt(p, shares);
    if (d === shown) return;
    shown = d;
    root.style.setProperty('--driven', d.toFixed(4));
    for (const m of maps) {
      const q = m.path.getPointAtLength(d * m.long);
      m.here.setAttribute('transform', `translate(${q.x.toFixed(1)} ${q.y.toFixed(1)})`);
    }
  };
}
