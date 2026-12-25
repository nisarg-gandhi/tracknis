// Bench for one frozen moment of the lap: used for captures and timing. Never shipped.
import { Stage } from '../../src/stage/stage'; import { start } from '../../src/scenes/start'; import { servingLabs } from '../../src/scenes/serving-labs'; import type { CarDots } from '../../src/dots/sample.worker';
const w = innerWidth, h = innerHeight, layout = h > w ? 'tall' : 'wide', W = window as any;
const s0 = [start(layout), start(layout)]; const st = new Stage(document.querySelector('canvas')!, s0, layout, '/'); st.setStops(sh => [start(layout), servingLabs(layout, sh)]);
const wk = new Worker(new URL('../../src/dots/sample.worker.ts', import.meta.url), { type: 'module' }); const buf = await (await fetch('/lap/car.bin')).arrayBuffer(); const t0 = performance.now();
const d = await new Promise<CarDots>(r => { wk.onmessage = e => r(e.data); wk.postMessage({ buf, count: 190000 }, [buf]); }); console.log('car dots ms', Math.round(performance.now() - t0), 'area', d.area.toFixed(1));
st.setCar(d); st.resize(w, h, devicePixelRatio); st.quality({ dpr: 3, glow: true, dots: 1 }, devicePixelRatio); st.prepare(0); st.prepare(1); st.draw(0, 0); W.st = st; const wait = () => st.ready(0) ? (W.ready = true) : setTimeout(wait, 50); wait();
