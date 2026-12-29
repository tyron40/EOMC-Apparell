import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ArrowUpRight, LayoutDashboard, LogOut, Pencil, X } from 'lucide-react';
import { PagesEditor, ProductEditor, fixedPages } from './StoreAdmin';
import { useStorefront } from './storefrontContent';
import { collections } from './wixReplicaData';
import './VisualEditor.css';

type Target = { kind: 'page' | 'product'; key: string; field?: string; label: string };
const EditContext = createContext<((target: Target) => void) | null>(null);
const VisualModeContext = createContext(false);
export const useVisualMode = () => useContext(VisualModeContext);
const noReload = async () => {};

export function EditChip({ label, page, product, field }: { label: string; page?: string; product?: string; field?: string }) {
  const edit = useContext(EditContext);
  if (!edit) return null;
  const target: Target = { kind: product ? 'product' : 'page', key: product || page || '/', field, label };
  return <button className="visual-chip" type="button" onClick={() => edit(target)} aria-label={label}>
    <Pencil size={14}/><span>{label}</span>
  </button>;
}

function canonicalPath(path: string) {
  if (path.startsWith('/account/my-')) return path.slice('/account'.length);
  if (path === '/cart') return '/cart-page';
  if (path === '/products') return '/category/all-products';
  return path;
}

function EditDialog({ target, close }: { target: Target; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const { products, pages } = useStorefront();
  const rows = products.map(data => ({ data, slug: data.s, published: data.published !== false }));

  useEffect(() => {
    const node = dialog.current;
    if (!node) return;
    node.showModal();
    const field = Array.from(node.querySelectorAll<HTMLElement>('[data-edit-field]')).find(el => el.dataset.editField === target.field);
    if (field) {
      field.scrollIntoView({ block: 'start' });
      field.querySelector<HTMLElement>('input, textarea, select')?.focus({ preventScroll: true });
    }
    return () => { if (node.open) node.close(); };
  }, [target]);

  return <dialog className="visual-dialog" ref={dialog} aria-label={target.label} onCancel={event => { event.preventDefault(); close(); }}>
    <header><strong>{target.label}</strong><button type="button" aria-label="Close editor" onClick={close}><X size={23}/></button></header>
    <div className="e-admin visual-form">{target.kind === 'product'
      ? <ProductEditor inline initial={target.key} rows={rows} reload={noReload}/>
      : <PagesEditor inline initial={target.key} pages={pages} rows={rows} reload={noReload}/>}</div>
  </dialog>;
}

export function VisualEditor({ children, signOut }: { children: ReactNode; signOut: () => void }) {
  const [target, setTarget] = useState<Target | null>(null);
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { pages, products, ready } = useStorefront();
  const path = canonicalPath(pathname);
  const match = /^\/(?:product-page|product)\/([^/]+)$/.exec(path);
  const product = match && products.find(item => item.s === match[1]);
  const choices = [...fixedPages, ...Object.keys(pages).filter(key => key.startsWith('/pages/')).map(key => [key, pages[key].title || key])];
  const editable = choices.some(([key]) => key === path) || Object.prototype.hasOwnProperty.call(collections, path.slice(1));

  useEffect(() => { setTarget(null); }, [pathname]);

  return <VisualModeContext.Provider value={true}><EditContext.Provider value={ready ? setTarget : null}>
    <div className="visual-toolbar">
      <a href="/admin"><LayoutDashboard size={17}/><span>Dashboard</span></a>
      <label><span>Jump to page</span><select aria-label="Jump to page" value={editable ? path : ''} onChange={event => navigate(event.target.value)}>
        <option value="" disabled>{product?.n || 'Select page'}</option>
        {choices.map(([key, name]) => <option key={key} value={key}>{name}</option>)}
      </select></label>
      {product ? <EditChip product={product.s} label="Edit this product"/> :
        editable && <EditChip page={path} label="Edit this page" field="Page heading"/>}
      <a href={path} target="_blank" rel="noreferrer">Public preview <ArrowUpRight size={15}/></a>
      <button type="button" onClick={signOut} aria-label="Sign out"><LogOut size={17}/></button>
    </div>
    <div className="visual-site">{children}</div>
    {target && <EditDialog key={target.kind + target.key + target.field} target={target} close={() => setTarget(null)}/>}
  </EditContext.Provider></VisualModeContext.Provider>;
}
