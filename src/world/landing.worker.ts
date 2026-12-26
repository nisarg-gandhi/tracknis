import { dust } from './landing';
self.onmessage = (e: MessageEvent<number>) => { const d = dust(e.data); (self as unknown as Worker).postMessage(d, [d.buffer]); };
