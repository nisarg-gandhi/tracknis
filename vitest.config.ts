import { getViteConfig } from 'astro/config';
// Some tests drive whole laps, which takes a few seconds on a busy computer.
export default getViteConfig({ test: { testTimeout: 30_000, include: ['tests/**/*.test.ts', 'src/**/*.test.ts'] } } as never);
