import { randomUUID } from 'node:crypto';
import { get, put, BlobPreconditionFailedError } from '@vercel/blob';
import { authorized } from '../server/adminSession.js';
import { contentPath, liveCatalog, readContent, type StoreProduct, type PageContent } from '../server/storeContent.js';
import { collections, products as originals } from '../src/wixReplicaData.js';

const mediaTypes = {
  'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp',
  'image/avif': 'avif', 'video/mp4': 'mp4', 'model/gltf-binary': 'glb',
} as const;
const mediaKey = /^[0-9a-f-]{36}\.(jpg|png|webp|avif|mp4|glb)$/;
const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const corePaths = new Set(['/', '/category/all-products', '/cart-page', '/checkout', '/login', '/register',
  '/my-account', '/my-orders', '/my-wallet', '/my-addresses', ...Object.keys(collections).map(slug => '/' + slug)]);
const mediaPrefix = '/api/eomc-content?media=';
const validMedia = (value: unknown): value is string => typeof value === 'string' && value.length < 1500 && (
  (value.startsWith(mediaPrefix) && mediaKey.test(value.slice(mediaPrefix.length))) ||
  /^https:\/\/[^\s"<>]+$/i.test(value) || ( /^[a-zA-Z0-9_~./,% -]+$/.test(value) && !value.startsWith('/') )
);
const validText = (value: unknown, max: number): value is string => typeof value === 'string' && value.length <= max;
const object = (value: unknown): value is Record<string, unknown> => Boolean(value && typeof value === 'object' && !Array.isArray(value));

function validProduct(value: unknown): value is StoreProduct {
  if (!object(value) || !validText(value.id, 70) || !validText(value.s, 100) || !slugPattern.test(value.s) ||
    !validText(value.n, 160) || !value.n.trim() || !validText(value.d, 12000) ||
    !validText(value.p, 10) || !/^\d{1,6}\.\d{2}$/.test(value.p) || Number(value.p) > 100000 ||
    !['IN_STOCK', 'OUT_OF_STOCK', 'PARTIALLY_OUT_OF_STOCK'].includes(String(value.a)) ||
    typeof value.published !== 'boolean') return false;
  return Array.isArray(value.i) && value.i.length > 0 && value.i.length <= 100 && value.i.every(validMedia) &&
    Array.isArray(value.o) && value.o.length <= 10 && value.o.every(option => object(option) && validText(option.n, 60) &&
      option.n && Array.isArray(option.c) && option.c.length > 0 && option.c.length <= 60 && option.c.every(choice => validText(choice, 100))) &&
    (value.frames === undefined || (Array.isArray(value.frames) && value.frames.length <= 240 &&
      (value.frames.length === 0 || value.frames.length >= 12) &&
      value.frames.every(validMedia) && new Set(value.frames).size === value.frames.length)) &&
    (value.model === undefined || value.model === '' || validMedia(value.model));
}

function validPage(value: unknown): value is PageContent {
  return object(value) && (value.title === undefined || validText(value.title, 160)) &&
    (value.text === undefined || validText(value.text, 12000)) &&
    (value.image === undefined || value.image === '' || validMedia(value.image)) &&
    (value.nav === undefined || typeof value.nav === 'boolean') &&
    (value.products === undefined || (Array.isArray(value.products) && value.products.length <= 1000 &&
      value.products.every(slug => validText(slug, 100) && slugPattern.test(slug)))) &&
    (value.sections === undefined || (object(value.sections) && Object.keys(value.sections).length <= 80 &&
      Object.values(value.sections).every(text => validText(text, 2000)))) &&
    (value.media === undefined || (object(value.media) && Object.keys(value.media).length <= 80 &&
      Object.values(value.media).every(list => Array.isArray(list) && list.length <= 120 && list.every(validMedia))));
}

function reply(body: unknown, status = 200) {
  return Response.json(body, { status, headers: { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' } });
}

async function serveMedia(key: string, request: Request) {
  if (!mediaKey.test(key)) return reply({ error: 'Media not found.' }, 404);
  const file = await get('storefront/media/' + key, { access: 'private' });
  if (!file || file.statusCode !== 200) return reply({ error: 'Media not found.' }, 404);
  const { contentType, size } = file.blob;
  const headers = new Headers({
    'Content-Type': contentType, 'X-Content-Type-Options': 'nosniff',
    'Cache-Control': 'public, max-age=31536000, immutable',
    'Content-Length': String(size),
  });
  if (contentType === 'video/mp4') headers.set('Accept-Ranges', 'bytes');
  if (request.method === 'HEAD') {
    await file.stream.cancel();
    return new Response(null, { headers });
  }
  const range = contentType === 'video/mp4' ? request.headers.get('range')?.match(/^bytes=(\d*)-(\d*)$/i) : null;
  if (!range) return new Response(file.stream, { headers });

  const suffix = range[1] ? null : Number(range[2]);
  const start = suffix !== null ? Math.max(0, size - suffix) : Number(range[1]);
  const end = suffix !== null || !range[2] ? size - 1 : Math.min(size - 1, Number(range[2]));
  if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start >= size || end < start ||
      (suffix !== null && (!Number.isSafeInteger(suffix) || suffix <= 0))) {
    await file.stream.cancel();
    headers.delete('Content-Length');
    headers.set('Content-Range', 'bytes */' + size);
    return new Response(null, { status: 416, headers });
  }
  const data = await new Response(file.stream).arrayBuffer();
  headers.set('Content-Length', String(end - start + 1));
  headers.set('Content-Range', `bytes ${start}-${end}/${size}`);
  return new Response(data.slice(start, end + 1), { status: 206, headers });
}

async function upload(request: Request) {
  const type = request.headers.get('content-type') as keyof typeof mediaTypes;
  const extension = Object.prototype.hasOwnProperty.call(mediaTypes, type) ? mediaTypes[type] : undefined;
  if (!extension) return reply({ error: 'Choose JPG, PNG, WebP, AVIF, MP4 or GLB.' }, 415);
  const bytes = await request.arrayBuffer();
  if (!bytes.byteLength || bytes.byteLength > 4 * 1024 * 1024) return reply({ error: 'Choose a file up to 4 MB, or paste an HTTPS link.' }, 413);
  const key = randomUUID() + '.' + extension;
  await put('storefront/media/' + key, Buffer.from(bytes), {
    access: 'private', contentType: type, addRandomSuffix: false, allowOverwrite: false,
  });
  return reply({ url: mediaPrefix + key }, 201);
}

export default {
  async fetch(request: Request) {
    const url = new URL(request.url);
    const action = url.searchParams.get('action');
    const secret = process.env.EOMC_ORDERS_SESSION_SECRET;
    const admin = Boolean(secret && authorized(request, secret));
    try {
      if (['GET', 'HEAD'].includes(request.method) && url.searchParams.has('media')) return await serveMedia(url.searchParams.get('media') || '', request);
      if (request.method === 'GET' && !action) {
        const { data } = await readContent();
        return reply({ products: liveCatalog(data), pages: data.pages });
      }
      if (!admin) return reply({ error: 'Sign in to manage storefront content.' }, 401);
      if (request.method === 'GET' && action === 'manage') {
        const { data } = await readContent();
        return reply({ products: [
          ...originals.map(product => Object.prototype.hasOwnProperty.call(data.products, product.s) ? data.products[product.s] : product),
          ...Object.values(data.products).filter(product => !originals.some(original => original.s === product.s)),
        ], pages: data.pages });
      }
      if (request.method !== 'POST' || request.headers.get('origin') !== url.origin) return reply({ error: 'Invalid request.' }, 403);
      if (action === 'upload') return await upload(request);
      if (!request.headers.get('content-type')?.startsWith('application/json')) return reply({ error: 'Invalid request.' }, 400);
      const payload = await request.text();
      if (payload.length > 400000) return reply({ error: 'This edit is too large.' }, 413);
      let input: unknown;
      try { input = JSON.parse(payload); } catch { return reply({ error: 'Invalid request.' }, 400); }
      if (!object(input)) return reply({ error: 'Invalid request.' }, 400);
      const { data, etag } = await readContent();
      const next = { pages: { ...data.pages }, products: { ...data.products } };
      if (action === 'product' && validProduct(input.value)) {
        const slug = input.value.s;
        const current = Object.values(data.products).find(product => product.s === slug) || originals.find(product => product.s === slug);
        if (input.create && current) return reply({ error: 'That product already exists.' }, 409);
        if (!input.create && (!current || current.id !== input.value.id)) return reply({ error: 'Product changed. Reload and try again.' }, 409);
        const { id, s, n, p, a, d, i, o, model, frames, published } = input.value;
        next.products[s] = { id, s, n, p, a, d, i, o, model, frames, published };
      } else if (action === 'spin' && typeof input.slug === 'string' && slugPattern.test(input.slug)) {
        const product: StoreProduct | undefined = Object.prototype.hasOwnProperty.call(data.products, input.slug) ? data.products[input.slug] : originals.find(product => product.s === input.slug);
        if (!product) return reply({ error: 'Product not found.' }, 404);
        const update = { ...product, published: product.published !== false, frames: input.frames };
        if (!validProduct(update)) return reply({ error: 'Choose a valid set of turntable frames.' }, 400);
        next.products[product.s] = update;
      } else if (action === 'page' && typeof input.path === 'string' && (corePaths.has(input.path) ||
        /^\/pages\/[a-z0-9]+(?:-[a-z0-9]+)*$/.test(input.path)) && validPage(input.value)) {
        const { title, text, image, nav, products, sections, media } = input.value;
        if (input.create && Object.prototype.hasOwnProperty.call(data.pages, input.path)) return reply({ error: 'That page already exists.' }, 409);
        next.pages[input.path] = { title, text, image, nav, products, sections, media };
      } else {
        return reply({ error: 'Check the content, image links and required fields.' }, 400);
      }
      await put(contentPath, JSON.stringify(next), {
        access: 'private', contentType: 'application/json', addRandomSuffix: false,
        allowOverwrite: Boolean(etag), ifMatch: etag,
      });
      return reply({ saved: true });
    } catch (error) {
      if (error instanceof BlobPreconditionFailedError) return reply({ error: 'Another edit was published. Reload and try again.' }, 409);
      console.error('Storefront content operation failed', action, error instanceof Error ? error.name : 'UnknownError');
      return reply({ error: 'Storefront content is temporarily unavailable.' }, 503);
    }
  },
};
