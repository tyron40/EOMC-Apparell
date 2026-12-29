import {useCallback,useEffect,useId,useRef,useState,type CSSProperties,type ReactNode} from 'react';
import {BrowserRouter, Routes, Route, Link, useLocation, useParams, useNavigate} from 'react-router-dom';
import {ArrowLeft, ArrowRight, X, Minus, Plus, ChevronDown, Instagram, Facebook, MessageCircle, ChevronLeft, ChevronRight, Menu, Home as HomeIcon, LayoutGrid, Shirt, Layers, ShoppingBag, UserRound, FileText, LogIn, LogOut, Pause, Play} from 'lucide-react';
import { collections } from './wixReplicaData';
import { StorefrontProvider, useStorefront, usePage, PageIntro, imageUrl, type StoreProduct, type Contact, blankContact } from './storefrontContent';
import ProductSpin from './ProductSpin';
import { EditChip, VisualEditor, useVisualMode } from './VisualEditor';
import './StoreAdmin.css';
import { MemberProvider, useMember, MemberPage, MemberAuth, memberLinks } from './WixMembers';
import './WixReplica.css';
import '@fontsource/barlow-condensed/latin-800.css';
import './EOMCDark.css';

const base='https://robertstyron40.wixstudio.com/eyesopenmouthsclosed';
const media = imageUrl;
const photo=(id:string,ext='jpg')=>media('6297e0_'+id+'~mv2.'+ext);
const logo=media('6297e0_caa2524873be4544bc034e90d00c2bb1~mv2.png/v1/crop/x_0,y_128,w_992,h_645/fill/w_240,h_156,al_c,q_85/eomc.png');
const hero=[['d7d21e45de21436caa2c1f4d760bcf80','jpg','0.50_0.45'],['d8899efe17d4472eaab2043d899dbc8c','jpg','0.53_0.53'],['d809096a3c8e4d02885cdf21cb75f3ae','png','0.52_0.24'],['d2937624ab7a4f31bf740a67a40db9c7','jpg','0.52_0.47'],['1755a62bb01f481aa74ffd5a27d1db57','jpg','0.50_0.32'],['239d75b0600349319fd0dc284f0a41c4','jpg','0.50_0.43'],['76811f25c89f489ba9370abdd69db7c5','jpg','0.49_0.61']];
const gallery=[photo('1755a62bb01f481aa74ffd5a27d1db57'),photo('c0d4352c88d9407ab53495574093f000'),media('b6f803_b39c2ab7195c4c1fb1c8edd5ff29b02d~mv2.jpg'),media('b6f803_a937f8be77e148c29deddb96bfa82c9e~mv2.png'),photo('c72a7a3ce429424fb913236871eb06af','jpeg')];
const arrivals=[['EYES OPEN JERSEY (ORG)','blank-4-2-3',photo('2e72b863b7bd42db92b53568721cd4e5')],['PPP set (pur)','blank-4-2-2',photo('a0476e673ff24a88b5d82413dd05f7a8','jpeg')],['EOMC Luxury Tees (blk/wht)','blank',photo('4a19bc9edb1342eb91dd077b7b5f7473')],['Puffer Set (pnk/camo)','blank-4-2',photo('57ff9738a6984217a81fc9ea1fd55e9e')],['ONE BAD A** fit (blk/org)','blank-4-2-1',photo('bd2370b6b39745cfb303579f83d0381e')],['EOMC ZipOff windbreaker set','blank-4-2-1-2',photo('7051310e335e482b904540a8de385f4f')],['Bear Minimum Bag','blank-4-2-3-1',photo('ea4722e9728b41258b45ddae5002d15f')]];
const arrivalProducts = ['jersey-org', 'copy-of-copy-of-ppp-set-purp', 'eomc-inspo-quote-t-shirt-blk-wht-1',
  'copy-of-eomc-graphic-shorts-orange-6', 'one-bad-a-fit-blk-org', 'windbreaker-blk', 'bear-minumum-bag-blue'];
const tiles=[['SWEATERS','blank-4',photo('c5e457e936a14b2db45cdfd704848280')],['SHORTS','blank-2',photo('1b7818cd7f504deb9034a02a606075af')],['SHIRTS','blank',photo('47356c29407c49108b7b935ab9df8d28')],['HOODIES','blank-4-1',photo('f445ab7177534816858422cdf0b45dc0','png')],['BEAR MINIMUM BAGS','blank-4-2-3-1',photo('dd934356331143a1b51c96eb109d7363','jpeg')],['SETS','blank-4-2',photo('3e299f9750b346c397cdd5a9c8400a00')]];
const storeLinks=[['Home','/'],['Shorts','/blank-2'],['Shirts','/blank'],['Hoodies','/blank-4-1'],['Leather sets','/blank-4-2-1'],['PPP SETS','/blank-4-2-2'],['Jerseys','/blank-4-2-3'],['Sweaters','/blank-4'],['EOMC ZipOff sets','/blank-4-2-1-2'],['Bag Collection','/blank-4-2-3-1'],['Puffer sets','/blank-4-2']];
const socials=[['Instagram','https://instagram.com/eyesopenn__?igsh=MW9vZzA0Y3Nqem90bw=='],['Facebook','https://facebook.com/share/1Ave9nqkvN/?mibextid=LQQJ4d'],['TikTok','https://tiktok.com/@aww_mannnn?_t=ZT-8rzCeVH2JJe&_r=1']];
const heroMobileImages = hero.map(([id, ext, fp]) => photo(id, ext) + '/v1/fill/w_720,h_960,fp_' + fp + ',q_85/slide.' + ext);
const heroImages = hero.map(([id, ext, fp]) => photo(id, ext) + '/v1/fill/w_1348,h_920,fp_' + fp + ',q_85/slide.' + ext);
const testimonials = [photo('644a9d1087494959a14db11c76e6089f','png'), photo('717c481be47a4e7191ba9930ca648e56'), photo('2a7c103c19aa401fbd9a87f898bd3bc0')];
export const homepageDefaults = {
  sections: { 'Top sellers':'TOP SELLERS', 'New arrivals':'NEW ARRIVALS', 'Featured collection':'THE BEAR MINIMUM BAG COLLECTION', 'Collections':'COLLECTIONS', 'Testimonials':'Seen on you', 'Hero headline':'Eyes open.', 'Hero accent':'Mouths closed.',
    'Hero description':'Graphic streetwear, matching sets and Bear Minimum bags.', 'Brand name':'EYES OPEN MOUTHS CLOSED', 'Support phone':'1-888-385-4839',
    'Footer website label':'eyesopenexclusives.com', 'Footer website URL':'https://www.eyesopenexclusives.com',
    ...Object.fromEntries(socials.map(([name, url]) => [name + ' URL', url])),
    ...Object.fromEntries(storeLinks.map(([name]) => ['Menu label · ' + name, name])),
    ...Object.fromEntries(arrivals.map(([name]) => ['Arrival title · ' + name, name])),
    ...Object.fromEntries(tiles.map(([name]) => ['Collection title · ' + name, name])),
  },
  media: { 'Brand logo':[logo], 'Hero slideshow':heroImages, 'Top seller photos':gallery, 'New arrival photos':arrivals.map(row=>row[2]),
    'Collection cover photos':tiles.map(row=>row[2]), 'Featured background':[media('nsplsh_1c679feb62c648a88a0bec7103bfe7a4~mv2.jpg')],
    'Featured photos':['dd934356331143a1b51c96eb109d7363','5309fd86eb0e4e758cdcf4d31694d1c8'].map(id=>photo(id,'jpeg')),
    'Testimonial photos':testimonials, 'Campaign poster':[media('6297e0_d0432e95c0ea4461a49643512fa32c5ef000.jpg')] },
};
const money=(n:number|string)=>'$'+Number(n).toFixed(2);
type Item={slug:string;choices:string;qty:number};

