import { createHmac, timingSafeEqual } from 'node:crypto';

const cookieName = '__Secure-eomc-admin';
const endpoint = '/api';
export const sessionSeconds = 8 * 60 * 60;
export function equal(left: string, right: string) {
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  return a.length === b.length && timingSafeEqual(a, b);
}

export function sign(expiration: string, secret: string) {
  return createHmac('sha256', secret).update('orders:' + expiration).digest('base64url');
}

export function authorized(request: Request, secret: string) {
  const cookie = request.headers.get('cookie')?.split(';').map(part => part.trim())
    .find(part => part.startsWith(cookieName + '='));
  const [expiration, signature] = (cookie?.slice(cookieName.length + 1) || '').split('.');
  return Boolean(signature && /^\d+$/.test(expiration) && Number(expiration) > Date.now() &&
    equal(signature, sign(expiration, secret)));
}

export function cookie(value: string, age: number) {
  return cookieName + '=' + value + '; Path=' + endpoint + '; HttpOnly; Secure; SameSite=Strict; Max-Age=' + age;
}

