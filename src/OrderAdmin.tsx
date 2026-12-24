import { useCallback, useEffect, useState, type FormEvent } from 'react';
import './OrderAdmin.css';

type Address = {
  name: string;
  email: string;
  phone: string;
  address: string;
  address2: string;
  city: string;
  region: string;
  postal: string;
  country: string;
};

type Order = {
  id: string;
  number: string;
  createdAt: string;
  contact: Address;
  items: { name: string; slug: string; qty: number; choices: string; unitCents: number }[];
  subtotalCents: number;
};

const api = '/api/eomc-orders?action=';
const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const dates = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeStyle: 'short' });

function Destination({ contact }: { contact: Address }) {
  return <address>
    <strong>{contact.name}</strong>
    <span>{contact.address}</span>
    {contact.address2 && <span>{contact.address2}</span>}
    <span>{contact.city}, {contact.region} {contact.postal}</span>
    <span>{contact.country === 'US' ? 'United States' : contact.country}</span>
  </address>;
}

export default function OrderAdmin() {
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const [orders, setOrders] = useState<Order[]>([]);
  const [selected, setSelected] = useState<Order | null>(null);
  const [next, setNext] = useState('');
  const [key, setKey] = useState('');
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async (after = '') => {
    setBusy(true);
    setProblem('');
    try {
      const response = await fetch(api + 'orders' + (after ? '&after=' + encodeURIComponent(after) : ''));
      if (response.status === 401) {
        setSignedIn(false);
        setOrders([]);
        setSelected(null);
        return;
      }
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      setSignedIn(true);
      setOrders(previous => after ? [...previous, ...result.orders] : result.orders);
      setNext(result.next || '');
    } catch (error) {
      setProblem(error instanceof Error ? error.message : 'Could not load orders.');
    } finally { setBusy(false); }
  }, []);

  useEffect(() => { document.title = 'Order Inbox | EOMC'; void load(); }, [load]);

  async function signIn(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setProblem('');
    try {
      const response = await fetch(api + 'login', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ key }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      setKey('');
      await load();
    } catch (error) {
      setProblem(error instanceof Error ? error.message : 'Could not sign in.');
    } finally { setBusy(false); }
  }

  async function signOut() {
    setBusy(true);
    setProblem('');
    try {
      const response = await fetch(api + 'logout', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}',
      });
      if (!response.ok) throw new Error();
      setSignedIn(false);
      setSelected(null);
      setOrders([]);
      setNext('');
    } catch {
      setProblem('Could not sign out. Please try again.');
    } finally { setBusy(false); }
  }

  return <main className="order-admin">
    <header className="order-toolbar">
      <div><a href="/">Eyes Open Mouths Closed</a><h1>Order inbox</h1></div>
      <div className="order-actions">
        <a href="/admin/catalog">Store editor</a>
        <a href="/admin/360-converter">360° converter</a>
        {signedIn && <>
          <button type="button" onClick={() => void load()} disabled={busy}>Refresh</button>
          <button type="button" onClick={signOut} disabled={busy}>Sign out</button>
        </>}
      </div>
    </header>
    {problem && <p role="alert" className="order-error">{problem}</p>}
    {signedIn === null && (problem
      ? <button type="button" onClick={() => void load()} disabled={busy}>Try again</button>
      : <p role="status">Checking admin access…</p>)}
    {signedIn === false && <form className="order-login" onSubmit={signIn}>
      <label htmlFor="orders-key">Admin access code</label>
      <input id="orders-key" type="password" autoComplete="current-password" required
        value={key} maxLength={128} onChange={event => setKey(event.target.value)}/>
      <button type="submit" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
    </form>}
    {signedIn && <>
      {orders.length === 0 && <p role="status">{busy ? 'Loading orders…' : 'New checkout orders will appear here.'}</p>}
      {orders.length > 0 && <div className="order-grid">
        {orders.map(order => <article className="order-card" key={order.id}>
          <h2>Order #{order.number}</h2>
          <p className="order-meta"><time dateTime={order.createdAt}>{dates.format(new Date(order.createdAt))}</time> · Payment pending</p>
          <h3>Ship to</h3>
          <Destination contact={order.contact}/>
          <p className="order-contact">
            <a href={'mailto:' + order.contact.email}>{order.contact.email}</a>
            {order.contact.phone && <span>{order.contact.phone}</span>}
          </p>
          <h3>Items</h3>
          <ul>{order.items.map((line, index) => <li key={line.slug + index}>
            <strong>{line.qty} × {line.name}</strong>
            {line.choices && <span>{line.choices}</span>}
            <span>{usd.format(line.unitCents * line.qty / 100)}</span>
          </li>)}</ul>
          <p>Merchandise subtotal <strong>{usd.format(order.subtotalCents / 100)}</strong></p>
          <button type="button" onClick={() => setSelected(order)}>Print label</button>
        </article>)}
      </div>}
      {next && <button type="button" onClick={() => void load(next)} disabled={busy}>Load older orders</button>}
    </>}
    {signedIn && selected && <div className="order-label-panel" role="dialog" aria-label="Shipping address label">
      <div className="order-label-controls">
        <p>Use 4 × 6 inch paper. Purchase and apply carrier postage separately.</p>
        <div className="order-actions">
          <button type="button" onClick={() => window.print()}>Print 4 × 6 label</button>
          <button type="button" onClick={() => setSelected(null)}>Close</button>
        </div>
      </div>
      <section className="order-label">
        <header><strong>EYES OPEN MOUTHS CLOSED</strong><span>ORDER #{selected.number}</span></header>
        <section><h2>SHIP TO</h2><Destination contact={selected.contact}/></section>
        <footer>ADDRESS LABEL · POSTAGE REQUIRED</footer>
      </section>
    </div>}
  </main>;
}