function FittedPhoto({ photo, alt, eager = false, size = 760, onRatio }: {
  photo?: string; alt: string; eager?: boolean; size?: number; onRatio?: (ratio: number) => void;
}) {
  const original = media(photo);
  const extension = /^https:\/\/static\.wixstatic\.com\/media\/[\w~.-]+\.(jpe?g|png|webp)$/i.exec(original)?.[1];
  const resized = extension && size ? original + '/v1/fit/w_' + size + ',h_' + Math.round(size * 1.2) + ',q_85/product.' + extension : original;
  const [failedSize, setFailedSize] = useState('');
  const [failedOriginal, setFailedOriginal] = useState('');
  const source = failedSize === resized ? original : resized;
  if (!source || failedOriginal === original) return <span className="e-photo-unavailable" role="img" aria-label={alt + ': photo unavailable'}>Photo unavailable</span>;
  return <img src={source} alt={alt} loading={eager ? 'eager' : 'lazy'} decoding="async"
    onLoad={onRatio ? ({ currentTarget: image }) => {
      if (image.naturalHeight) onRatio(image.naturalWidth / image.naturalHeight);
    } : undefined}
    onError={() => source === original ? setFailedOriginal(original) : setFailedSize(source)}/>;
}

type MediaEntry = { key: string; image?: string };
type SetRatio = (ratio: number) => void;

function MediaRows<T extends MediaEntry>({ items, className, columns, mobileColumns = 2, fallbackRatio = 0.8, render }: {
  items: T[];
  className: string;
  columns: number;
  mobileColumns?: number;
  fallbackRatio?: number;
  render: (item: T, onRatio: SetRatio, index: number) => ReactNode;
}) {
  const [width, setWidth] = useState(() => window.innerWidth);
  const [ratios, setRatios] = useState<Record<string, number>>({});
  const perRow = width <= 750 ? mobileColumns : width <= 960 ? Math.min(columns, 3) : columns;

  useEffect(() => {
    const narrow = window.matchMedia('(max-width: 750px)');
    const medium = window.matchMedia('(max-width: 960px)');
    const update = () => setWidth(window.innerWidth);
    narrow.addEventListener('change', update);
    medium.addEventListener('change', update);
    return () => {
      narrow.removeEventListener('change', update);
      medium.removeEventListener('change', update);
    };
  }, []);

  return <div className={'e-media-rows ' + className}>
    {Array.from({ length: Math.ceil(items.length / perRow) }, (_, row) => {
      const start = row * perRow;
      const entries = items.slice(start, start + perRow);
      return <div className="e-media-row" data-single={entries.length === 1 || undefined} key={entries[0].key}>
        {entries.map((item, index) => {
          const source = media(item.image);
          const ratio = ratios[source] ?? fallbackRatio;
          const updateRatio: SetRatio = next => {
            setRatios(current => current[source] === next ? current : { ...current, [source]: next });
          };
          return <div className="e-media-cell" style={{ '--photo-ratio': ratio, flexGrow: ratio * 10 } as CSSProperties} key={item.key}>
            {render(item, updateRatio, start + index)}
          </div>;
        })}
      </div>;
    })}
  </div>;
}

function CatalogCard({ product, eager, editing, onRatio }: {
  product: StoreProduct; eager: boolean; editing: boolean; onRatio: SetRatio;
}) {
  const card = <Link to={'/product-page/' + product.s} className="e-list-card e-reveal">
    <div className="e-product-frame"><FittedPhoto photo={product.i[0]} alt={product.n} eager={eager} onRatio={onRatio}/></div>
    <div className="e-card-caption"><h3>{product.n}</h3><div className="e-card-meta">
      <span>{money(product.p)}</span>{product.a === 'OUT_OF_STOCK' && <small>Out of stock</small>}
    </div></div>
  </Link>;
  return editing ? <div className="visual-card"><EditChip label={'Edit ' + product.n} product={product.s}/>{card}</div> : card;
}

function CatalogGrid({ products, style, editing }: { products: StoreProduct[]; style: string; editing: boolean }) {
  return <MediaRows
    items={products.map(product => ({ key: product.s, image: product.i[0], product }))}
    className={'e-catalog-grid e-catalog-' + style}
    columns={style === 'all' || style === 'ppp' ? 4 : 3}
    render={({ product }, onRatio, index) =>
      <CatalogCard product={product} eager={index < 4} editing={editing} onRatio={onRatio}/>}
  />;
}
function getCart():Item[]{try{return JSON.parse(localStorage.getItem('eomc-replica-cart-v1')||'[]')}catch{return []}}
function useReveal() {
  const { pathname } = useLocation();
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);
  useEffect(() => {
    const root = document.querySelector('.eomc-replica');
    if (!root) return;
    const observer = new IntersectionObserver(entries => entries.forEach(entry => {
      if (!entry.isIntersecting) return;
      entry.target.classList.add('shown');
      observer.unobserve(entry.target);
    }), { threshold: 0.12 });
    const observe = (element: Element) => {
      if (element.matches('.e-reveal:not(.shown)')) observer.observe(element);
      element.querySelectorAll('.e-reveal:not(.shown)').forEach(node => observer.observe(node));
    };
    observe(root);
    const changes = new MutationObserver(records => records.forEach(record => {
      record.addedNodes.forEach(node => { if (node instanceof Element) observe(node); });
    }));
    changes.observe(root, { childList: true, subtree: true });
    return () => { changes.disconnect(); observer.disconnect(); };
  }, []);
}

