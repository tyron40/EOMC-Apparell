import { useCallback, useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { carriers, fulfillmentStatuses, isFulfillmentStatus, isSizeOption, statusLabels, trackingMessage, type Fulfillment, type FulfillmentStatus } from './orderFulfillment';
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

type OrderLine = { name: string; slug: string; qty: number; choices: string; sizes?: string[]; unitCents: number };
type Order = {
  id: string;
  number: string;
  createdAt: string;
  contact: Address;
  items: OrderLine[];
  subtotalCents: number;
  fulfillment: Fulfillment;
};

type Filter = 'open' | 'all' | FulfillmentStatus;
const api = '/api/eomc-orders?action=';
const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const dates = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeStyle: 'short' });
const filters: Filter[] = ['open', ...fulfillmentStatuses, 'all'];
const filterLabel = (filter: Filter) => filter === 'open' ? 'Open orders' : filter === 'all' ? 'All orders' : statusLabels[filter];

function lineSizes(line: OrderLine): string[] {
  if (line.sizes?.length) return line.sizes;
  return Array.from(line.choices.matchAll(/(?:^|, )([^:,]+):\s*([^,]+)/g))
    .filter(match => isSizeOption(match[1])).map(match => match[2].trim()).filter(Boolean);
}

function Destination({ contact }: { contact: Address }) {
  return <address>
    <strong>{contact.name}</strong>
    <span>{contact.address}</span>
    {contact.address2 && <span>{contact.address2}</span>}
    <span>{contact.city}, {contact.region} {contact.postal}</span>
    <span>{contact.country === 'US' ? 'United States' : contact.country}</span>
  </address>;
}

function LabelPreview({ order, close }: { order: Order; close: () => void }) {
  const counts = new Map<string, number>();
  for (const line of order.items) {
    const size = lineSizes(line).join(' / ') || 'Size not specified';
    counts.set(size, (counts.get(size) || 0) + line.qty);
  }
  const sizes = [...counts.entries()];
  const labelSizes = sizes.slice(0, 4);
  const packingPages = Array.from({ length: Math.ceil(Math.max(0, sizes.length - 4) / 8) },
    (_, index) => sizes.slice(4 + index * 8, 12 + index * 8));

  return <div className="order-label-panel" role="dialog" aria-label="Shipping address label">
    <div className="order-label-controls">
      <p>Use 4 × 6 inch paper. Purchase and apply carrier postage separately.</p>
      {packingPages.length > 0 && <p>Additional sizes print on separate packing pages.</p>}
      <div className="order-actions">
        <button type="button" onClick={() => window.print()}>Print 4 × 6 label</button>
        <button type="button" onClick={close}>Close</button>
      </div>
    </div>
    <section className="order-label">
      <header><strong>EYES OPEN MOUTHS CLOSED</strong><span>ORDER #{order.number}</span></header>
      <section><h2>SHIP TO</h2><Destination contact={order.contact}/></section>
      <section className="order-label-sizes">
        <h2>QTY × SIZE</h2>
        <ul>{labelSizes.map(([size, qty]) => <li key={size}>{qty} × {size}</li>)}</ul>
        {packingPages.length > 0 && <small>Remaining sizes on packing pages</small>}
      </section>
      <footer>ADDRESS LABEL · POSTAGE REQUIRED</footer>
    </section>
    {packingPages.map((page, index) => <section className="order-label order-label-extension" key={index}>
      <header><strong>PACKING SIZES</strong><span>ORDER #{order.number} · {index + 1} / {packingPages.length}</span></header>
      <section className="order-label-sizes">
        <h2>QTY × SIZE</h2><ul>{page.map(([size, qty]) => <li key={size}>{qty} × {size}</li>)}</ul>
      </section>
      <footer>EYES OPEN MOUTHS CLOSED</footer>
    </section>)}
  </div>;
}

function OrderCard({ order, emailEnabled, disabled, active, onPrint, update }: {
  order: Order; emailEnabled: boolean; disabled: boolean; active: boolean; onPrint: () => void;
  update: (order: Order, action: 'fulfillment' | 'send-tracking', draft?: Fulfillment) => Promise<void>;
}) {
  const { fulfillment } = order;
  const formId = useId();
  const [draft, setDraft] = useState(fulfillment);
  const patch = (value: Partial<Fulfillment>) => setDraft(previous => ({ ...previous, ...value }));
  const trackingReady = Boolean(fulfillment.carrier && fulfillment.trackingNumber);
  const message = trackingMessage(order.number, order.contact.name, fulfillment);
  const mailto = 'mailto:' + encodeURIComponent(order.contact.email).replace(/%40/g, '@') +
    '?subject=' + encodeURIComponent(message.subject) + '&body=' + encodeURIComponent(message.text);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    void update(order, 'fulfillment', draft);
  };

  return <article className="order-card">
    <div className="order-card-title">
      <h2>Order #{order.number}</h2>
      <span className="order-status" data-status={fulfillment.status}>{statusLabels[fulfillment.status]}</span>
    </div>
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
    <div className="order-actions"><button type="button" onClick={onPrint}>Print label</button></div>
    <details className="order-fulfillment">
      <summary>Update fulfillment</summary>
      <form className="order-form" onSubmit={submit}>
        <div className="order-field"><label htmlFor={formId + '-status'}>Status</label><select id={formId + '-status'} value={draft.status} onChange={event => patch({status: event.target.value as FulfillmentStatus})}>
          {fulfillmentStatuses.map(status => <option key={status} value={status}>{statusLabels[status]}</option>)}
        </select></div>
        <div className="order-field"><label htmlFor={formId + '-carrier'}>Carrier</label><select id={formId + '-carrier'} value={draft.carrier} onChange={event => patch({carrier: event.target.value})}>
          <option value="">Select a carrier</option>{carriers.map(carrier => <option key={carrier}>{carrier}</option>)}
        </select></div>
        <div className="order-field"><label htmlFor={formId + '-number'}>Tracking number</label><input id={formId + '-number'} value={draft.trackingNumber} maxLength={100}
          onChange={event => patch({trackingNumber: event.target.value})}/></div>
        <div className="order-field"><label htmlFor={formId + '-url'}>Tracking link (optional)</label><input id={formId + '-url'} type="url" placeholder="https://" maxLength={500} value={draft.trackingUrl}
          onChange={event => patch({trackingUrl: event.target.value})}/></div>
        <button type="submit" disabled={disabled}>{active ? 'Updating…' : 'Save fulfillment'}</button>
      </form>
    </details>
    {trackingReady && <div className="order-tracking">
      <p><strong>{fulfillment.carrier} tracking</strong><br/>
        {fulfillment.trackingUrl ? <a href={fulfillment.trackingUrl} target="_blank" rel="noreferrer">{fulfillment.trackingNumber}</a> : fulfillment.trackingNumber}
      </p>
      <div className="order-actions">
        {emailEnabled && !fulfillment.emailedAt &&
          <button type="button" disabled={disabled} onClick={() => void update(order, 'send-tracking')}>Send tracking email</button>}
        <a className="order-email-draft" href={mailto}>Open tracking email draft</a>
      </div>
      {fulfillment.emailedAt ? <p className="order-meta">Tracking email submitted {dates.format(new Date(fulfillment.emailedAt))}.</p> :
        !emailEnabled && <p className="order-meta">Send the prefilled draft from your email app.</p>}
    </div>}
  </article>;
}

