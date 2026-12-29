import { createHash } from 'node:crypto';
import { authorized, cookie, equal, sign, sessionSeconds } from '../server/adminSession.js';
import { readContent, liveCatalog } from '../server/storeContent.js';
import { get, list, put } from '@vercel/blob';
import { products } from '../src/wixReplicaData.js';
import { carriers, initialFulfillment, isFulfillmentStatus, isSizeOption, openStatuses } from '../src/orderFulfillment.js';
import { canSendTracking, FulfillmentConflict, readFulfillmentIndex, sendTracking, TrackingEmailUnavailable, updateFulfillment } from '../server/orderFulfillment.js';

const orderPrefix = 'orders/';
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const clean = (value: unknown, length = 170) =>
  typeof value === 'string' && value.length <= length && !/[\x00-\x1f\x7f]/.test(value)
    ? value.trim() : '';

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

function parseCart(cart: unknown, catalog: typeof products) {
  if (!Array.isArray(cart) || !cart.length || cart.length > 40) return null;
  const lines = [];
  for (const item of cart) {
    const product = catalog.find(entry => entry.s === item?.slug);
    if (!product || product.a === 'OUT_OF_STOCK' || !Number.isInteger(item.qty) || item.qty < 1 || item.qty > 99) return null;
    const choices = clean(item.choices, 350);
    let remaining = choices;
    const sizes: string[] = [];
    for (const [index, option] of product.o.entries()) {
      const delimiter = index === product.o.length - 1 ? '' : ', ';
      const labels = (option.c.length ? option.c : ['']).map(value => option.n + ': ' + value + delimiter);
      const match = labels.find(label => delimiter ? remaining.startsWith(label) : remaining === label);
      if (!match) return null;
      if (isSizeOption(option.n)) sizes.push(match.slice(option.n.length + 2, delimiter ? -delimiter.length : undefined));
      remaining = remaining.slice(match.length);
    }
    if (remaining) return null;
    lines.push({ slug: product.s, name: product.n, choices, sizes, qty: item.qty, unitCents: Math.round(Number(product.p) * 100) });
  }
  return lines;
}

function orderNumber(id: string) {
  return id.slice(0, 12).replace('-', '').toUpperCase();
}

async function createOrder(body: Record<string, unknown>) {
  const id = clean(body.requestId, 36);
  const contact = parseContact(body.contact && typeof body.contact === 'object' ? body.contact as Record<string, unknown> : {});
  if (!uuid.test(id) || !contact || !Array.isArray(body.cart) || body.website) {
    return json({ error: 'Check the shipping address and cart.' }, 400);
  }
  const path = orderPrefix + id + '.json';
  const requested = body.cart.map(item => ({ slug: item?.slug, qty: item?.qty, choices: clean(item?.choices, 350) }));
  const priorReceipt = async () => {
    const existing = await readBlob(path);
    if (!existing || JSON.stringify(existing.contact) !== JSON.stringify(contact)) return null;
    const ordered = existing.items.map((line: { slug: string; qty: number; choices: string }) =>
      ({ slug: line.slug, qty: line.qty, choices: line.choices }));
    return JSON.stringify(ordered) === JSON.stringify(requested) ? json({ number: existing.number }, 201) : null;
  };
  const items = parseCart(body.cart, liveCatalog((await readContent()).data));
  if (!items) return await priorReceipt() || json({ error: 'Check the cart. A product or option may have changed.' }, 400);
  const record = { id, number: orderNumber(id), createdAt: new Date().toISOString(), contact, items,
    subtotalCents: items.reduce((sum, line) => sum + line.qty * line.unitCents, 0), payment: 'pending' };
  try {
    await put(path, JSON.stringify(record), {
      access: 'private', contentType: 'application/json', addRandomSuffix: false, allowOverwrite: false,
    });
  } catch (error) {
    const receipt = await priorReceipt();
    if (receipt) return receipt;
    throw error;
  }
  return json({ number: record.number }, 201);
}

async function getOrders(after: string | null, filter: string | null) {
  if (filter && filter !== 'open' && filter !== 'all' && !isFulfillmentStatus(filter)) return json({ error: 'Invalid status filter.' }, 400);
  const { entries: fulfillment } = await readFulfillmentIndex();
  const entries = [];
  let cursor: string | undefined;
  do {
    const page = await list({ prefix: orderPrefix, limit: 1000, cursor });
    entries.push(...page.blobs);
    cursor = page.hasMore ? page.cursor : undefined;
  } while (cursor);
  const counts = { todo: 0, processing: 0, packed: 0, shipped: 0, delivered: 0, cancelled: 0 };
  entries.sort((a, b) => b.uploadedAt.getTime() - a.uploadedAt.getTime() || b.pathname.localeCompare(a.pathname));
  const afterIndex = after ? entries.findIndex(blob => blob.pathname === after) : -1;
  const matching = entries.filter((blob, index) => {
    const id = blob.pathname.slice(orderPrefix.length, -'.json'.length);
    if (!uuid.test(id)) return false;
    const status = (fulfillment[id] || initialFulfillment).status;
    counts[status]++;
    if (index <= afterIndex) return false;
    if (!filter || filter === 'all') return true;
    return filter === 'open' ? openStatuses.includes(status) : status === filter;
  });
  const page = matching.slice(0, 20);
  const records = await Promise.all(page.map(blob => readBlob(blob.pathname)));
  return json({
    orders: records.flatMap(order => order ? [{ ...order, fulfillment: fulfillment[order.id] || initialFulfillment }] : []),
    counts, openCount: openStatuses.reduce((total, status) => total + counts[status], 0),
    emailEnabled: canSendTracking(),
    next: page.length < matching.length ? page[page.length - 1]?.pathname : null,
  });
}

