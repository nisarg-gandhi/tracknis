import type { APIRoute } from 'astro';
import { getCollection } from 'astro:content';
import sharp from 'sharp';
import { SHARE } from '../../data/site';
/** The picture that chat apps and social sites show beside a link: the page's own still, in the size and format all of them take. */
export const getStaticPaths = async () => ['start', 'pit-lane', ...(await getCollection('work')).map((p) => p.id)].map((name) => ({ params: { name } }));
export const GET: APIRoute = async ({ params }) => new Response(new Uint8Array(await sharp(`public/stills/${params.name}-wide-2400.webp`).resize(...SHARE, { fit: 'cover' }).jpeg({ quality: 82, mozjpeg: true }).toBuffer()), { headers: { 'content-type': 'image/jpeg' } });