function Header({ count, open }: { count: number; open: () => void }) {
  const [menu, setMenu] = useState(false);
  const [expanded, setExpanded] = useState<string | null>(null);
  const menuRoot = useRef<HTMLDivElement>(null);
  const menuButton = useRef<HTMLButtonElement>(null);
  const menuId = useId();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { user, signOut } = useMember();
  const { pages } = useStorefront();
  const home = usePage('/');
  const path = pathname.replace(/\/$/, '') || '/';
  const current = (url: string) => path === url ||
    (url.startsWith('/account/my-') && path === url.slice('/account'.length)) ||
    (url === '/category/all-products' && path === '/products');
  const labels = new Map(storeLinks.map(([name, url]) => [url, home.sections?.['Menu label · ' + name] || name]));
  const collectionsFor = (urls: string[]) => urls.map(url => [labels.get(url) || url, url]);
  const customLinks = Object.entries(pages)
    .filter(([url, page]) => url.startsWith('/pages/') && page.nav)
    .map(([url, page]) => [page.title || url.split('/').pop() || 'Page', url]);
  const sections = [
    { key: 'clothing', name: 'Clothing', Icon: Shirt, links: collectionsFor(['/blank', '/blank-2', '/blank-4-1', '/blank-4-2-3', '/blank-4']) },
    { key: 'sets', name: 'Matching sets', Icon: Layers, links: collectionsFor(['/blank-4-2', '/blank-4-2-1', '/blank-4-2-2', '/blank-4-2-1-2']) },
    { key: 'bags', name: labels.get('/blank-4-2-3-1') || 'Bag Collection', Icon: ShoppingBag, href: '/blank-4-2-3-1' },
    ...(customLinks.length ? [{ key: 'pages', name: 'More pages', Icon: FileText, links: customLinks }] : []),
    { key: 'account', name: 'Account', Icon: UserRound, links: memberLinks },
  ];
  function dismissMenu(restoreFocus = false) {
    setMenu(false);
    if (restoreFocus) menuButton.current?.focus();
  }

  useEffect(() => { setMenu(false); }, [pathname]);
  useEffect(() => {
    if (!menu) return;
    const handleOutside = (event: PointerEvent) => {
      if (!(event.target instanceof Node) || !menuRoot.current?.contains(event.target)) setMenu(false);
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setMenu(false);
      menuButton.current?.focus();
    };
    document.addEventListener('pointerdown', handleOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('pointerdown', handleOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [menu]);

  return <header className="e-header">
    <Link to="/" className="e-brand">
      <img src={media(home.media?.['Brand logo']?.[0]) || logo} alt="Eyes Open Mouths Closed logo"/>
      <span>{home.sections?.['Brand name'] || <>EYES OPEN<br/>MOUTHS CLOSED</>}</span>
    </Link>
    <nav className="e-desktop-nav" aria-label="Main navigation">
      {['/category/all-products', '/blank-4-2-3-1', '/blank-4-2'].map(url =>
        <Link key={url} to={url} className={current(url) ? 'active' : ''}>{url === '/category/all-products' ? 'Shop all' : labels.get(url)}</Link>)}
    </nav>
    <div className="e-header-icons">
      <button type="button" aria-label={'Cart with ' + count + ' items'} onClick={() => { dismissMenu(); open(); }} className="e-cart-icon">
        <ShoppingBag size={23} aria-hidden="true"/>
        <small>{count}</small>
      </button>
      <div className="e-menu-root" ref={menuRoot}>
        <button type="button" ref={menuButton} className="e-menu-trigger"
          aria-label={menu ? 'Close site menu' : 'Open site menu'}
          aria-expanded={menu} aria-controls={menu ? menuId : undefined}
          onClick={() => {
            if (menu) { dismissMenu(); return; }
            setExpanded(sections.find(section => section.links?.some(([, url]) => current(url)))?.key || null);
            setMenu(true);
          }}>
          {menu ? <X size={20} aria-hidden="true"/> : <Menu size={20} aria-hidden="true"/>}
          <span>Menu</span>
        </button>
        {menu && <div className="e-full-menu" id={menuId} role="navigation" aria-label="All pages">
          <div className="e-menu-shortcuts">
            <Link to="/" aria-current={current('/') ? 'page' : undefined} onClick={() => dismissMenu()}>
              <HomeIcon size={19} aria-hidden="true"/>{labels.get('/')}
            </Link>
            <Link to="/category/all-products" aria-current={current('/category/all-products') ? 'page' : undefined} onClick={() => dismissMenu()}>
              <LayoutGrid size={19} aria-hidden="true"/>All Products
            </Link>
          </div>
          <div className="e-menu-sections">
            {sections.map(({ key, name, Icon, links, href }) => {
              if (href) return <Link key={key} className="e-menu-heading e-menu-bags" to={href}
                aria-current={current(href) ? 'page' : undefined} onClick={() => dismissMenu()}>
                <Icon size={19} aria-hidden="true"/><span>{name}</span>
              </Link>;
              if (!links) return null;
              const panelId = menuId + '-' + key;
              const isExpanded = expanded === key;
              const active = links.some(([, url]) => current(url));
              return <div className="e-menu-section" key={key}>
                <button type="button" className="e-menu-heading" aria-expanded={isExpanded}
                  aria-controls={panelId} data-active={active || undefined}
                  onClick={() => setExpanded(isExpanded ? null : key)}>
                  <Icon size={19} aria-hidden="true"/><span>{name}</span>
                  <ChevronDown size={17} className="e-menu-arrow" aria-hidden="true"/>
                </button>
                <ul className="e-menu-sublinks" id={panelId} hidden={!isExpanded}>
                  {links.map(([label, url]) => <li key={url}>
                    <Link to={url} aria-current={current(url) ? 'page' : undefined} onClick={() => dismissMenu()}>{label}</Link>
                  </li>)}
                </ul>
              </div>;
            })}
          </div>
          <div className="e-menu-footer">
            {user ? <button type="button" onClick={async () => {
              dismissMenu();
              await signOut();
              navigate('/');
            }}><LogOut size={18} aria-hidden="true"/>Log Out</button> :
              <Link to="/login" onClick={() => dismissMenu()} aria-current={current('/login') ? 'page' : undefined}>
                <LogIn size={18} aria-hidden="true"/>Log In
              </Link>}
          </div>
        </div>}
      </div>
    </div>
  </header>;
}
function Hero() {
  const page = usePage('/');
  const slides = (page.media?.['Hero slideshow'] || heroImages).map(media).filter(Boolean);
  const [index, setIndex] = useState(0);
  const [rotation, setRotation] = useState<boolean | null>(null);
  const [reducedMotion, setReducedMotion] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const rotating = rotation ?? !reducedMotion;
  const count = slides.length;
  const active = count ? index % count : 0;
  const mobilePhoto = heroMobileImages[heroImages.indexOf(slides[active])];
  const headline = page.sections?.['Hero headline'] || homepageDefaults.sections['Hero headline'];
  const accent = page.sections?.['Hero accent'] || homepageDefaults.sections['Hero accent'];

  useEffect(() => {
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => setReducedMotion(preference.matches);
    preference.addEventListener('change', sync);
    return () => preference.removeEventListener('change', sync);
  }, []);

  useEffect(() => {
    if (!rotating || count < 2) return;
    const timeout = window.setTimeout(() => setIndex((active + 1) % count), 5000);
    return () => window.clearTimeout(timeout);
  }, [active, count, rotating]);

  return <section className="e-hero" aria-label="EOMC campaign">
    <div className="e-hero-photos">
      {slides[active] && <picture>
        {mobilePhoto && <source media="(max-width: 750px)" srcSet={mobilePhoto}/>}
        <img className="active" src={slides[active]} alt={'EOMC campaign photo ' + (active + 1)}
          fetchPriority={active === 0 ? 'high' : 'auto'} />
      </picture>}
    </div>
    <div className="e-hero-content">
      <EditChip label="Edit hero headline" field="Hero headline"/>
      <EditChip label="Edit hero slideshow" field="Hero slideshow"/>
      <h1>{headline}<span>{accent}</span></h1>
      <p>{page.sections?.['Hero description'] ?? homepageDefaults.sections['Hero description']}</p>
      <div className="e-hero-links">
        <Link className="e-cta" to="/category/all-products">Shop all <ArrowRight size={18} aria-hidden="true"/></Link>
        <Link className="e-cta e-cta-outline" to="/blank-4-2-3-1">Shop bags</Link>
      </div>
    </div>
    {count > 1 && <div className="e-hero-controls" aria-label="Campaign photo controls">
      <button type="button" aria-label="Previous slide" onClick={() => setIndex((active + count - 1) % count)}><ArrowLeft size={18}/></button>
      <span aria-live={rotating ? 'off' : 'polite'}>{String(active + 1).padStart(2, '0')} / {String(count).padStart(2, '0')}</span>
      <button type="button" aria-label={rotating ? 'Pause slideshow' : 'Play slideshow'} onClick={() => setRotation(!rotating)}>
        {rotating ? <Pause size={17} aria-hidden="true"/> : <Play size={17} aria-hidden="true"/>}
      </button>
      <button type="button" aria-label="Next slide" onClick={() => setIndex((active + 1) % count)}><ArrowRight size={18}/></button>
    </div>}
  </section>;
}

function Footer() {
  const home = usePage('/');
  const sections = home.sections;
  const safeURL = (value: string | undefined, fallback: string) => value?.startsWith('https://') ? value : fallback;
  const phone = sections?.['Support phone'] || '1-888-385-4839';
  return <footer className="e-footer">
    <div className="e-footer-inner">
      <div>
        <Link to="/" className="e-footer-brand"><img src={media(home.media?.['Brand logo']?.[0]) || logo} alt=""/>EOMC</Link>
        <a href={safeURL(sections?.['Footer website URL'], 'https://www.eyesopenexclusives.com')}>
          {sections?.['Footer website label'] || 'eyesopenexclusives.com'}
        </a>
      </div>
      <div><h2>Shop</h2><Link to="/category/all-products">All products</Link><Link to="/blank-4-2-3-1">Bags</Link><Link to="/blank-4-2">Sets</Link></div>
      <div><h2>Help</h2><Link to="/account/my-orders">My orders</Link><a href={'tel:' + phone.replace(/[^+0-9]/g, '')}>{phone}</a>
        <EditChip label="Edit footer and contact" field="Support phone"/><Chat/>
      </div>
      <div><h2>Follow</h2><div className="e-socials">
        {socials.map(([name, url], index) => <a href={safeURL(sections?.[name + ' URL'], url)}
          key={name} target="_blank" rel="noreferrer" aria-label={name}>{index === 0 ? <Instagram/> : index === 1 ? <Facebook/> : '♪'}</a>)}
      </div></div>
    </div>
  </footer>;
}

function TopSellers({ title, photos }: { title: string; photos: string[] }) {
  const track = useRef<HTMLDivElement>(null);
  const trackId = useId();
  const touching = useRef(false);
  const [index, setIndex] = useState(0);
  const [visible, setVisible] = useState(false);
  const [rotation, setRotation] = useState<boolean | null>(null);
  const [reducedMotion, setReducedMotion] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const slides = photos.filter(photo => Boolean(media(photo)));
  const count = slides.length;
  const active = count ? index % count : 0;
  const rotating = rotation ?? !reducedMotion;

  const slideWidth = useCallback((node: HTMLDivElement) => {
    if (node.children.length < 2) return 0;
    return node.children[1].getBoundingClientRect().left - node.children[0].getBoundingClientRect().left;
  }, []);

  function move(direction: number) {
    const node = track.current;
    if (!node || count < 2) return;
    const width = slideWidth(node);
    const next = (active + direction + count) % count;
    node.scrollLeft = next * width;
  }

  useEffect(() => {
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => setReducedMotion(preference.matches);
    preference.addEventListener('change', sync);
    return () => preference.removeEventListener('change', sync);
  }, []);
  useEffect(() => {
    const node = track.current;
    if (!node || count < 2) return;
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), { threshold: 0 });
    observer.observe(node);
    return () => observer.disconnect();
  }, [count]);
  useEffect(() => {
    const node = track.current;
    if (!node || !visible || !rotating || count < 2) return;

    let frame = 0;
    let lastTime = 0;
    let position = node.scrollLeft;
    let lastWritten = position;
    let cycle = slideWidth(node) * count;
    const resize = new ResizeObserver(() => { cycle = slideWidth(node) * count; });
    resize.observe(node);

    const glide = (time: number) => {
      const elapsed = lastTime ? Math.min(time - lastTime, 50) : 0;
      lastTime = time;
      if (node.scrollLeft !== lastWritten || touching.current) position = node.scrollLeft;
      if (cycle > 0 && !touching.current) {
        position = (position + elapsed * 0.042) % cycle;
        node.scrollLeft = position;
      }
      lastWritten = node.scrollLeft;
      frame = window.requestAnimationFrame(glide);
    };
    frame = window.requestAnimationFrame(glide);
    return () => {
      resize.disconnect();
      window.cancelAnimationFrame(frame);
    };
  }, [count, rotating, slideWidth, visible]);

  return <section className="e-top" aria-labelledby={trackId + '-title'}>
    <EditChip label="Edit top sellers" field="Top sellers"/>
    <div className="e-section-heading">
      <h2 id={trackId + '-title'}>{title}</h2>
      {count > 1 && <div className="e-seller-controls" aria-label="Top Sellers carousel controls">
        <button type="button" aria-label="Previous top seller" aria-controls={trackId} onClick={() => move(-1)}>
          <ArrowLeft size={18} aria-hidden="true"/>
        </button>
        <span aria-live={rotating ? 'off' : 'polite'}>{active + 1} / {count}</span>
        <button type="button" aria-label={rotating ? 'Pause Top Sellers carousel' : 'Play Top Sellers carousel'}
          aria-controls={trackId} onClick={() => setRotation(!rotating)}>
          {rotating ? <Pause size={17} aria-hidden="true"/> : <Play size={17} aria-hidden="true"/>}
        </button>
        <button type="button" aria-label="Next top seller" aria-controls={trackId} onClick={() => move(1)}>
          <ArrowRight size={18} aria-hidden="true"/>
        </button>
      </div>}
    </div>
    {count > 0 && <div className="e-seller-track" id={trackId} ref={track}
      onTouchStart={() => { touching.current = true; }}
      onTouchEnd={() => { touching.current = false; }}
      onTouchCancel={() => { touching.current = false; }}
      onScroll={event => {
      const node = event.currentTarget;
      const width = slideWidth(node);
      if (width > 0) setIndex(Math.max(0, Math.floor((node.scrollLeft + 1) / width)) % count);
    }}>
      {Array.from({ length: count > 1 ? 3 : 1 }, (_, copy) =>
        slides.map((photo, slide) => <div className="e-seller-slide" key={copy + '-' + slide} aria-hidden={copy > 0 || undefined}>
          <FittedPhoto photo={photo} alt={copy === 0 ? 'EOMC look ' + (slide + 1) : ''}/>
        </div>))}

    </div>}
  </section>;
}

function BearCampaign({ poster }: { poster: string }) {
  const player = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const video = player.current;
    if (!video || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const observer = new IntersectionObserver(entries => {
      if (!entries.some(entry => entry.isIntersecting && entry.intersectionRatio >= 0.15)) return;
      observer.disconnect();
      if (!video.paused || video.currentTime > 0) return;
      video.muted = true;
      void video.play().catch(() => {
        // Keep native playback controls available when the browser requires a gesture.
      });
    }, { threshold: 0.15 });
    observer.observe(video);
    return () => observer.disconnect();
  }, []);

  return (
    <section className="e-campaign-still" aria-labelledby="e-bears-film">
      <div className="e-section-heading"><h2 id="e-bears-film">Bear Minimum film</h2></div>
      <EditChip label="Edit campaign poster" field="Campaign poster"/>
      <video ref={player} controls muted playsInline preload="none" poster={poster} aria-label="Bear Minimum campaign video"
        src="/api/eomc-content?media=5b63c658-e1b5-4e3f-b3c7-041cea54aa06.mp4"/>
    </section>
  );
}

