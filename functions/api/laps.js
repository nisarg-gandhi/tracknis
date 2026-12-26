// /api/laps/ on the public site: hands every request to the leaderboard in cloudflare/board.js.
// Cloudflare knows which country a request comes from. That goes along, written over anything a visitor may have sent under the same name.
export const onRequest = ({ request, env }) => {
  const passed = new Request(request); passed.headers.set('x-country', request.cf?.country ?? '');
  return env.BOARD.get(env.BOARD.idFromName('laps')).fetch(passed);
};
