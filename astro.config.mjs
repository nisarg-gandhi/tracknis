import { defineConfig } from 'astro/config';
import { board } from './tools/board.mjs';
// The site can move between hosts by changing these two values (or the environment variables).
export default defineConfig({
  site: process.env.SITE_URL ?? 'http://localhost:4321',
  base: process.env.BASE_PATH ?? '/',
  trailingSlash: 'always',
  devToolbar: { enabled: false },
  vite: { plugins: [board()] },
});