function Home() {
  const { products } = useStorefront();
  const page = usePage('/');
  const images = (key: keyof typeof homepageDefaults.media) => page.media?.[key] ?? homepageDefaults.media[key];
  const section = (key: keyof typeof homepageDefaults.sections) => page.sections?.[key] ?? homepageDefaults.sections[key];
  const newArrivals = arrivals.map(([name, path, src], index) => {
    const product = products.find(item => item.s === arrivalProducts[index]);
    const originalPhoto = product?.i.some(image => media(image) === src) ? src : product?.i[0] || src;
    return {
      key: name,
      title: page.sections?.['Arrival title · ' + name] || product?.n || name,
      image: page.media?.['New arrival photos']?.[index] || originalPhoto,
      path: product ? '/product-page/' + product.s : '/' + path,
      price: product?.p,
      soldOut: product?.a === 'OUT_OF_STOCK',
    };
  });
  const featured = images('Featured photos').map((image, index) => ({ key: String(index), image }));
  const feedback = images('Testimonial photos').map((image, index) => ({ key: String(index), image }));
  const poster = media(images('Campaign poster')[0]);
  return <>
    {(page.title || page.text || page.image) && <PageIntro path="/" />}
    <Hero/>
    <TopSellers title={section('Top sellers')} photos={images('Top seller photos')}/>
    <section className="e-arrivals">
      <EditChip label="Edit new arrivals" field="New arrivals"/>
      <div className="e-section-heading">
        <h2>{section('New arrivals')}</h2>
        <Link to="/category/all-products">Shop all <ArrowRight size={17} aria-hidden="true"/></Link>
      </div>
      <MediaRows items={newArrivals} className="e-arrival-grid" columns={4}
        render={(entry, onRatio) => <Link className="e-arrival e-reveal" to={entry.path}>
          <div className="e-product-frame"><FittedPhoto photo={entry.image} alt={entry.title} onRatio={onRatio}/></div>
          <div className="e-card-caption"><h3>{entry.title}</h3>
            <div className="e-card-meta">{entry.price !== undefined && <span>{money(entry.price)}</span>}
              {entry.soldOut && <small>Out of stock</small>}</div>
          </div>
        </Link>}/>
    </section>
    <section className="e-featured" style={{backgroundImage: 'linear-gradient(#151711ed, #151711ed), url("' + media(images('Featured background')[0]) + '")'}}>
      <div className="e-featured-inner">
        <div className="e-featured-copy">
          <EditChip label="Edit featured collection" field="Featured collection"/>
          <h2>{section('Featured collection')}</h2>
          <Link className="e-cta" to="/blank-4-2-3-1">Shop the bags <ArrowRight size={18} aria-hidden="true"/></Link>
        </div>
        <MediaRows items={featured} className="e-bear-images" columns={2} fallbackRatio={1}
          render={({ image }, onRatio) => <Link to="/blank-4-2-3-1" className="e-reveal">
            <div className="e-product-frame"><FittedPhoto photo={image} alt="Bear Minimum Bag collection" onRatio={onRatio}/></div>
          </Link>}/>
      </div>
    </section>
    <section className="e-collections">
      <EditChip label="Edit collection covers" field="Collection cover photos"/>
      <div className="e-section-heading"><h2>{section('Collections')}</h2></div>
      <div className="e-tiles">{tiles.map(([name,path,src], index) => <Link className="e-tile e-reveal" to={'/'+path} key={name}>
        <img src={media(images('Collection cover photos')[index] || src)} alt="" loading="lazy"/>
        <span>{page.sections?.['Collection title · '+name]||name}<ArrowRight size={19} aria-hidden="true"/></span>
      </Link>)}</div>
    </section>
    <BearCampaign poster={poster}/>
    <section className="e-customers">
      <EditChip label="Edit testimonials" field="Testimonial photos"/>
      <div className="e-section-heading"><h2>{section('Testimonials')}</h2></div>
      <MediaRows items={feedback} className="e-testimonial-grid" columns={3} mobileColumns={3} fallbackRatio={0.6}
        render={({ image }, onRatio, index) => <div className="e-product-frame e-reveal">
          <FittedPhoto photo={image} alt={'EOMC customer photo ' + (index + 1)} onRatio={onRatio}/>
        </div>}/>
    </section>
  </>;
}
function CollectionPage() {
  const { collection } = useParams();
  const path = '/' + (collection || '');
  const group = collection ? collections[collection] : undefined;
  const page = usePage(path);
  const { products } = useStorefront();
  const editing = useVisualMode();
  if (!group) return <NotFound/>;
  const slugs = page.products || group.rows.map(row => row.slug);
  const entries = Array.from(new Set(slugs)).flatMap(slug => {
    const product = products.find(item => item.s === slug);
    return product ? [product] : [];
  });
  return <>
    <PageIntro path={path} heading={group.title}/>
    <section className="e-catalog-section" aria-label={page.title || group.title}>
      <EditChip label="Edit collection products" page={path} field="Products in this collection"/>
      {entries.length ? <CatalogGrid products={entries} style={group.style} editing={editing}/> : <p className="e-empty">There are no products in this collection yet.</p>}
    </section>
  </>;
}

