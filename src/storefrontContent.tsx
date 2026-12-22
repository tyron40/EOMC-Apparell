import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { supabase, supabaseConfigured } from './lib/supabase';
import { products as originalProducts, type Product } from './wixReplicaData';

export type StoreProduct = Product & {
  frames?: string[];
  model?: string;
  published?: boolean;
};
export type PageContent = {
  title?: string;
  text?: string;
  image?: string;
  nav?: boolean;
  products?: string[];
  sections?: Record<string, string>;
  media?: Record<string, string[]>;
  sender?: Contact;
  acceptOrders?: boolean;
};
export type Contact = {
  name: string;
  email?: string;
  phone?: string;
  address: string;
  address2?: string;
  city: string;
  region: string;
  postal: string;
  country: string;
};

export const blankContact: Contact = { name: '', email: '', phone: '', address: '', address2: '', city: '', region: '', postal: '', country: 'US' };
export const imageUrl = (value?: string) => {
  if (!value) return '';
  if (value.startsWith('https://')) return value;
  return /^[a-zA-Z0-9_~./,% -]+$/.test(value) ? 'https://static.wixstatic.com/media/' + value : '';
};
const ContentContext = createContext<{ products: StoreProduct[]; pages: Record<string, PageContent> }>({ products: originalProducts, pages: {} });
export const useStorefront = () => useContext(ContentContext);
export const usePage = (path: string) => useStorefront().pages[path] || {};

export function StorefrontProvider({ children }: { children: ReactNode }) {
  const [products, setProducts] = useState<StoreProduct[]>(originalProducts);
  const [pages, setPages] = useState<Record<string, PageContent>>({});
  useEffect(() => {
    if (!supabaseConfigured) return;
    let active = true;
    let controller: AbortController | undefined;
    const refresh = async () => {
      controller?.abort();
      controller = new AbortController();
      const { signal } = controller;
      const [catalog, content] = await Promise.all([
        supabase.from('eomc_catalog').select('data').eq('published', true).order('slug').abortSignal(signal),
        supabase.from('eomc_pages').select('path,data').abortSignal(signal),
      ]);
      if (!active || signal.aborted) return;
      if (!catalog.error && catalog.data) {
        const bySlug = new Map(catalog.data.map(row => [row.data.s as string, row.data as StoreProduct]));
        const custom = Array.from(bySlug.values()).filter(p => !originalProducts.some(original => original.s === p.s));
        setProducts([...originalProducts.flatMap(p => bySlug.get(p.s) || []), ...custom]);
      }
      if (!content.error && content.data) setPages(Object.fromEntries(content.data.map(row => [row.path, row.data])));
    };
    void refresh();
    window.addEventListener('focus', refresh);
    return () => { active = false; controller?.abort(); window.removeEventListener('focus', refresh); };
  }, []);
  return <ContentContext.Provider value={{ products, pages }}>{children}</ContentContext.Provider>;
}

export function PageIntro({ path, heading }: { path: string; heading?: string }) {
  const page = usePage(path);
  const image = imageUrl(page.image);
  if (!page.title && !page.text && !image && !heading) return null;
  return <section className="e-content-intro">
    {image && <img src={image} alt="" />}
    {(page.title || heading) && <h1>{page.title || heading}</h1>}
    {page.text && <p>{page.text}</p>}
  </section>;
}
