import { get } from '@vercel/blob';
import { products as original, type Product } from '../src/wixReplicaData.js';

export const contentPath = 'storefront/content.json';
export type StoreProduct = Product & { frames?: string[]; model?: string; published?: boolean };
export type PageContent = {
  title?: string; text?: string; image?: string; nav?: boolean; products?: string[];
  sections?: Record<string, string>; media?: Record<string, string[]>;
};
export type StoreContent = { products: Record<string, StoreProduct>; pages: Record<string, PageContent> };
export const blankContent: StoreContent = { products: {}, pages: {} };

export async function readContent(): Promise<{ data: StoreContent; etag?: string }> {
  const file = await get(contentPath, { access: 'private', useCache: false });
  if (!file) return { data: blankContent };
  if (file.statusCode !== 200) throw new Error('Could not read storefront content.');
  return { data: await new Response(file.stream).json() as StoreContent, etag: file.blob.etag };
}

export function liveCatalog(data: StoreContent) {
  const seen = new Set(original.map(product => product.s));
  return [
    ...original.map<StoreProduct>(product => data.products[product.s] || product),
    ...Object.values(data.products).filter(product => !seen.has(product.s)),
  ].filter(product => product.published !== false);
}
