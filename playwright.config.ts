/// <reference types="node" />
import { homedir } from 'node:os';
import { defineConfig } from '@playwright/test';
// `npm run test:e2e` builds the site into its own folder, so it never touches a build someone else is using.
const out = 'node_modules/.site-test', photos = 'node_modules/.site-photos';
export const PORT = 4333;
export default defineConfig({
  testDir: 'tests/site',
  testMatch: '*.spec.ts',
  fullyParallel: true,
  workers: 4,
  reporter: 'list',
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    launchOptions: {
      executablePath: process.env.CHROMIUM_PATH ?? `${homedir()}/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome`,
      args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
    },
  },
  webServer: {
    command: `node tests/site/photos.mjs ${photos} && PHOTOS_DIR=${photos} PUBLIC_PLAYLIST=https://open.spotify.com/playlist/test123 PUBLIC_LAP=test PUBLIC_BOARD=/api/laps/ npx astro build --outDir ${out} && node tests/site/serve.mjs ${out} ${PORT}`,
    url: `http://127.0.0.1:${PORT}/`,
    timeout: 60_000,
  },
});
