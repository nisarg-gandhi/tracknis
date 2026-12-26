import type { APIRoute } from 'astro';
import sharp from 'sharp';
/** The icon for a phone's home screen, where an SVG is not taken. The phone rounds the corners itself. */
export const GET: APIRoute = async () => new Response(new Uint8Array(await sharp('public/favicon.svg', { density: 405 }).resize(180, 180).flatten({ background: '#000' }).removeAlpha().png().toBuffer()), { headers: { 'content-type': 'image/png' } });
