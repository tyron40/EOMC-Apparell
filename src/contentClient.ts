import type { PageContent, StoreProduct } from './storefrontContent';

export type ContentPayload = { pages: Record<string, PageContent>; products: StoreProduct[] };
export const contentChanged = 'eomc-content-published';
const endpoint = '/api/eomc-content';

async function response<T>(result: Response): Promise<T> {
  const data = await result.json();
  if (!result.ok) throw new Error(data.error || 'The storefront service is unavailable.');
  return data;
}
export function fetchContent(manage = false, signal?: AbortSignal) {
  return fetch(endpoint + (manage ? '?action=manage' : ''), { signal }).then(response<ContentPayload>);
}
export async function saveContent(action: 'product' | 'page' | 'spin', data: object) {
  await response(await fetch(endpoint + '?action=' + action, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data),
  }));
  window.dispatchEvent(new Event(contentChanged));
}
export function uploadContent(file: Blob, type = file.type) {
  if (file.size > 4 * 1024 * 1024) throw new Error('Choose a file up to 4 MB or paste an HTTPS link.');
  return fetch(endpoint + '?action=upload', {
    method: 'POST', body: file, headers: { 'Content-Type': type },
  }).then(response<{ url: string }>).then(data => data.url);
}
