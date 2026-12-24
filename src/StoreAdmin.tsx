import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { supabase, supabaseConfigured } from './lib/supabase';
import { blankContact, imageUrl, type Contact, type PageContent, type StoreProduct } from './storefrontContent';
import { collections } from './wixReplicaData';
import { homepageDefaults } from './WixReplica';
import ProductSpin, { MIN_TURNTABLE_FRAMES } from './ProductSpin';
import SpinConverter from './SpinConverter';
import './StoreAdmin.css';

type CatalogRow = { slug: string; data: StoreProduct; published: boolean };
type OrderItem = { slug?: string; name: string; qty: number; unit_cents: number; choices?: string };
type Order = {
  id: string;
  created_at: string;
  customer: Contact;
  items: OrderItem[];
  total_cents: number;
  payment_status: string;
  payment_reference: string;
  fulfillment: string;
  carrier: string;
  tracking: string;
  label_url: string;
  notes: string;
};
const formatMoney = (cents: number) => '$' + (cents / 100).toFixed(2);
const lines = (value: string) => value.split('\n').map(line => line.trim()).filter(Boolean);
const orderNumber = (id: string) => id.slice(0, 8).toUpperCase();
const labelFields = [
  ['name', 'Name'], ['email', 'Email'], ['phone', 'Phone'], ['address', 'Street address'],
  ['address2', 'Apartment / suite'], ['city', 'City'], ['region', 'State / region'], ['postal', 'ZIP / postal code'], ['country', 'Country'],
] as const;
const fixedPages = [
  ['/', 'Homepage'], ['/category/all-products', 'Product catalog'], ['/cart-page', 'Shopping cart'],
  ['/checkout', 'Checkout'], ['/login', 'Customer sign-in'], ['/register', 'Customer registration'],
  ['/my-account', 'My Account'], ['/my-orders', 'My Orders'], ['/my-addresses', 'My Addresses'], ['/my-wallet', 'My Wallet'],
  ...Object.entries(collections).map(([path, collection]) => ['/' + path, collection.title]),
];
function Field({ name, children }: { name: string; children: ReactNode }) {
  return <label className="e-admin-field"><span>{name}</span>{children}</label>;
}
function Feedback({ children }: { children: ReactNode }) {
  return children ? <p className="e-admin-feedback" role="status">{children}</p> : null;
}
async function uploadMedia(files: FileList | null, append: (urls: string[]) => void, sortByFilename: boolean) {
  if (!files?.length) return;
  const urls: string[] = [];
  const orderedFiles = Array.from(files);
  if (sortByFilename) orderedFiles.sort((first, second) => first.name.localeCompare(second.name, undefined, { numeric: true }));
  for (const file of orderedFiles) {
    const extension = file.name.split('.').at(-1)?.toLowerCase() || '';
    if (!['jpg', 'jpeg', 'png', 'webp', 'avif', 'mp4', 'glb'].includes(extension)) throw new Error('Choose an image, MP4 or GLB file.');
    const path = crypto.randomUUID() + '.' + extension;
    const { error } = await supabase.storage.from('eomc-media').upload(path, file, {
      contentType: extension === 'glb' ? 'model/gltf-binary' : undefined,
      cacheControl: '31536000',
    });
    if (error) throw error;
    urls.push(supabase.storage.from('eomc-media').getPublicUrl(path).data.publicUrl);
  }
  append(urls);
}
function Upload({ onUploaded, multiple = false, sortByFilename = false, accept = 'image/jpeg,image/png,image/webp,image/avif' }: {
  onUploaded: (urls: string[]) => void; multiple?: boolean; sortByFilename?: boolean; accept?: string;
}) {
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  return <div className="e-admin-upload"><input aria-label="Upload media" type="file" accept={accept} multiple={multiple} disabled={busy}
    onChange={async event => {
      const input = event.currentTarget;
      setBusy(true); setMessage('');
      try { await uploadMedia(input.files, onUploaded, sortByFilename); setMessage('Uploaded. Save your changes to publish.'); }
      catch (error) { setMessage(error instanceof Error ? error.message : String((error as {message?: string}).message || error)); }
      finally { input.value = ''; setBusy(false); }
    }} /><Feedback>{busy ? 'Uploading…' : message}</Feedback></div>;
}
function MediaList({ name, values, onChange, sortByFilename = false }: { name: string; values: string[]; onChange: (items: string[]) => void; sortByFilename?: boolean }) {
  return <div>
    <Field name={name}><textarea value={values.join('\n')} rows={4} onChange={event => onChange(event.target.value.split('\n'))} /></Field>
    <Upload multiple sortByFilename={sortByFilename} onUploaded={urls => onChange([...values.filter(Boolean), ...urls])} />
    <div className="e-admin-thumbs">{values.filter(Boolean).slice(0, 12).map((value, index) => <img key={index} src={imageUrl(value)} alt={name + ' ' + (index + 1)} />)}</div>
  </div>;
}
const newProduct = (): StoreProduct => ({ id: crypto.randomUUID(), s: '', n: '', p: '0.00', a: 'IN_STOCK', d: '', i: [], o: [], frames: [], model: '' });
function ProductEditor({ rows, reload }: { rows: CatalogRow[]; reload: () => Promise<void> }) {
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<string|null>(null);
  const [product, setProduct] = useState<StoreProduct>(newProduct);
  const [published, setPublished] = useState(true);
  const [options, setOptions] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const uploadedFrames = useRef(new WeakMap<Blob, string>());
  const publishSpin = async (frames: Blob[], progress: (message: string) => void) => {
    if (!selected) throw new Error('Save the product before syncing a spin.');
    const slug = selected;
    setBusy(true);
    try {
      const current = await supabase.from('eomc_catalog').select('data,updated_at').eq('slug', slug).single();
      if (current.error) throw new Error(current.error.message);
      const urls: string[] = [];
      const bucket = supabase.storage.from('eomc-media');
      for (const [index, frame] of frames.entries()) {
        progress('Uploading frame ' + (index + 1) + ' of ' + frames.length + '…');
        const cached = uploadedFrames.current.get(frame);
        if (cached) {
          urls.push(cached);
          continue;
        }
        const path = 'turntable/' + slug + '/' + crypto.randomUUID() + '.jpg';
        const { error } = await bucket.upload(path, frame, { contentType: 'image/jpeg', cacheControl: '31536000' });
        if (error) throw new Error(error.message);
        const url = bucket.getPublicUrl(path).data.publicUrl;
        uploadedFrames.current.set(frame, url);
        urls.push(url);
      }
      progress('Syncing the spin to the product…');
      const data = { ...current.data.data, frames: urls };
      const result = await supabase.from('eomc_catalog').update({ data, updated_at: new Date().toISOString() })
        .eq('slug', slug).eq('updated_at', current.data.updated_at).select('slug').maybeSingle();
      if (result.error) throw new Error(result.error.message);
      if (!result.data) throw new Error('The product changed during upload. Sync again to apply the spin to its latest version.');
      setProduct(previous => previous.s === slug ? { ...previous, frames: urls } : previous);
      await reload();
    } finally {
      setBusy(false);
    }
  };
  const edit = (row?: CatalogRow) => {
    setSelected(row?.slug || null); setProduct(row?.data || newProduct()); setPublished(row?.published ?? true);
    setOptions(row?.data.o.map(option => option.n + ': ' + option.c.join(', ')).join('\n') || ''); setMessage('');
  };
  const patch = (data: Partial<StoreProduct>) => setProduct(previous => ({ ...previous, ...data }));
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const slug = selected || product.s.trim().toLowerCase();
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) { setMessage('Use a URL slug like black-hoodie.'); return; }
    if (!selected && rows.some(row => row.slug === slug)) { setMessage('That product slug is already in use.'); return; }
    const images = product.i.map(value => value.trim()).filter(Boolean);
    const frames = (product.frames || []).map(value => value.trim()).filter(Boolean);
    if (frames.length && (frames.length < MIN_TURNTABLE_FRAMES || new Set(frames).size !== frames.length)) {
      setMessage('Upload at least ' + MIN_TURNTABLE_FRAMES + ' distinct turntable frames covering a full circle.');
      return;
    }
    const model = product.model?.trim() || '';
    if (!product.n.trim() || !images.length || images.some(value => !imageUrl(value)) || frames.some(value => !imageUrl(value)) || (model && !model.startsWith('https://'))) {
      setMessage('Enter a name and valid image URLs or upload your files.'); return;
    }
    const price = Number(product.p);
    if (!Number.isFinite(price) || price < 0 || price > 100000) { setMessage('Enter a valid price.'); return; }
    const parsedOptions = lines(options).map(line => {
      const [name, ...values] = line.split(':');
      return { n: name.trim(), c: values.join(':').split(',').map(value => value.trim()).filter(Boolean) };
    }).filter(option => option.n && option.c.length);
    const data = { ...product, s: slug, n: product.n.trim(), p: price.toFixed(2), i: images, o: parsedOptions, frames, model };
    setBusy(true); setMessage('');
    const row = { slug, data, published, updated_at: new Date().toISOString() };
    const result = selected
      ? await supabase.from('eomc_catalog').update(row).eq('slug', selected).select('slug').single()
      : await supabase.from('eomc_catalog').insert(row).select('slug').single();
    if (result.error) setMessage(result.error.message);
    else { setSelected(slug); setProduct(data); await reload(); setMessage(published ? 'Product published.' : 'Product saved as hidden.'); }
    setBusy(false);
  };
  return <div className="e-admin-split">
    <aside><button type="button" disabled={busy} onClick={() => edit()}>New product</button>
      <Field name="Search products"><input value={query} onChange={event => setQuery(event.target.value)} /></Field>
      <div className="e-admin-list">{rows.filter(row => row.data.n.toLowerCase().includes(query.toLowerCase())).map(row =>
        <button type="button" key={row.slug} aria-pressed={selected === row.slug} disabled={busy} onClick={() => edit(row)}>
          {row.data.n}{row.published ? '' : ' (hidden)'}
        </button>)}</div>
    </aside>
    <form className="e-admin-card" onSubmit={submit}>
      <h2>{selected ? 'Edit product' : 'New product'}</h2>
      <div className="e-admin-grid">
        <Field name="Product name"><input required value={product.n} onChange={event => patch({ n: event.target.value })} /></Field>
        <Field name="URL slug"><input required value={product.s} readOnly={Boolean(selected)} onChange={event => patch({ s: event.target.value })} /></Field>
        <Field name="Price (USD)"><input required type="number" min="0" max="100000" step="0.01" value={product.p} onChange={event => patch({ p: event.target.value })} /></Field>
        <Field name="Availability"><select value={product.a} onChange={event => patch({ a: event.target.value })}>
          <option value="IN_STOCK">In stock</option><option value="OUT_OF_STOCK">Out of stock</option><option value="PARTIALLY_OUT_OF_STOCK">Limited availability</option>
        </select></Field>
      </div>
      <Field name="Description"><textarea value={product.d} onChange={event => patch({ d: event.target.value })} rows={4} /></Field>
      <Field name="Options, one per line (Size: S, M, L)"><textarea value={options} onChange={event => setOptions(event.target.value)} rows={3} /></Field>
      <MediaList name="Product photos, one URL per line" values={product.i} onChange={i => patch({ i })} />
      <h3>Physical turntable / ghost mannequin</h3>
      <p>Mount the garment on a ghost mannequin centered on a turntable. Lock the camera and lighting, then shoot 24 evenly spaced photos at 15° intervals, starting from the front. Keep the garment centered and omit the duplicate 360° frame.</p>
      <p>Mask the mannequin consistently before upload. Name the frames 01, 02, 03 and so on in clockwise order. The uploader sorts each batch by filename. Upload a full circle of at least {MIN_TURNTABLE_FRAMES} frames.</p>
      <SpinConverter key={selected || 'new'} publish={selected ? publishSpin : undefined} productName={rows.find(row => row.slug === selected)?.data.n} published={rows.find(row => row.slug === selected)?.published} />
      <details><summary>Enter existing frame URLs</summary>
        <MediaList sortByFilename name="Turntable photos in clockwise order" values={product.frames || []} onChange={frames => patch({ frames })} />
      </details>
      <h3>Optional 3D model</h3>
      <Field name="3D model URL (.glb)"><input type="url" value={product.model || ''} onChange={event => patch({ model: event.target.value })} /></Field>
      <Upload accept=".glb,model/gltf-binary" onUploaded={urls => patch({ model: urls[0] })} />
      <ProductSpin key={product.model + (product.frames || []).join('|')} product={product} />
      <label><input type="checkbox" checked={published} onChange={event => setPublished(event.target.checked)} /> Show on storefront</label>
      <button disabled={busy} type="submit">{busy ? 'Saving…' : 'Save product'}</button>
      <Feedback>{message}</Feedback>
    </form>
  </div>;
}
function AddressFields({ value, change, email = true }: { value: Contact; change: (value: Contact) => void; email?: boolean }) {
  return <div className="e-admin-grid">{labelFields.filter(([key]) => email || key !== 'email').map(([key, label]) =>
    <Field key={key} name={label}><input value={value[key] || ''} type={key === 'email' ? 'email' : 'text'}
      required={!['address2', 'phone', 'email'].includes(key)} maxLength={170}
      onChange={event => change({ ...value, [key]: event.target.value })} /></Field>)}</div>;
}
function PagesEditor({ pages, rows, reload }: { pages: Record<string, PageContent>; rows: CatalogRow[]; reload: () => Promise<void> }) {
  const [path, setPath] = useState('/');
  const [customPath, setCustomPath] = useState('');
  const [draft, setDraft] = useState<PageContent>(pages['/'] || {});
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const paths = [...fixedPages, ...Object.keys(pages).filter(key => key.startsWith('/pages/')).map(key => [key, pages[key].title || key]), ['/settings/shipping', 'Shipping return address']];
  const edit = (key: string) => { setPath(key); setDraft(pages[key] || {}); setMessage(''); };
  const patch = (data: Partial<PageContent>) => setDraft(previous => ({ ...previous, ...data }));
  const group = collections[path.slice(1)];
  const included = draft.products ?? group?.rows.map(row => row.slug) ?? [];
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const slug = customPath.trim().toLowerCase();
    if (path === 'new' && !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) { setMessage('Enter a slug like about-us.'); return; }
    const key = path === 'new' ? '/pages/' + slug : path;
    if (path === 'new' && pages[key]) { setMessage('That page slug is already in use.'); return; }
    if (draft.image && !imageUrl(draft.image)) { setMessage('Use an HTTPS image URL or upload an image.'); return; }
    const data = { ...draft, media: draft.media ? Object.fromEntries(Object.entries(draft.media).map(([name, entries]) => [name, entries.map(value => value.trim()).filter(Boolean)])) : undefined };
    setBusy(true);
    const result = await supabase.from('eomc_pages').upsert({ path: key, data, updated_at: new Date().toISOString() }).select('path').single();
    if (result.error) setMessage(result.error.message);
    else { setPath(key); setDraft(data); await reload(); setMessage('Changes published.'); }
    setBusy(false);
  };
  return <div className="e-admin-split">
    <aside><button onClick={() => edit('new')}>New page</button>
      <div className="e-admin-list">{paths.map(([key, name]) => <button key={key} aria-pressed={path === key} onClick={() => edit(key)}>{name}</button>)}</div>
    </aside>
    <form className="e-admin-card" onSubmit={submit}>
      <h2>{paths.find(([key]) => key === path)?.[1] || 'New page'}</h2>
      {path === '/settings/shipping' ? <AddressFields email={false} value={draft.sender || blankContact} change={sender => patch({ sender })} /> : <>
        {path === 'new' && <Field name="URL slug"><input required value={customPath} onChange={event => setCustomPath(event.target.value)} /></Field>}
        <Field name="Page heading"><input value={draft.title || ''} onChange={event => patch({ title: event.target.value })} /></Field>
        <Field name="Page text"><textarea rows={5} value={draft.text || ''} onChange={event => patch({ text: event.target.value })} /></Field>
        <Field name="Page banner image"><input value={draft.image || ''} onChange={event => patch({ image: event.target.value })} /></Field>
        <Upload onUploaded={urls => patch({ image: urls[0] })} />
        {(path === 'new' || path.startsWith('/pages/')) && <label><input type="checkbox" checked={!!draft.nav} onChange={event => patch({ nav: event.target.checked })} /> Add to site menu</label>}
        {path === '/checkout' && <label><input type="checkbox" checked={!!draft.acceptOrders} onChange={event => patch({ acceptOrders: event.target.checked })} /> Accept unpaid order requests on this site</label>}
        {path === '/' && <>
          {Object.entries(homepageDefaults.sections).map(([name, fallback]) =>
            <Field key={name} name={name}><input value={draft.sections?.[name] ?? fallback} onChange={event => patch({ sections: { ...draft.sections, [name]: event.target.value } })} /></Field>)}
          {Object.entries(homepageDefaults.media).map(([name, fallback]) =>
            <MediaList key={name} name={name} values={draft.media?.[name] ?? fallback} onChange={values => patch({ media: { ...draft.media, [name]: values } })} />)}
        </>}
        {group && <fieldset><legend>Products in this collection</legend>
          <div className="e-admin-list">{rows.map(row => <label key={row.slug}>
            <input type="checkbox" checked={included.includes(row.slug)}
              onChange={event => patch({ products: event.target.checked ? [...included, row.slug] : included.filter(slug => slug !== row.slug) })} />
            {' '}{row.data.n}
          </label>)}</div>
        </fieldset>}
      </>}
      <button type="submit" disabled={busy}>{busy ? 'Saving…' : 'Publish changes'}</button>
      <Feedback>{message}</Feedback>
    </form>
  </div>;
}

