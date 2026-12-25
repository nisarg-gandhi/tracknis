import type { APIRoute } from 'astro';
import { PHOTOS, copy } from '../../data/photos';
export const getStaticPaths = () => PHOTOS.map((p) => ({ params: { name: p.id }, props: { path: p.path } }));
export const GET: APIRoute = async ({ props }) => new Response(new Uint8Array(await copy(props.path as string)), { headers: { 'content-type': 'image/webp' } });
