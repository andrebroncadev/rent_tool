// Serve os PNGs do favicon gerados na hora (o snapshot de publicação só
// aceita texto). As rotas /favicon-32.png etc. são reescritas pra cá no
// vercel.json.
import { pngBuffer } from './_gen-favicon.mjs';

const SIZES = new Set([32, 180, 192, 512]);
const cache = new Map();

export default function handler(req, res) {
  const size = Number(new URL(req.url, 'http://localhost').searchParams.get('size'));
  if (!SIZES.has(size)) { res.statusCode = 404; res.end('not found'); return; }
  if (!cache.has(size)) cache.set(size, pngBuffer('cg', size));
  res.setHeader('Content-Type', 'image/png');
  res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
  res.end(cache.get(size));
}