function validatedTrackingUrl(input: unknown) {
  if (input === '' || input == null) return '';
  try {
    const url = new URL(clean(input, 500));
    if (url.protocol === 'https:' && !url.username && !url.password) return url.href;
  } catch { /* Invalid URL. */ }
  return null;
}

async function manageOrder(action: string, body: Record<string, unknown>) {
  const id = clean(body.id, 36);
  const version = body.version;
  if (!uuid.test(id) || typeof version !== 'number' || !Number.isSafeInteger(version) || version < 0) {
    return json({ error: 'Invalid order update. Refresh and try again.' }, 400);
  }
  const order = await readBlob(orderPrefix + id + '.json');
  if (!order) return json({ error: 'Order not found.' }, 404);
  if (action === 'fulfillment') {
    const status = body.status;
    const carrier = clean(body.carrier, 24);
    const trackingNumber = clean(body.trackingNumber, 100);
    const trackingUrl = validatedTrackingUrl(body.trackingUrl);
    if (!isFulfillmentStatus(status) || trackingUrl === null ||
        (carrier && !carriers.some(value => value === carrier)) ||
        (body.trackingNumber && !trackingNumber) || (trackingNumber && !carrier)) {
      return json({ error: 'Choose a valid status and carrier. Use an HTTPS tracking link if you include one.' }, 400);
    }
    const fulfillment = await updateFulfillment(id, version, previous => {
      const unchanged = previous.carrier === carrier && previous.trackingNumber === trackingNumber && previous.trackingUrl === trackingUrl;
      return { ...previous, status, carrier, trackingNumber, trackingUrl, emailedAt: unchanged ? previous.emailedAt : undefined };
    });
    return json({ fulfillment });
  }

  const { entries } = await readFulfillmentIndex();
  const entry = entries[id] || initialFulfillment;
  if (entry.version !== version) throw new FulfillmentConflict('The order was updated elsewhere. Refresh and try again.');
  if (!entry.trackingNumber || !entry.carrier) return json({ error: 'Save a carrier and tracking number first.' }, 400);
  if (entry.emailedAt) return json({ fulfillment: entry });
  await sendTracking(id, order, entry);
  try {
    const fulfillment = await updateFulfillment(id, version, previous => ({ ...previous, emailedAt: new Date().toISOString() }));
    return json({ fulfillment });
  } catch (error) {
    if (error instanceof FulfillmentConflict) {
      return json({ error: 'Tracking was submitted for email, but this order changed during sending. Refresh the order.' }, 409);
    }
    return json({ error: 'Tracking was submitted for email, but the send status could not be saved.' }, 503);
  }
}

export default {
  async fetch(request: Request) {
    const url = new URL(request.url);
    const secret = process.env.EOMC_ORDERS_SESSION_SECRET;
    const digests = [process.env.EOMC_ORDERS_ADMIN_DIGEST, process.env.EOMC_ORDERS_ADMIN_SECONDARY_DIGEST]
      .filter((digest): digest is string => Boolean(digest));
    const action = url.searchParams.get('action');
    if (request.method === 'GET' && ['orders', 'session'].includes(action || '') && (!secret || !authorized(request, secret))) {
      return json({ error: 'Sign in to view orders.' }, 401);
    }
    try {
      if (request.method === 'GET' && action === 'session') return json({ signedIn: true });
      if (request.method === 'GET' && action === 'orders') return await getOrders(url.searchParams.get('after'), url.searchParams.get('status'));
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
        if (!secret || !digests.length) return json({ error: 'Admin access is unavailable.' }, 503);
        const key = createHash('sha256').update(clean(body.key, 128)).digest('hex');
        if (!digests.some(digest => equal(key, digest))) return json({ error: 'Check your admin access code.' }, 401);
        const expires = String(Date.now() + sessionSeconds * 1000);
        return json({}, 200, { 'Set-Cookie': cookie(expires + '.' + sign(expires, secret), sessionSeconds) });
      }
      if (action === 'fulfillment' || action === 'send-tracking') {
        if (!secret || !authorized(request, secret)) return json({ error: 'Sign in to manage orders.' }, 401);
        return await manageOrder(action, body);
      }
      if (action === 'submit') return await createOrder(body);
      return json({ error: 'Unknown action.' }, 404);
    } catch (error) {
      if (error instanceof FulfillmentConflict) return json({ error: error.message }, 409);
      if (error instanceof TrackingEmailUnavailable) return json({ error: error.message }, 503);
      console.error('Order service operation failed', action, error instanceof Error ? error.name : 'UnknownError');
      return json({ error: 'The order service is temporarily unavailable. Please try again.' }, 503);
    }
  },
};
