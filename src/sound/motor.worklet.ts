// Runs the engine in the browser's sound thread, so a slow picture never makes it stutter.
import { Motor, tell, type Word } from './motor';

declare const sampleRate: number;
declare class AudioWorkletProcessor { readonly port: MessagePort; }
declare function registerProcessor(name: string, processor: unknown): void;

registerProcessor('motor', class extends AudioWorkletProcessor {
  private motor = new Motor(sampleRate);
  constructor() { super(); this.port.onmessage = (e: MessageEvent<Word>) => { tell(this.motor, e.data); }; }
  process(_: unknown, [out]: Float32Array[][]) { if (out?.[1]) this.motor.run(out[0]!, out[1]); return true; }
});
