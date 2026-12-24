import { useRef, useState, type FormEvent, type ReactNode } from 'react';
import { saveContent, uploadContent } from './contentClient';
import { imageUrl, type PageContent, type StoreProduct } from './storefrontContent';
import { collections } from './wixReplicaData';
import { homepageDefaults } from './WixReplica';
import ProductSpin, { MIN_TURNTABLE_FRAMES } from './ProductSpin';
import SpinConverter from './SpinConverter';
import './StoreAdmin.css';

export type CatalogRow = { slug: string; data: StoreProduct; published: boolean };
const lines = (value: string) => value.split('\n').map(line => line.trim()).filter(Boolean);
export const fixedPages = [
  ['/', 'Homepage'], ['/category/all-products', 'Product catalog'], ['/cart-page', 'Shopping cart'],
  ['/checkout', 'Checkout'], ['/login', 'Customer sign-in'], ['/register', 'Customer registration'],
  ['/my-account', 'My Account'], ['/my-orders', 'My Orders'], ['/my-addresses', 'My Addresses'], ['/my-wallet', 'My Wallet'],
  ...Object.entries(collections).map(([path, collection]) => ['/' + path, collection.title]),
];
function Field({ name, children }: { name: string; children: ReactNode }) {
  return <label className="e-admin-field" data-edit-field={name}><span>{name}</span>{children}</label>;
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
    const type = file.name.toLowerCase().endsWith('.glb') ? 'model/gltf-binary' : file.type;
    urls.push(await uploadContent(file, type));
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
    <Upload multiple sortByFilename={sortByFilename} accept={name === 'Campaign video' ? 'video/mp4' : undefined} onUploaded={urls => onChange([...values.filter(Boolean), ...urls])} />
    <div className="e-admin-thumbs">{values.filter(Boolean).slice(0, 12).map((value, index) => <img key={index} src={imageUrl(value)} alt={name + ' ' + (index + 1)} />)}</div>
  </div>;
}
const newProduct = (): StoreProduct => ({ id: crypto.randomUUID(), s: '', n: '', p: '0.00', a: 'IN_STOCK', d: '', i: [], o: [], frames: [], model: '' });
export function ProductEditor({ rows, reload, initial, inline = false }: { rows: CatalogRow[]; reload: () => Promise<void>; initial?: string; inline?: boolean }) {
  const initialRow = rows.find(row => row.slug === initial);
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<string|null>(initialRow?.slug || null);
  const [product, setProduct] = useState<StoreProduct>(() => initialRow?.data || newProduct());
  const [published, setPublished] = useState(initialRow?.published ?? true);
  const [options, setOptions] = useState(() => initialRow?.data.o.map(option => option.n + ': ' + option.c.join(', ')).join('\n') || '');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const uploadedFrames = useRef(new WeakMap<Blob, string>());
  const publishSpin = async (frames: Blob[], progress: (message: string) => void) => {
    if (!selected) throw new Error('Save the product before syncing a spin.');
    const slug = selected;
    setBusy(true);
    try {
      const urls: string[] = [];
      for (const [index, frame] of frames.entries()) {
        progress('Uploading frame ' + (index + 1) + ' of ' + frames.length + '…');
        let url = uploadedFrames.current.get(frame);
        if (!url) {
          url = await uploadContent(frame, 'image/jpeg');
          uploadedFrames.current.set(frame, url);
        }
        urls.push(url);
      }
      progress('Publishing the spin to the product…');
      await saveContent('spin', { slug, frames: urls });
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
    if (!product.n.trim() || !images.length || images.some(value => !imageUrl(value)) || frames.some(value => !imageUrl(value)) || (model && !imageUrl(model))) {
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
    try {
      await saveContent('product', { value: { ...data, published }, create: !selected });
      setSelected(slug);
      setProduct(data);
      await reload();
      setMessage(published ? 'Product published.' : 'Product saved as hidden.');
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Could not save the product.'); }
    finally { setBusy(false); }
  };
  return <div className={inline ? 'e-admin-inline' : 'e-admin-split'}>
    {!inline && <aside><button type="button" disabled={busy} onClick={() => edit()}>New product</button>
      <Field name="Search products"><input value={query} onChange={event => setQuery(event.target.value)} /></Field>
      <div className="e-admin-list">{rows.filter(row => row.data.n.toLowerCase().includes(query.toLowerCase())).map(row =>
        <button type="button" key={row.slug} aria-pressed={selected === row.slug} disabled={busy} onClick={() => edit(row)}>
          {row.data.n}{row.published ? '' : ' (hidden)'}
        </button>)}</div>
    </aside>}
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
      <h3 data-edit-field="360° rotation">Physical turntable / ghost mannequin</h3>
      <p>Mount the garment on a ghost mannequin centered on a turntable. Lock the camera and lighting, then shoot 24 evenly spaced photos at 15° intervals, starting from the front. Keep the garment centered and omit the duplicate 360° frame.</p>
      <p>Mask the mannequin consistently before upload. Name the frames 01, 02, 03 and so on in clockwise order. The uploader sorts each batch by filename. Upload a full circle of at least {MIN_TURNTABLE_FRAMES} frames.</p>
      <SpinConverter key={selected || 'new'} publish={selected ? publishSpin : undefined} productName={rows.find(row => row.slug === selected)?.data.n} published={rows.find(row => row.slug === selected)?.published} />
      <details><summary>Enter existing frame URLs</summary>
        <MediaList sortByFilename name="Turntable photos in clockwise order" values={product.frames || []} onChange={frames => patch({ frames })} />
      </details>
      <h3>Optional 3D model</h3>
      <Field name="3D model URL (.glb)"><input value={product.model || ''} onChange={event => patch({ model: event.target.value })} /></Field>
      <Upload accept=".glb,model/gltf-binary" onUploaded={urls => patch({ model: urls[0] })} />
      <ProductSpin key={product.model + (product.frames || []).join('|')} product={product} />
      <label><input type="checkbox" checked={published} onChange={event => setPublished(event.target.checked)} /> Show on storefront</label>
      <button disabled={busy} type="submit">{busy ? 'Saving…' : 'Save product'}</button>
      <Feedback>{message}</Feedback>
    </form>
  </div>;
}
export function PagesEditor({ pages, rows, reload, initial = '/', inline = false }: {
  pages: Record<string, PageContent>; rows: CatalogRow[]; reload: () => Promise<void>; initial?: string; inline?: boolean;
}) {
  const [path, setPath] = useState(initial);
  const [customPath, setCustomPath] = useState('');
  const [draft, setDraft] = useState<PageContent>(pages[initial] || {});
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const paths = [...fixedPages, ...Object.keys(pages).filter(key => key.startsWith('/pages/')).map(key => [key, pages[key].title || key])];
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
    try {
      await saveContent('page', { path: key, value: data, create: path === 'new' });
      setPath(key); setDraft(data); await reload(); setMessage('Changes published.');
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Could not save the page.'); }
    finally { setBusy(false); }
  };
  return <div className={inline ? 'e-admin-inline' : 'e-admin-split'}>
    {!inline && <aside><button onClick={() => edit('new')}>New page</button>
      <div className="e-admin-list">{paths.map(([key, name]) => <button key={key} aria-pressed={path === key} onClick={() => edit(key)}>{name}</button>)}</div>
    </aside>}
    <form className="e-admin-card" onSubmit={submit}>
      <h2>{paths.find(([key]) => key === path)?.[1] || 'New page'}</h2>
      <>
        {path === 'new' && <Field name="URL slug"><input required value={customPath} onChange={event => setCustomPath(event.target.value)} /></Field>}
        <Field name="Page heading"><input value={draft.title || ''} onChange={event => patch({ title: event.target.value })} /></Field>
        <Field name="Page text"><textarea rows={5} value={draft.text || ''} onChange={event => patch({ text: event.target.value })} /></Field>
        <Field name="Page banner image"><input value={draft.image || ''} onChange={event => patch({ image: event.target.value })} /></Field>
        <Upload onUploaded={urls => patch({ image: urls[0] })} />
        {(path === 'new' || path.startsWith('/pages/')) && <label><input type="checkbox" checked={!!draft.nav} onChange={event => patch({ nav: event.target.checked })} /> Add to site menu</label>}
        {path === '/' && <>
          {Object.entries(homepageDefaults.sections).map(([name, fallback]) =>
            <Field key={name} name={name}><input value={draft.sections?.[name] ?? fallback} onChange={event => patch({ sections: { ...draft.sections, [name]: event.target.value } })} /></Field>)}
          {Object.entries(homepageDefaults.media).map(([name, fallback]) =>
            <MediaList key={name} name={name} values={draft.media?.[name] ?? fallback} onChange={values => patch({ media: { ...draft.media, [name]: values } })} />)}
        </>}
        {group && <fieldset data-edit-field="Products in this collection"><legend>Products in this collection</legend>
          <div className="e-admin-list">{rows.map(row => <label key={row.slug}>
            <input type="checkbox" checked={included.includes(row.slug)}
              onChange={event => patch({ products: event.target.checked ? [...included, row.slug] : included.filter(slug => slug !== row.slug) })} />
            {' '}{row.data.n}
          </label>)}</div>
        </fieldset>}
      </>
      <button type="submit" disabled={busy}>{busy ? 'Saving…' : 'Publish changes'}</button>
      <Feedback>{message}</Feedback>
    </form>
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
