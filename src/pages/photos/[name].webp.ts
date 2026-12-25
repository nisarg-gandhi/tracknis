import type { APIRoute } from 'astro';
import { PHOTOS, SIZES, copy, type Size } from '../../data/photos';
export const getStaticPaths = () => PHOTOS.flatMap((p) => (Object.keys(SIZES) as Size[]).map((size) => ({ params: { name: `${p.id}-${size}` }, props: { path: p.path, size } })));
export const GET: APIRoute = async ({ props }) => new Response(new Uint8Array(await copy(props.path as string, props.size as Size)), { headers: { 'content-type': 'image/webp' } });