function PrintLabel({ order, sender, close }: { order: Order; sender?: Contact; close: () => void }) {
  const address = (contact: Contact) => <>
    <strong>{contact.name}</strong><div>{contact.address}</div>{contact.address2 && <div>{contact.address2}</div>}
    <div>{contact.city}, {contact.region} {contact.postal}</div><div>{contact.country}</div>
  </>;
  return <div className="e-admin-modal" role="dialog" aria-modal="true" aria-label="Shipping label">
    <div className="e-admin-print-controls"><button onClick={close}>Close</button><button onClick={() => window.print()}>Print 4 × 6 label</button></div>
    <article className="e-admin-label">
      {sender?.address && <section><small>FROM</small>{address(sender)}</section>}
      <section className="e-admin-label-destination"><small>SHIP TO</small>{address(order.customer)}</section>
      <footer><strong>Order {orderNumber(order.id)}</strong>
        {order.tracking && <div>{order.carrier} · {order.tracking}</div>}
        <small>ADDRESS LABEL · POSTAGE REQUIRED</small>
      </footer>
    </article>
  </div>;
}
function OrderEditor({ existing, rows, sender, reload, onSaved }: {
  existing?: Order; rows: CatalogRow[]; sender?: Contact; reload: () => Promise<void>; onSaved: (order: Order) => void;
}) {
  const [customer, setCustomer] = useState<Contact>(existing?.customer || { ...blankContact });
  const [items, setItems] = useState<OrderItem[]>(existing?.items || []);
  const [product, setProduct] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [payment, setPayment] = useState(existing?.payment_status || 'unpaid');
  const [reference, setReference] = useState(existing?.payment_reference || '');
  const [fulfillment, setFulfillment] = useState(existing?.fulfillment || 'new');
  const [carrier, setCarrier] = useState(existing?.carrier || '');
  const [tracking, setTracking] = useState(existing?.tracking || '');
  const [labelUrl, setLabelUrl] = useState(existing?.label_url || '');
  const [notes, setNotes] = useState(existing?.notes || '');
  const [total, setTotal] = useState(existing ? (existing.total_cents / 100).toFixed(2) : '');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [label, setLabel] = useState(false);
  const subtotal = items.reduce((sum, item) => sum + item.unit_cents * item.qty, 0);
  const add = () => {
    const selected = rows.find(row => row.slug === product)?.data;
    if (!selected || !Number.isInteger(quantity) || quantity < 1 || quantity > 99) return;
    setItems(previous => [...previous, { slug: selected.s, name: selected.n, qty: quantity, unit_cents: Math.round(Number(selected.p) * 100) }]);
  };
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!items.length || !customer.email?.trim()) { setMessage('Add at least one item and enter the customer email.'); return; }
    const cents = total.trim() ? Math.round(Number(total) * 100) : subtotal;
    if (!Number.isInteger(cents) || cents < 0 || cents > 100000000) { setMessage('Enter a valid order total.'); return; }
    if (labelUrl && !labelUrl.startsWith('https://')) { setMessage('Use an HTTPS link to the prepaid carrier label.'); return; }
    setBusy(true);
    const data = {
      customer, items, total_cents: cents, payment_status: payment, payment_reference: reference,
      fulfillment, carrier, tracking, label_url: labelUrl, notes,
    };
    const request = existing ? supabase.from('eomc_orders').update(data).eq('id', existing.id) : supabase.from('eomc_orders').insert(data);
    const result = await request.select().single();
    if (result.error) setMessage(result.error.message);
    else { await reload(); onSaved(result.data as Order); setMessage('Order saved.'); }
    setBusy(false);
  };
  return <form className="e-admin-card" onSubmit={submit}>
    <h2>{existing ? 'Order ' + orderNumber(existing.id) : 'New purchase'}</h2>
    <h3>Customer and shipping address</h3>
    <AddressFields value={customer} change={setCustomer} />
    <h3>Purchased items</h3>
    <div className="e-admin-item-add">
      <Field name="Product"><select value={product} onChange={event => setProduct(event.target.value)}><option value="">Select product</option>
        {rows.map(row => <option key={row.slug} value={row.slug}>{row.data.n}</option>)}
      </select></Field>
      <Field name="Quantity"><input type="number" min="1" max="99" value={quantity} onChange={event => setQuantity(Number(event.target.value))} /></Field>
      <button type="button" disabled={!product} onClick={add}>Add item</button>
    </div>
    {items.map((item, index) => <div className="e-admin-order-item" key={index}>
      <span>{item.qty} × {item.name} {item.choices && '(' + item.choices + ')'} · {formatMoney(item.unit_cents * item.qty)}</span>
      <button type="button" onClick={() => setItems(previous => previous.filter((_, i) => i !== index))}>Remove</button>
    </div>)}
    <p>Item subtotal {formatMoney(subtotal)}</p>
    <div className="e-admin-grid">
      <Field name="Order total override (USD)"><input type="number" min="0" step="0.01" value={total} placeholder={(subtotal / 100).toFixed(2)} onChange={event => setTotal(event.target.value)} /></Field>
      <Field name="Payment status"><select value={payment} onChange={event => setPayment(event.target.value)}><option value="unpaid">Unpaid</option><option value="paid">Paid</option><option value="refunded">Refunded</option></select></Field>
      <Field name="Payment reference"><input value={reference} onChange={event => setReference(event.target.value)} placeholder="Receipt or payment ID" /></Field>
      <Field name="Fulfillment"><select value={fulfillment} onChange={event => setFulfillment(event.target.value)}>{['new','processing','shipped','delivered','cancelled'].map(value => <option key={value}>{value}</option>)}</select></Field>
      <Field name="Carrier"><input value={carrier} onChange={event => setCarrier(event.target.value)} /></Field>
      <Field name="Tracking number"><input value={tracking} onChange={event => setTracking(event.target.value)} /></Field>
      <Field name="Prepaid carrier label URL"><input type="url" value={labelUrl} onChange={event => setLabelUrl(event.target.value)} /></Field>
    </div>
    <Field name="Internal notes"><textarea value={notes} onChange={event => setNotes(event.target.value)} /></Field>
    <div className="e-admin-actions">
      <button disabled={busy} type="submit">{busy ? 'Saving…' : 'Save order'}</button>
      {existing && <button type="button" onClick={() => setLabel(true)}>Print address label</button>}
      {existing?.label_url.startsWith('https://') && <a href={existing.label_url} target="_blank" rel="noreferrer">Open prepaid label</a>}
    </div>
    <Feedback>{message}</Feedback>
    {existing && label && <PrintLabel order={existing} sender={sender} close={() => setLabel(false)} />}
  </form>;
}
function OrdersEditor({ orders, rows, sender, reload }: { orders: Order[]; rows: CatalogRow[]; sender?: Contact; reload: () => Promise<void> }) {
  const [selected, setSelected] = useState<string|null>(null);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('');
  const existing = orders.find(order => order.id === selected);
  return <div className="e-admin-split">
    <aside>
      <button onClick={() => setSelected(null)}>New purchase</button>
      <Field name="Find an order"><input value={query} onChange={event => setQuery(event.target.value)} placeholder="Name, email or order number" /></Field>
      <Field name="Payment filter"><select value={filter} onChange={event => setFilter(event.target.value)}><option value="">All payments</option><option value="unpaid">Unpaid</option><option value="paid">Paid</option><option value="refunded">Refunded</option></select></Field>
      <div className="e-admin-list">{orders.filter(order => (!filter || order.payment_status === filter) &&
        [order.id, order.customer.name, order.customer.email].some(value => value?.toLowerCase().includes(query.toLowerCase()))).map(order =>
        <button key={order.id} aria-pressed={selected === order.id} onClick={() => setSelected(order.id)}>
          <strong>{order.customer.name}</strong><small>{orderNumber(order.id)} · {formatMoney(order.total_cents)} · {order.payment_status}</small>
        </button>)}</div>
    </aside>
    <OrderEditor key={existing?.id || 'new'} existing={existing} rows={rows} sender={sender} reload={reload} onSaved={order => setSelected(order.id)} />
  </div>;
}
export function LocalSpinConverter() {
  return <div className="e-admin"><header><a href="/admin">Store admin</a><span>360° converter</span></header>
    <main><div className="e-admin-card"><h1>Prepare a product spin</h1>
      <p>Convert and preview your own capture here. Files stay on your device. Sign in to store admin and select a product when you’re ready to sync.</p>
      <SpinConverter />
    </div></main>
  </div>;
}
export default function StoreAdmin() {
  const [tab, setTab] = useState<'products' | 'pages' | 'orders'>('products');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [allowed, setAllowed] = useState(false);
  const [busy, setBusy] = useState(true);
  const [message, setMessage] = useState('');
  const [rows, setRows] = useState<CatalogRow[]>([]);
  const [pages, setPages] = useState<Record<string, PageContent>>({});
  const [orders, setOrders] = useState<Order[]>([]);
  const [ready, setReady] = useState(false);
  const reload = async () => {
    const [catalog, content, purchases] = await Promise.all([
      supabase.from('eomc_catalog').select('slug,data,published').order('slug'),
      supabase.from('eomc_pages').select('path,data'),
      supabase.from('eomc_orders').select('*').order('created_at', { ascending: false }).limit(500),
    ]);
    const error = catalog.error || content.error || purchases.error;
    if (error) { setMessage(error.message); return; }
    setRows(catalog.data || []);
    setPages(Object.fromEntries((content.data || []).map(row => [row.path, row.data])));
    setOrders(purchases.data || []);
    setReady(true);
  };
  const checkAdmin = async () => {
    if (!supabaseConfigured) { setBusy(false); setMessage('The store database is not connected.'); return; }
    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user) { setBusy(false); return; }
    const roles = await supabase.from('eomc_admins').select('user_id').eq('user_id', data.user.id).maybeSingle();
    setAllowed(Boolean(roles.data));
    if (roles.error) setMessage('Admin access could not be verified. ' + roles.error.message);
    else if (!roles.data) setMessage('This account has not been granted store admin access.');
    else await reload();
    setBusy(false);
  };
  useEffect(() => { void checkAdmin(); }, []);
  const signIn = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true); setMessage('');
    try {
      const result = await supabase.auth.signInWithPassword({ email: email.trim(), password });
      if (result.error) setMessage(result.error.message);
      else await checkAdmin();
    } catch { setMessage('The store could not reach its sign-in database.'); }
    finally { setPassword(''); setBusy(false); }
  };
  return <div className="e-admin">
    <header><a href="/">Eyes Open Mouths Closed</a><span>Store admin</span><a href="/admin/orders">Order inbox</a>
      {allowed && <button onClick={async () => { await supabase.auth.signOut(); setAllowed(false); setReady(false); setRows([]); setPages({}); setOrders([]); }}>Sign out</button>}
    </header>
    {!allowed ? <main className="e-admin-signin"><form className="e-admin-card" onSubmit={signIn}>
      <h1>Admin sign in</h1>
      <a href="/admin/360-converter">Open local 360° converter</a>
      <Field name="Email"><input required type="email" autoComplete="username" value={email} onChange={event => setEmail(event.target.value)} /></Field>
      <Field name="Password"><input required type="password" autoComplete="current-password" value={password} onChange={event => setPassword(event.target.value)} /></Field>
      <button disabled={busy || !supabaseConfigured}>{busy ? 'Checking…' : 'Sign in'}</button>
      <Feedback>{message}</Feedback>
    </form></main> :
      <main><nav aria-label="Store admin sections">{(['products', 'pages', 'orders'] as const).map(section =>
        <button key={section} aria-pressed={tab === section} onClick={() => setTab(section)}>{section === 'orders' ? 'Orders & payments' : section === 'products' ? 'Products & media' : 'Pages'}</button>
      )}</nav>
      <Feedback>{message}</Feedback>
      {ready && (tab === 'products' ? <ProductEditor rows={rows} reload={reload} /> :
        tab === 'pages' ? <PagesEditor rows={rows} pages={pages} reload={reload} /> :
        <OrdersEditor orders={orders} rows={rows} sender={pages['/settings/shipping']?.sender} reload={reload} />)}
      </main>}
  </div>;
}

