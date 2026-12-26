// /api/laps/ on the public site: hands every request to the leaderboard in cloudflare/board.js.
export const onRequest = ({ request, env }) => env.BOARD.get(env.BOARD.idFromName('laps')).fetch(request);
