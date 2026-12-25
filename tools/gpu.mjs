// Opens a page that really uses the graphics chip, and says which one it got.
import { chromium } from '@playwright/test';
import { homedir } from 'node:os';
export async function gpuPage(opts = {}) {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH ?? homedir() + '/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome', headless: opts.headless ?? true, args: [...(opts.headless === false ? [] : ['--headless=new']), '--use-angle=gl-egl', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-unsafe-webgpu', ...(opts.args ?? [])] });
  const page = await browser.newPage({ viewport: opts.viewport ?? { width: 1440, height: 810 }, deviceScaleFactor: opts.dpr ?? 1, isMobile: !!opts.phone, hasTouch: !!opts.phone });
  page.on('console', m => { if (m.type() !== 'debug') console.log('[page]', m.text()); });
  page.on('pageerror', e => console.log('[page error]', e.message));
  const renderer = await page.evaluate(() => { const g = document.createElement('canvas').getContext('webgl2'); if (!g) return 'none'; const e = g.getExtension('WEBGL_debug_renderer_info'); return g.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : g.RENDERER); });
  return { browser, page, renderer };
}
