// The leaderboard while the site runs on this computer (`npm run dev`). Times are kept in .data/laps-<rules>.json.
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
export function board() {
  return {
    name: 'local-leaderboard', apply: 'serve',
    configureServer(server) {
      let ready, made; // made: the code it was started with. When a file in src/race changes, it starts again
      const start = async () => {
        const [{ handle }, { keep }, { RULES }] = await Promise.all(['server', 'keep', 'car'].map((n) => server.ssrLoadModule(`/src/race/${n}.ts`))), dir = new URL('../.data/', import.meta.url), file = new URL(`laps-${RULES}.json`, dir);
        let times = {}; try { times = JSON.parse(readFileSync(file, 'utf8')); } catch { /* none yet */ }
        const store = keep(times, (t) => { mkdirSync(dir, { recursive: true }); const next = new URL(`${file.href}.new`); writeFileSync(next, JSON.stringify(t)); renameSync(next, file); });
        return (request, who) => handle(request, store, who);
      };
      server.middlewares.use('/api/laps', async (req, res) => {
        try {
          const parts = []; let size = 0; for await (const p of req) { size += p.length; if (size > 300_000) { res.statusCode = 413; return res.end(); } parts.push(p); }
          const code = await server.ssrLoadModule('/src/race/server.ts'); if (code !== made) { made = code; ready = undefined; }
          const answer = await (await (ready ??= start()))(new Request('http://localhost/api/laps', { method: req.method, headers: { 'content-type': 'application/json' }, body: parts.length ? Buffer.concat(parts) : undefined }), req.socket.remoteAddress ?? '');
          res.statusCode = answer.status; answer.headers.forEach((v, k) => res.setHeader(k, v)); res.end(await answer.text());
        } catch (error) { ready = undefined; console.error(error); res.statusCode = 500; res.end(); }
      });
    },
  };
}
