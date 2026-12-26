// The leaderboard on Cloudflare: one small program with its own storage, the same one for every visitor.
import { DurableObject } from 'cloudflare:workers';
import { handle } from '../src/race/server';
import { shelf } from '../src/race/shelf';

export class Board extends DurableObject {
  constructor(state, env) { super(state, env); this.store = shelf(state.storage.sql); }
  // The visitor's address only slows down someone who sends too many laps. It is never stored. `x-country` comes from functions/api/laps.js.
  fetch(request) { return handle(request, this.store, request.headers.get('cf-connecting-ip') ?? '', request.headers.get('x-country') ?? ''); }
}

// Only the site talks to it, so it has no address of its own.
export default { fetch: () => new Response(null, { status: 404 }) };
