import { createHash } from 'node:crypto';
import { BlobPreconditionFailedError, get, put } from '@vercel/blob';
import { initialFulfillment, trackingMessage, type Fulfillment } from '../src/orderFulfillment.js';

const indexPath = 'fulfillment/index.json';
type FulfillmentIndex = Record<string, Fulfillment>;
export class FulfillmentConflict extends Error {}
export class TrackingEmailUnavailable extends Error {}

export async function readFulfillmentIndex(): Promise<{ entries: FulfillmentIndex; etag?: string }> {
  const file = await get(indexPath, { access: 'private', useCache: false });
  if (!file) return { entries: {} };
  if (file.statusCode !== 200) throw new Error('Fulfillment records could not be read.');
  return { entries: await new Response(file.stream).json(), etag: file.blob.etag };
}

export async function updateFulfillment(id: string, version: number, change: (entry: Fulfillment) => Fulfillment) {
  for (let attempt = 0; attempt < 4; attempt++) {
    const { entries, etag } = await readFulfillmentIndex();
    const current = entries[id] || initialFulfillment;
    if (current.version !== version) throw new FulfillmentConflict('The order was updated elsewhere. Refresh and try again.');
    const updated = { ...change(current), version: current.version + 1 };
    try {
      await put(indexPath, JSON.stringify({ ...entries, [id]: updated }), {
        access: 'private', addRandomSuffix: false, contentType: 'application/json',
        allowOverwrite: Boolean(etag), ifMatch: etag,
      });
      return updated;
    } catch (error) {
      // A concurrent first write can report "already exists" instead of a precondition failure.
      if (error instanceof BlobPreconditionFailedError || (!etag && (await readFulfillmentIndex()).etag)) continue;
      throw error;
    }
  }
  throw new FulfillmentConflict('The inbox was updated elsewhere. Refresh and try again.');
}

export const canSendTracking = () => Boolean(process.env.RESEND_API_KEY && process.env.EOMC_TRACKING_FROM);

export async function sendTracking(id: string, order: { number: string; contact: { name: string; email: string } }, entry: Fulfillment) {
  if (!canSendTracking()) throw new TrackingEmailUnavailable('Direct email is unavailable. Open an email draft instead.');
  const message = trackingMessage(order.number, order.contact.name, entry);
  const fingerprint = createHash('sha256').update(JSON.stringify([id, entry.carrier, entry.trackingNumber, entry.trackingUrl])).digest('hex');
  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: 'Bearer ' + process.env.RESEND_API_KEY,
        'Content-Type': 'application/json',
        'Idempotency-Key': 'eomc-tracking/' + fingerprint,
      },
      body: JSON.stringify({ ...message, from: process.env.EOMC_TRACKING_FROM, to: [order.contact.email] }),
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) throw new Error();
  } catch {
    throw new TrackingEmailUnavailable('Email submission could not be confirmed. Try again or open an email draft.');
  }
}
