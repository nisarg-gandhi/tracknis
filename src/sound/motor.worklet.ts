// Runs the engine in the browser's sound thread, so a slow picture never makes it stutter.
import { Motor, VOICES, told, type Word } from './motor';

declare const sampleRate: number;
declare class AudioWorkletProcessor { readonly port: MessagePort; }
declare function registerProcessor(name: string, processor: unknown): void;

registerProcessor('motor', class extends AudioWorkletProcessor {
  private motor = new Motor(sampleRate, VOICES[0]!);
  constructor() { super(); this.port.onmessage = (e: MessageEvent<Word>) => { this.motor = told(this.motor, e.data, sampleRate); }; }
  process(_: unknown, [out]: Float32Array[][]) { if (out?.[1]) this.motor.run(out[0]!, out[1]); return true; }
});
