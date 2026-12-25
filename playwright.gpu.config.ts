/// <reference types="node" />
// The real 3D on the real graphics chip, against the built site: `npm run test:lap`.
import { homedir } from 'node:os';
import { defineConfig } from '@playwright/test';
const out = 'node_modules/.site-lap', port = 4334;
export default defineConfig({
  testDir: 'tests/lap', testMatch: '*.spec.ts', fullyParallel: true, workers: 3, reporter: 'list', timeout: 45_000,
  use: { baseURL: `http://127.0.0.1:${port}`, viewport: { width: 1280, height: 720 }, launchOptions: { executablePath: process.env.CHROMIUM_PATH ?? `${homedir()}/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome`, args: ['--headless=new', '--use-angle=gl-egl', '--enable-gpu', '--ignore-gpu-blocklist'] } },
  webServer: { command: `PUBLIC_LAB=1 PUBLIC_BOARD=/api/laps/ npx astro build --outDir ${out} && node tests/site/serve.mjs ${out} ${port}`, url: `http://127.0.0.1:${port}/`, timeout: 60_000 },
});
