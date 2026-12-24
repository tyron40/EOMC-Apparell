import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { contentChanged, fetchContent } from './contentClient';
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
  if (value.startsWith('https://') || /^\/api\/eomc-content\?media=[0-9a-f-]{36}\.(jpg|png|webp|avif|mp4|glb)$/.test(value)) return value;
  return /^[a-zA-Z0-9_~./,% -]+$/.test(value) ? 'https://static.wixstatic.com/media/' + value : '';
};
const ContentContext = createContext<{ products: StoreProduct[]; pages: Record<string, PageContent>; ready: boolean }>({ products: originalProducts, pages: {}, ready: false });
export const useStorefront = () => useContext(ContentContext);
export const usePage = (path: string) => useStorefront().pages[path] || {};

export function StorefrontProvider({ children }: { children: ReactNode }) {
  const [products, setProducts] = useState<StoreProduct[]>(originalProducts);
  const [pages, setPages] = useState<Record<string, PageContent>>({});
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let controller: AbortController | undefined;
    const refresh = async () => {
      controller?.abort();
      controller = new AbortController();
      const { signal } = controller;
      try {
        const content = await fetchContent(false, signal);
        if (signal.aborted) return;
        setProducts(content.products);
        setPages(content.pages);
        setReady(true);
      } catch {
        // Keep the last available content, including the catalog snapshot on initial load.
      }
    };
    void refresh();
    window.addEventListener('focus', refresh);
    window.addEventListener(contentChanged, refresh);
    return () => {
      controller?.abort();
      window.removeEventListener('focus', refresh);
      window.removeEventListener(contentChanged, refresh);
    };
  }, []);
  return <ContentContext.Provider value={{ products, pages, ready }}>{children}</ContentContext.Provider>;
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

