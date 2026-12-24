import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { get, list, put } from '@vercel/blob';
import { products } from '../src/wixReplicaData.js';

const cookieName = '__Secure-eomc-orders';
const endpoint = '/api/eomc-orders';
const sessionSeconds = 8 * 60 * 60;
const orderPrefix = 'orders/';
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const clean = (value: unknown, length = 170) =>
  typeof value === 'string' && value.length <= length && !/[\x00-\x1f\x7f]/.test(value)
    ? value.trim() : '';

function equal(left: string, right: string) {
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  return a.length === b.length && timingSafeEqual(a, b);
}

function sign(expiration: string, secret: string) {
  return createHmac('sha256', secret).update('orders:' + expiration).digest('base64url');
}

function authorized(request: Request, secret: string) {
  const cookie = request.headers.get('cookie')?.split(';').map(part => part.trim())
    .find(part => part.startsWith(cookieName + '='));
  const [expiration, signature] = (cookie?.slice(cookieName.length + 1) || '').split('.');
  return Boolean(signature && /^\d+$/.test(expiration) && Number(expiration) > Date.now() &&
    equal(signature, sign(expiration, secret)));
}

function cookie(value: string, age: number) {
  return cookieName + '=' + value + '; Path=' + endpoint + '; HttpOnly; Secure; SameSite=Strict; Max-Age=' + age;
}

function json(data: unknown, status = 200, headers: Record<string, string> = {}) {
  return Response.json(data, {
    status,
    headers: { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff', ...headers },
  });
}

async function readBlob(path: string) {
  const file = await get(path, { access: 'private', useCache: false });
  if (!file) return null;
  if (file.statusCode !== 200) throw new Error('Order record could not be read.');
  return new Response(file.stream).json();
}

function parseContact(input: Record<string, unknown> = {}) {
  const fields = ['name', 'email', 'phone', 'address', 'address2', 'city', 'region', 'postal', 'country'] as const;
  const contact = Object.fromEntries(fields.map(key => [key, clean(input[key])])) as Record<typeof fields[number], string>;
  if (!contact.name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact.email) ||
      !contact.address || !contact.city || !contact.region || !contact.postal || !contact.country) return null;
  return contact;
}

function parseCart(cart: unknown) {
  if (!Array.isArray(cart) || !cart.length || cart.length > 40) return null;
  const lines = [];
  for (const item of cart) {
    const product = products.find(entry => entry.s === item?.slug);
    if (!product || product.a === 'OUT_OF_STOCK' || !Number.isInteger(item.qty) || item.qty < 1 || item.qty > 99) return null;
    const choices = clean(item.choices, 350);
    let remaining = choices;
    for (const [index, option] of product.o.entries()) {
      const delimiter = index === product.o.length - 1 ? '' : ', ';
      const labels = (option.c.length ? option.c : ['']).map(value => option.n + ': ' + value + delimiter);
      const match = labels.find(label => delimiter ? remaining.startsWith(label) : remaining === label);
      if (!match) return null;
      remaining = remaining.slice(match.length);
    }
    if (remaining) return null;
    lines.push({ slug: product.s, name: product.n, choices, qty: item.qty, unitCents: Math.round(Number(product.p) * 100) });
  }
  return lines;
}

function orderNumber(id: string) {
  return id.slice(0, 12).replace('-', '').toUpperCase();
}

async function createOrder(body: Record<string, unknown>) {
  const id = clean(body.requestId, 36);
  const contact = parseContact(body.contact && typeof body.contact === 'object' ? body.contact as Record<string, unknown> : {});
  const items = parseCart(body.cart);
  if (!uuid.test(id) || !contact || !items) {
    return json({ error: 'Check the shipping address and cart. An item may have sold out.' }, 400);
  }
  if (body.website) return json({ error: 'Unable to submit this request.' }, 400);
  const path = orderPrefix + id + '.json';
  const record = { id, number: orderNumber(id), createdAt: new Date().toISOString(), contact, items,
    subtotalCents: items.reduce((sum, line) => sum + line.qty * line.unitCents, 0), payment: 'pending' };
  try {
    await put(path, JSON.stringify(record), {
      access: 'private', contentType: 'application/json', addRandomSuffix: false, allowOverwrite: false,
    });
  } catch (error) {
    const existing = await readBlob(path);
    if (!existing || JSON.stringify(existing.contact) !== JSON.stringify(contact) ||
        JSON.stringify(existing.items) !== JSON.stringify(items)) throw error;
  }
  return json({ number: record.number }, 201);
}

async function getOrders(after: string | null) {
  const entries = [];
  let cursor: string | undefined;
  do {
    const page = await list({ prefix: orderPrefix, limit: 1000, cursor });
    entries.push(...page.blobs);
    cursor = page.hasMore ? page.cursor : undefined;
  } while (cursor);
  entries.sort((a, b) => b.uploadedAt.getTime() - a.uploadedAt.getTime() || b.pathname.localeCompare(a.pathname));
  const index = after ? entries.findIndex(blob => blob.pathname === after) + 1 : 0;
  const page = entries.slice(index, index + 20);
  const records = await Promise.all(page.map(blob => readBlob(blob.pathname)));
  return json({ orders: records.filter(Boolean), next: index + page.length < entries.length ? page.at(-1)?.pathname : null });
}

export default {
  async fetch(request: Request) {
    const url = new URL(request.url);
    const secret = process.env.EOMC_ORDERS_SESSION_SECRET;
    const digest = process.env.EOMC_ORDERS_ADMIN_DIGEST;
    const action = url.searchParams.get('action');
    if (request.method === 'GET' && action === 'orders' && (!secret || !authorized(request, secret))) {
      return json({ error: 'Sign in to view orders.' }, 401);
    }
    try {
      if (request.method === 'GET' && action === 'orders') return await getOrders(url.searchParams.get('after'));
      if (request.method !== 'POST') return json({ error: 'Method not allowed.' }, 405, { Allow: 'GET, POST' });
      if (request.headers.get('origin') !== url.origin ||
          !request.headers.get('content-type')?.startsWith('application/json')) {
        return json({ error: 'Invalid request.' }, 403);
      }
      const payload = await request.text();
      if (payload.length > 24_000) return json({ error: 'Request is too large.' }, 413);
      let body: Record<string, unknown>;
      try { body = JSON.parse(payload); }
      catch { return json({ error: 'Invalid request.' }, 400); }
      if (!body || typeof body !== 'object' || Array.isArray(body)) return json({ error: 'Invalid request.' }, 400);

      if (action === 'logout') return json({}, 200, { 'Set-Cookie': cookie('', 0) });
      if (action === 'login') {
        if (!secret || !digest) return json({ error: 'Admin access is unavailable.' }, 503);
        const key = createHash('sha256').update(clean(body.key, 128)).digest('hex');
        if (!equal(key, digest)) return json({ error: 'Check your admin access code.' }, 401);
        const expires = String(Date.now() + sessionSeconds * 1000);
        return json({}, 200, { 'Set-Cookie': cookie(expires + '.' + sign(expires, secret), sessionSeconds) });
      }
      if (action === 'submit') return await createOrder(body);
      return json({ error: 'Unknown action.' }, 404);
    } catch (error) {
      console.error('Order service operation failed', action, error instanceof Error ? error.name : 'UnknownError');
      return json({ error: 'The order service is temporarily unavailable. Please try again.' }, 503);
    }
  },
};