function CustomStorePage() {
  const { slug } = useParams();
  const path = '/pages/' + slug;
  const { pages } = useStorefront();
  const page = pages[path];
  return page ? <><PageIntro path={path} heading={page.title || slug}/></> : <NotFound/>;
}
function AllProducts() {
  const { products } = useStorefront();
  const editing = useVisualMode();
  const [query, setQuery] = useState('');
  const normalized = query.trim().toLowerCase();
  const shown = normalized ? products.filter(product => product.n.toLowerCase().includes(normalized)) : products;
  return <section className="e-catalog-section e-all">
    <PageIntro path="/category/all-products" heading="All Products"/>
    <div className="e-catalog-filter">
      <label>Search products<input type="search" value={query} onChange={event => setQuery(event.target.value)}/></label>
      <span role="status">{shown.length} {shown.length === 1 ? 'product' : 'products'}</span>
    </div>
    {shown.length ? <CatalogGrid products={shown} style="all" editing={editing}/> :
      <p className="e-empty">No products match your search.</p>}
  </section>;
}
function Details({add}:{add:(slug:string,choices:string,qty:number)=>void}){const {slug}=useParams();const {products}=useStorefront();const p=products.find(x=>x.s===slug);return p?<ProductView key={p.id} product={p} add={add}/>:<NotFound/>}
const purpleHoodiePhotoPair = ["6297e0_a01eb9c01c81474291330b5a7d331cd5~mv2.jpg","6297e0_8f0f2b742e1346948d7a2b4a0faca01b~mv2.jpg"];

