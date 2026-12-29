import { statusLabels, type FulfillmentStatus } from './orderFulfillment';
import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { ArrowUpRight, Box, CircleDashed, FileText, LayoutDashboard, LogOut, Package, Pencil, Store } from 'lucide-react';
import WixReplica from './WixReplica';
import OrderAdmin from './OrderAdmin';
import { PagesEditor, ProductEditor, LocalSpinConverter, fixedPages } from './StoreAdmin';
import { fetchContent, type ContentPayload } from './contentClient';
import './AdminStudio.css';

const orderAPI = '/api/eomc-orders?action=';
const nav = [
  { path: '/admin', title: 'Dashboard', Icon: LayoutDashboard },
  { path: '/admin/orders', title: 'Orders', Icon: Package },
  { path: '/admin/catalog', title: 'Products', Icon: Box },
  { path: '/admin/pages', title: 'Pages', Icon: FileText },
  { path: '/admin/edit', title: 'Visual editor', Icon: Pencil },
  { path: '/admin/360-converter', title: '360° converter', Icon: CircleDashed },
];

async function loginRequest(action: string, body: object) {
  const response = await fetch(orderAPI + action, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  if (!response.ok) {
    const result = await response.json();
    throw new Error(result.error || 'The admin service is unavailable.');
  }
}

function Dashboard({ content }: { content: ContentPayload | null }) {
  const [recent, setRecent] = useState<{ id: string; number: string; createdAt: string; fulfillment: { status: FulfillmentStatus } }[]>();
  const [openOrders, setOpenOrders] = useState<number>();
  const [orderError, setOrderError] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    fetch(orderAPI + 'orders', { signal: controller.signal }).then(async response => {
      if (!response.ok) throw new Error();
      const data = await response.json();
      setRecent(data.orders.slice(0, 4));
      setOpenOrders(data.openCount);
    }).catch(() => { if (!controller.signal.aborted) setOrderError(true); });
    return () => controller.abort();
  }, []);
  const published = content?.products.filter(product => product.published !== false);
  const pageCount = content ? fixedPages.length + Object.keys(content.pages).filter(path => path.startsWith('/pages/')).length : '…';

  return <div className="studio-dashboard">
    <section className="studio-feature">
      <div><p>STOREFRONT</p><h2>Edit your live site, page by page.</h2>
        <span>Open any page or product and use its edit buttons to update copy, photos and collections.</span></div>
      <a className="studio-primary" href="/admin/edit"><Pencil size={17}/> Open visual editor</a>
    </section>
    <div className="studio-totals">
      <a href="/admin/catalog"><Box/><strong>{published?.length ?? '…'}</strong><span>Published products</span><ArrowUpRight size={17}/></a>
      <a href="/admin/pages"><FileText/><strong>{pageCount}</strong><span>Editable pages</span><ArrowUpRight size={17}/></a>
      <a href="/admin/orders"><Package/><strong>{openOrders ?? '—'}</strong><span>Open orders</span><ArrowUpRight size={17}/></a>
    </div>
    <section className="studio-recent">
      <header><h2>Recent orders</h2><a href="/admin/orders">Open inbox <ArrowUpRight size={16}/></a></header>
      {orderError ? <p role="alert">Order requests could not be loaded.</p> : recent === undefined ? <p>Loading orders…</p> :
        recent.length ? <ul>{recent.map(order => <li key={order.id}>
          <strong>#{order.number}</strong><time dateTime={order.createdAt}>{new Date(order.createdAt).toLocaleDateString()}</time><span>{statusLabels[order.fulfillment.status]}</span>
        </li>)}</ul> : <p>New checkout requests will appear here.</p>}
    </section>
  </div>;
}

