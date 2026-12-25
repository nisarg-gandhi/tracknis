import { trackside, type Plan } from './trackside';
self.onmessage = (e: MessageEvent<Plan>) => { const b = trackside(e.data); (self as unknown as Worker).postMessage(b, [b.pos.buffer, b.nor.buffer, b.own.buffer, b.tri.buffer]); };