function ProductView({product:p,add}:{product:StoreProduct;add:(slug:string,choices:string,qty:number)=>void}){
  const hasVerifiedFrontAndBack = p.s === 'eomc-hoodie-pur' && p.i.length === 2 && purpleHoodiePhotoPair.every((photo, index) => p.i[index] === photo);
  const [active,setActive]=useState(0),[qty,setQty]=useState(1),[choices,setChoices]=useState<Record<string,string>>({}),[zoom,setZoom]=useState(false);const {products,pages}=useStorefront();const related=Object.entries(collections).flatMap(([slug,group])=>{const members=pages['/'+slug]?.products??group.rows.map(row=>row.slug);return members.includes(p.s)?members:[]});const sold=p.a==='OUT_OF_STOCK';const current=products.indexOf(p);const canAdd=p.o.every(o=>o.c.length<=1||choices[o.n]);const share=encodeURIComponent(new URL('/product-page/'+p.s,window.location.origin).href);return <section className="e-detail"><div className="e-breadcrumb"><div><Link to="/">Home</Link> &gt; <Link to="/category/all-products">All Products</Link> &gt; {p.n}</div><div className="e-product-nav">{current>0&&<Link to={'/product-page/'+products[current-1].s}>〈 Previous</Link>} {current<products.length-1&&<Link to={'/product-page/'+products[current+1].s}>Next 〉</Link>}</div></div><div className="e-product-layout"><div><button className="e-main-image" onClick={()=>setZoom(true)} aria-label="Enlarge product photo"><FittedPhoto photo={p.i[active] || p.i[0]} alt={p.n} eager size={1100}/></button>{p.i.length>1&&<div className="e-thumb-strip">{p.i.map((img,i)=><button key={img} className={i===active?'active':''} onClick={()=>setActive(i)} aria-label={'Product image '+(i+1)} aria-pressed={i===active}><FittedPhoto photo={img} alt="" size={180}/></button>)}</div>}<EditChip label="Edit product photos" product={p.s} field="Product photos, one URL per line"/><EditChip label="Edit 360° rotation" product={p.s} field="360° rotation"/><ProductSpin product={p} frontAndBack={hasVerifiedFrontAndBack}/></div><div className="e-product-info"><EditChip label="Edit product details" product={p.s} field="Product name"/><h1>{p.n}</h1><p className="e-price">{money(p.p)}</p>{p.d&&<p>{p.d}</p>}<div className="e-options">{p.o.map(o=><fieldset key={o.n}><legend>{o.n}</legend>{o.c.map(c=><button key={c} onClick={()=>setChoices(s=>({...s,[o.n]:c}))} className={choices[o.n]===c?'selected':''}>{c}</button>)}</fieldset>)}</div><label>Quantity</label><div className="e-qty"><button onClick={()=>setQty(n=>Math.max(1,n-1))} aria-label="Remove one" disabled={qty===1}><Minus size={16}/></button><span>{qty}</span><button onClick={()=>setQty(n=>Math.min(99,n+1))} aria-label="Add one"><Plus size={16}/></button></div><button className="e-purchase" disabled={sold||!canAdd} onClick={()=>add(p.s,p.o.map(o=>o.n+': '+(choices[o.n]||o.c[0]||'')).join(', '),qty)}>{sold?'Out of Stock':'Add to Cart'}</button>{!sold&&<a className="e-original-purchase" href={base+'/product-page/'+p.s} target="_blank" rel="noreferrer">Buy on the original store</a>}{p.a==='PARTIALLY_OUT_OF_STOCK'&&<small className="e-stock">Some sizes may be unavailable. Confirm availability at checkout on the original store.</small>}<div className="e-share"><a aria-label="Share on WhatsApp" href={'https://api.whatsapp.com/send?text='+share} target="_blank" rel="noreferrer"><MessageCircle size={18}/></a><a aria-label="Share on Facebook" href={'https://facebook.com/sharer.php?u='+share} target="_blank" rel="noreferrer"><Facebook size={18}/></a><a aria-label="Share on Pinterest" href={'https://pinterest.com/pin/create/button/?url='+share+'&media='+encodeURIComponent(media(p.i[0]))} target="_blank" rel="noreferrer">Ⓟ</a><a aria-label="Share on X" href={'https://twitter.com/intent/tweet?url='+share} target="_blank" rel="noreferrer">𝕏</a></div></div></div><div className="e-related">{products.filter(x=>x.s!==p.s&&related.includes(x.s)).slice(0,3).map(x=><Link key={x.id} to={'/product-page/'+x.s}><FittedPhoto photo={x.i[0]} alt={x.n}/></Link>)}</div>{zoom&&<div className="e-lightbox" onClick={()=>setZoom(false)} role="dialog" aria-label="Product photo"><button aria-label="Close photo"><X/></button><FittedPhoto photo={p.i[active] || p.i[0]} alt={p.n} eager size={0}/>{p.i.length>1&&<><button className="prev" onClick={e=>{e.stopPropagation();setActive((active+p.i.length-1)%p.i.length)}} aria-label="Previous image"><ChevronLeft/></button><button className="next" onClick={e=>{e.stopPropagation();setActive((active+1)%p.i.length)}} aria-label="Next image"><ChevronRight/></button></>}</div>}</section>}
