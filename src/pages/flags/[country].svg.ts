// The flags on the leaderboard: one small picture for every country, from the package country-flag-icons (MIT).
import { readFileSync, readdirSync } from 'node:fs';
import type { APIRoute } from 'astro';
const FROM = 'node_modules/country-flag-icons/3x2/';
export const getStaticPaths = () => readdirSync(FROM).filter((n) => /^[A-Z]{2}\.svg$/.test(n)).map((n) => ({ params: { country: n.slice(0, 2) } }));
export const GET: APIRoute = ({ params }) => new Response(readFileSync(`${FROM}${params.country}.svg`, 'utf8'), { headers: { 'content-type': 'image/svg+xml' } });
