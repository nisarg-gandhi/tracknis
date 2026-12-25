import { clothes } from './clothes';
onmessage = (e: MessageEvent<boolean>) => { const c = clothes(e.data); (postMessage as (m: unknown, t: Transferable[]) => void)(c, [c.P.buffer, c.C.buffer, c.M.buffer]); };