export default function OrderAdmin() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [filter, setFilter] = useState<Filter>(() => {
    const status = new URLSearchParams(window.location.search).get('status');
    return status === 'all' || isFulfillmentStatus(status) ? status : 'open';
  });
  const [counts, setCounts] = useState<Partial<Record<Filter, number>>>({});
  const [emailEnabled, setEmailEnabled] = useState(false);
  const [selected, setSelected] = useState<Order | null>(null);
  const [next, setNext] = useState('');
  const [problem, setProblem] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [updating, setUpdating] = useState('');
  const requestId = useRef(0);

  const load = useCallback(async (state: Filter, after = '') => {
    const id = ++requestId.current;
    setBusy(true);
    setProblem('');
    try {
      const query = new URLSearchParams({ status: state });
      if (after) query.set('after', after);
      const response = await fetch(api + 'orders&' + query);
      const result = await response.json();
      if (id !== requestId.current) return;
      if (!response.ok) throw new Error(result.error);
      setOrders(previous => after ? [...new Map([...previous, ...result.orders].map(order => [order.id, order])).values()] : result.orders);
      const total = fulfillmentStatuses.reduce((sum, key) => sum + Number(result.counts[key] || 0), 0);
      setCounts({ ...result.counts, open: result.openCount, all: total });
      setEmailEnabled(result.emailEnabled);
      setNext(result.next || '');
    } catch (error) {
      if (id === requestId.current) setProblem(error instanceof Error ? error.message : 'Could not load orders.');
    } finally { if (id === requestId.current) setBusy(false); }
  }, []);

  useEffect(() => { void load(filter); }, [filter, load]);

  async function update(order: Order, action: 'fulfillment' | 'send-tracking', draft?: Fulfillment) {
    setUpdating(order.id);
    setProblem('');
    setNotice('');
    try {
      const response = await fetch(api + action, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...draft, id: order.id, version: order.fulfillment.version }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      setNotice(action === 'send-tracking' ? 'Tracking email submitted for order #' + order.number + '.' :
        'Order #' + order.number + ' saved as ' + statusLabels[(result.fulfillment as Fulfillment).status] + '.');
      await load(filter);
    } catch (error) { setProblem(error instanceof Error ? error.message : 'Could not update order.'); }
    finally { setUpdating(''); }
  }

  return <section className="order-admin">
    <div className="order-toolbar">
      <div><strong>{counts.open ?? '—'} open {counts.open === 1 ? 'order' : 'orders'}</strong><p>Review, pack and ship customer orders.</p></div>
      <button type="button" onClick={() => void load(filter)} disabled={busy || !!updating}>Refresh orders</button>
    </div>
    <div className="order-filters" aria-label="Filter orders">
      {filters.map(value => <button key={value} type="button" aria-pressed={filter === value}
        disabled={!!updating} onClick={() => { if (filter === value) return; setOrders([]); setNext(''); setNotice(''); setFilter(value); }}>
        {filterLabel(value)}{counts[value] != null && <span>{counts[value]}</span>}
      </button>)}
    </div>
    {problem && <p role="alert" className="order-error">{problem}</p>}
    {notice && <p role="status" className="order-notice">{notice}</p>}
    {orders.length === 0 && !problem && <p role="status">{busy ? 'Loading orders…' : 'No orders in this view.'}</p>}
    {orders.length > 0 && <div className="order-grid">
      {orders.map(order => <OrderCard key={order.id + ':' + order.fulfillment.version} order={order} emailEnabled={emailEnabled}
        active={updating === order.id} disabled={busy || !!updating} update={update} onPrint={() => setSelected(order)}/>)}
    </div>}
    {next && <button type="button" onClick={() => void load(filter, next)} disabled={busy || !!updating}>Load older orders</button>}
    {selected && <LabelPreview order={selected} close={() => setSelected(null)}/>}
  </section>;
}