export default function AdminStudio({ path }: { path: string }) {
  const [auth, setAuth] = useState<'checking' | 'signed-in' | 'signed-out'>('checking');
  const [access, setAccess] = useState('');
  const [authError, setAuthError] = useState('');
  const [busy, setBusy] = useState(false);
  const [content, setContent] = useState<ContentPayload | null>(null);
  const [contentError, setContentError] = useState('');

  const reload = useCallback(async () => {
    try { setContent(await fetchContent(true)); setContentError(''); }
    catch (error) { setContentError(error instanceof Error ? error.message : 'Content could not be loaded.'); }
  }, []);
  useEffect(() => {
    let active = true;
    fetch(orderAPI + 'session').then(response => {
      if (!active) return;
      setAuth(response.ok ? 'signed-in' : 'signed-out');
    }).catch(() => {
      if (!active) return;
      setAuth('signed-out');
      setAuthError('Could not check the admin session.');
    });
    return () => { active = false; };
  }, []);
  useEffect(() => { if (auth === 'signed-in') void reload(); }, [auth, reload]);

  async function signIn(event: FormEvent) {
    event.preventDefault();
    setBusy(true); setAuthError('');
    try {
      await loginRequest('login', { key: access });
      setAccess('');
      setAuth('signed-in');
    } catch (error) { setAuthError(error instanceof Error ? error.message : 'Could not sign in.'); }
    finally { setBusy(false); }
  }

  async function signOut() {
    setBusy(true); setAuthError('');
    try { await loginRequest('logout', {}); setContent(null); setAuth('signed-out'); }
    catch { setAuthError('Could not sign out. Try again.'); }
    finally { setBusy(false); }
  }

  const editing = path === '/admin/edit' || path.startsWith('/admin/edit/');
  const section = nav.find(item => item.path === (editing ? '/admin/edit' : path)) || nav[0];
  useEffect(() => { document.title = section.title + ' | EOMC Admin'; }, [section.title]);
  if (auth !== 'signed-in') return <main className="studio-login">
    <a href="/" className="studio-brand"><span>EOMC</span> Eyes Open Mouths Closed</a>
    <div className="studio-login-card">
      <Store size={26}/><h1>Store admin</h1>
      {auth === 'checking' ? <p role="status">Checking your session…</p> : <form onSubmit={signIn}>
        <label htmlFor="studio-access">Admin access code</label>
        <input id="studio-access" type="password" required autoComplete="current-password" maxLength={128}
          value={access} onChange={event => setAccess(event.target.value)}/>
        {authError && <p role="alert">{authError}</p>}
        <button className="studio-primary" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
      </form>}
    </div>
    {path === '/admin/360-converter' && auth !== 'checking' && <LocalSpinConverter/>}
  </main>;

  if (editing) return <WixReplica editMode onSignOut={() => void signOut()} />;

  const rows = (content?.products || []).map(data => ({ slug: data.s, data, published: data.published !== false }));
  const query = new URLSearchParams(window.location.search);
  let body: ReactNode;
  if (section.path === '/admin/orders') body = <OrderAdmin/>;
  else if (section.path === '/admin/catalog') body = content && <ProductEditor rows={rows} initial={query.get('product') || undefined} reload={reload}/>;
  else if (section.path === '/admin/pages') body = content && <PagesEditor rows={rows} pages={content.pages} initial={query.get('page') || '/'} reload={reload}/>;
  else if (section.path === '/admin/360-converter') body = <LocalSpinConverter/>;
  else body = <Dashboard content={content}/>;

  return <div className="studio">
    <aside className="studio-side">
      <a href="/admin" className="studio-brand"><span>EOMC</span> Store admin</a>
      <nav aria-label="Admin navigation">{nav.map(({ path: href, title, Icon }) =>
        <a key={href} href={href} aria-current={href === section.path ? 'page' : undefined}><Icon size={19}/>{title}</a>)}</nav>
      <div className="studio-side-bottom"><a href="/admin/edit"><Store size={18}/> View live store</a>
        <button type="button" onClick={signOut} disabled={busy}><LogOut size={18}/> Sign out</button></div>
    </aside>
    <main className="studio-main">
      <header className="studio-head"><h1>{section.title}</h1><a href="/admin/edit"><Pencil size={17}/> Edit storefront</a></header>
      {authError && <p role="alert">{authError}</p>}
      {contentError && <div className="studio-error" role="alert">{contentError} <button onClick={() => void reload()}>Retry</button></div>}
      {!body && !contentError && <p role="status">Loading storefront content…</p>}
      <div className="studio-content e-admin">{body}</div>
    </main>
  </div>;
}