function NotFound(){return <section className="e-not-found"><h1>Page not found</h1><Link to="/">Back to Home</Link></section>}
function CartContent({items,update}:{items:Item[];update:(index:number,qty:number)=>void}){const {products}=useStorefront();let total=0;return <>{items.length===0?<p className="e-empty">Your cart is empty.</p>:items.map((it,i)=>{const p=products.find(p=>p.s===it.slug);if(!p)return null;total+=Number(p.p)*it.qty;return <article className="e-cart-row" key={it.slug+it.choices}><Link to={'/product-page/'+p.s}><FittedPhoto photo={p.i[0]} alt={p.n} size={220}/></Link><div><strong>{p.n}</strong><p>{money(p.p)}</p><small>{it.choices}</small><div className="e-qty"><button aria-label="Decrease quantity" onClick={()=>update(i,it.qty-1)}><Minus size={14}/></button>{it.qty}<button aria-label="Increase quantity" onClick={()=>update(i,it.qty+1)}><Plus size={14}/></button></div></div><button aria-label="Remove item" onClick={()=>update(i,0)}><X size={18}/></button></article>})}{items.length>0&&<><div className="e-cart-total">Subtotal <strong>{money(total)}</strong></div><p className="e-cart-disclaimer">Continue to checkout to send your order and shipping details to the store.</p></>}</>}
function FullCart({items,update}:{items:Item[];update:(index:number,qty:number)=>void}){const {products}=useStorefront();const page=usePage('/cart-page');return <section className="e-cart-page"><h1>{page.title||'My cart'}</h1>{page.text&&<p>{page.text}</p>}{page.image&&<img src={media(page.image)} alt=""/>}{items.length===0?<div className="e-cart-page-empty"><h2>Cart is empty</h2><Link to="/">Continue Browsing</Link></div>:<div className="e-cart-page-grid"><div><CartContent items={items} update={update}/><Link className="e-continue" to="/">Continue Browsing</Link></div><aside className="e-order-summary"><h2>Order summary</h2><div>Subtotal <strong>{money(items.reduce((t,i)=>t+Number(products.find(p=>p.s===i.slug)?.p||0)*i.qty,0))}</strong></div><p>The store will confirm shipping and payment after you submit your order.</p><Link className="e-purchase" to="/checkout">Checkout</Link></aside></div>}</section>}
function StoreCheckout({items,clear}:{items:Item[];clear:()=>void}) {
  const editing = useVisualMode();
  const [contact,setContact] = useState<Contact>({...blankContact});
  const [requestId] = useState(() => crypto.randomUUID());
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  const [order,setOrder] = useState('');
  const fields: [keyof Contact,string,string][] = [
    ['name','Full name','name'], ['email','Email','email'], ['phone','Phone (optional)','tel'],
    ['address','Street address','address-line1'], ['address2','Apartment / suite (optional)','address-line2'],
    ['city','City','address-level2'], ['region','State / region','address-level1'],
    ['postal','ZIP / postal code','postal-code'], ['country','Country','country-name'],
  ];
  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (editing) return;
    const website = new FormData(event.currentTarget).get('website');
    setBusy(true);
    setError('');
    try {
      const response = await fetch('/api/eomc-orders?action=submit', {
        method: 'POST',
        headers: {'Content-Type':'application/json'},
        body: JSON.stringify({requestId,contact,cart:items,website}),
      });
      const result = await response.json();
      if (!response.ok || !result.number) setError(result.error || 'Please try again.');
      else { setOrder(result.number); clear(); }
    } catch { setError('The order request did not go through. Please try again.'); }
    finally { setBusy(false); }
  };
  return <section className="e-cart-page"><PageIntro path="/checkout" heading="Checkout"/><div className="e-checkout-panel">
    {order ? <><h2>Order request received</h2><p>Order {order}. Payment is pending.</p><Link to="/">Continue browsing</Link></> :
    items.length === 0 ? <><p>Your cart is empty.</p><Link to="/">Continue browsing</Link></> :
    <form className="e-order-request" onSubmit={submit}><h2>Shipping information</h2>
      <p>Send your order to the store. Payment and shipping will be confirmed separately.</p>
      <div hidden><label>Website<input name="website" tabIndex={-1} autoComplete="off"/></label></div>
      {fields.map(([key,label,autocomplete]) => <label key={key}>{label}<input
        type={key==='email'?'email':key==='phone'?'tel':'text'} autoComplete={autocomplete}
        required={!['phone','address2'].includes(key)} maxLength={170} value={contact[key]||''}
        onChange={event=>setContact({...contact,[key]:event.target.value})}/></label>)}
      {error && <p role="alert">{error}</p>}
      <button type="submit" className="e-purchase" disabled={busy || editing}>{editing?'Checkout preview':busy?'Sending…':'Send order request'}</button>
      <Link to="/cart-page">Return to cart</Link>
    </form>}
  </div></section>;
}
function Chat(){const [open,setOpen]=useState(false);const home=usePage('/');const phone=home.sections?.['Support phone']||'1-888-385-4839';return <div className="e-chat">{open&&<aside><button onClick={()=>setOpen(false)} aria-label="Close chat"><X size={20}/></button><h3>Eyes Open Mouths Closed</h3><p>Have a question about an order or collection?</p><a href={'tel:'+phone.replace(/[^+0-9]/g,'')}>Call {phone}</a><a href={socials[0][1]} target="_blank" rel="noreferrer">Message us on Instagram</a><a href={base} target="_blank" rel="noreferrer">Open original store chat ↗</a></aside>}<button className="e-chat-button" onClick={()=>setOpen(!open)} aria-expanded={open}>Contact us</button></div>}
function Store(){const {pathname}=useLocation();const {products,pages}=useStorefront();const editing=useVisualMode();const [cart,setCart]=useState<Item[]>(()=>editing?[]:getCart());const [drawer,showDrawer]=useState(false);useReveal();useEffect(()=>{if(!editing)localStorage.setItem('eomc-replica-cart-v1',JSON.stringify(cart))},[cart,editing]);useEffect(()=>{showDrawer(false);const slug=pathname.split('/').pop()||'';const pageNames:Record<string,string>={'my-account':'My Account','my-wallet':'My Wallet','my-addresses':'My Addresses','my-orders':'My Orders','login':'Log In','register':'Sign Up','cart-page':'My cart','cart':'My cart','checkout':'Checkout','all-products':'All Products','products':'All Products'};document.title=(products.find(p=>p.s===slug)?.n||collections[slug]?.title||pages[pathname]?.title||pageNames[slug]||'Eyes Open Mouths Closed')+' | EOMC'},[pathname,products,pages]);useEffect(()=>{const fn=(e:KeyboardEvent)=>{if(e.key==='Escape')showDrawer(false)};window.addEventListener('keydown',fn);return ()=>window.removeEventListener('keydown',fn)},[]);const add=(slug:string,choices:string,qty:number)=>{setCart(items=>{const existing=items.find(x=>x.slug===slug&&x.choices===choices);return existing?items.map(i=>i===existing?{...i,qty:Math.min(99,i.qty+qty)}:i):[...items,{slug,choices,qty}]});showDrawer(true)};const update=(index:number,qty:number)=>setCart(items=>items.map((x,i)=>i===index?{...x,qty:Math.min(qty,99)}:x).filter(x=>x.qty>0));return <div className="eomc-replica"><EditChip label="Edit header and branding" field="Brand name"/><EditChip label="Edit menu labels" field="Menu label · Home"/><Header count={cart.reduce((n,i)=>n+i.qty,0)} open={()=>showDrawer(true)}/><main><Routes><Route path="/" element={<Home/>}/><Route path="/category/all-products" element={<AllProducts/>}/><Route path="/products" element={<AllProducts/>}/><Route path="/product-page/:slug" element={<Details add={add}/>}/><Route path="/product/:slug" element={<Details add={add}/>}/><Route path="/cart" element={<FullCart items={cart} update={update}/>}/><Route path="/cart-page" element={<FullCart items={cart} update={update}/>}/><Route path="/checkout" element={<StoreCheckout items={cart} clear={()=>setCart([])}/>}/><Route path="/login" element={<MemberAuth/>}/><Route path="/register" element={<MemberAuth register/>}/><Route path="/account/my-account" element={<MemberPage section="account"/>}/><Route path="/account/my-wallet" element={<MemberPage section="wallet"/>}/><Route path="/account/my-addresses" element={<MemberPage section="addresses"/>}/><Route path="/account/my-orders" element={<MemberPage section="orders"/>}/><Route path="/my-account" element={<MemberPage section="account"/>}/><Route path="/my-wallet" element={<MemberPage section="wallet"/>}/><Route path="/my-addresses" element={<MemberPage section="addresses"/>}/><Route path="/my-orders" element={<MemberPage section="orders"/>}/><Route path="/pages/:slug" element={<CustomStorePage/>}/><Route path="/:collection" element={<CollectionPage/>}/><Route path="*" element={<NotFound/>}/></Routes></main><Footer/>{drawer&&<div className="e-overlay" onClick={()=>showDrawer(false)}><aside className="e-drawer" onClick={e=>e.stopPropagation()} aria-label="Shopping Cart" role="dialog"><div className="e-drawer-head"><h2>Cart <small>({cart.reduce((n,i)=>n+i.qty,0)} items)</small></h2><button onClick={()=>showDrawer(false)} aria-label="Close cart"><X/></button></div><CartContent items={cart} update={update}/>{cart.length>0&&<Link className="e-purchase" to="/cart-page" onClick={()=>showDrawer(false)}>View Cart</Link>}</aside></div>}</div>}
export default function WixReplica({ editMode = false, onSignOut }: { editMode?: boolean; onSignOut?: () => void }) {
  return <BrowserRouter basename={editMode ? '/admin/edit' : undefined}><MemberProvider><StorefrontProvider>
    {editMode && onSignOut ? <VisualEditor signOut={onSignOut}><Store/></VisualEditor> : <Store/>}
  </StorefrontProvider></MemberProvider></BrowserRouter>;
}
