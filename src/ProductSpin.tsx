import { createElement, useEffect, useId, useMemo, useRef, useState } from 'react';
import { imageUrl, type StoreProduct } from './storefrontContent';

let modelViewerPromise: Promise<void> | undefined;
function loadModelViewer() {
  if (customElements.get('model-viewer')) return Promise.resolve();
  modelViewerPromise ??= new Promise<void>((resolve, reject) => {
    const script = document.createElement('script');
    script.type = 'module';
    script.src = 'https://cdn.jsdelivr.net/npm/@google/model-viewer@4.1.0/dist/model-viewer.min.js';
    script.onload = () => { void customElements.whenDefined('model-viewer').then(() => resolve()); };
    script.onerror = () => { script.remove(); modelViewerPromise = undefined; reject(new Error('3D viewer could not load.')); };
    document.head.append(script);
  });
  return modelViewerPromise;
}

export default function ProductSpin({ product, allowPhotoPreview = false }: {
  product: StoreProduct;
  allowPhotoPreview?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [frame, setFrame] = useState(0);
  const [tilt, setTilt] = useState(0);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState(false);
  const viewerId = useId();
  const drag = useRef<{ x: number; frame: number; tilt: number }>();
  const spinFrames = useMemo(() => (product.frames || []).map(imageUrl).filter(Boolean), [product.frames]);
  const photos = useMemo(() => product.i.map(imageUrl).filter(Boolean), [product.i]);
  const model = product.model?.startsWith('https://') ? product.model : '';
  const hasSpin = spinFrames.length >= 2;
  const images = hasSpin ? spinFrames : allowPhotoPreview ? photos : [];
  const currentFrame = images.length ? frame % images.length : 0;
  const isSinglePhoto = !hasSpin && images.length === 1;
  const title = model ? '3D viewer' : hasSpin ? '360° view' : 'product viewer';

  useEffect(() => {
    if (!open || !model) return;
    let active = true;
    loadModelViewer().then(() => { if (active) setReady(true); }).catch(() => { if (active) setError(true); });
    return () => { active = false; };
  }, [open, model]);
  useEffect(() => {
    if (!open) return;
    for (const url of images) new Image().src = url;
  }, [open, images]);
  if (!model && !images.length) return null;

  function moveTo(next: number) {
    if (images.length) setFrame(((next % images.length) + images.length) % images.length);
  }

  return <div className="e-spin">
    <button type="button" className="e-spin-toggle" aria-expanded={open} aria-controls={viewerId}
      onClick={() => setOpen(value => !value)}>
      {open ? 'Hide' : 'Open'} {title}
    </button>
    {open && <div id={viewerId} className="e-spin-panel">
      {model && ready && !error && createElement('model-viewer', {
        src: model, alt: product.n + ' 3D model', 'camera-controls': '', 'touch-action': 'pan-y',
        'interaction-prompt': 'none', poster: photos[0],
        ref: (node: HTMLElement | null) => { if (node) node.onerror = () => setError(true); },
        style: { width: '100%', height: 'min(72vw, 470px)', background: '#f2f2f2' },
      })}
      {model && !ready && !error && <p role="status">Loading 3D viewer…</p>}
      {model && error && <p role="status">The 3D model is unavailable.</p>}
      {images.length > 0 && (!model || error) && <>
        <p className="e-spin-instruction">{hasSpin ? 'Drag left or right to rotate.' :
          isSinglePhoto ? 'Drag or use the slider to tilt the product photo.' : 'Swipe or use the arrows to see all available product photos.'}</p>
        <div className="e-spin-stage" aria-label={hasSpin ? 'Product rotation' : 'Product photo preview'}
          onPointerDown={event => {
            if (!event.isPrimary || event.button !== 0) return;
            event.currentTarget.setPointerCapture(event.pointerId);
            drag.current = { x: event.clientX, frame: currentFrame, tilt };
          }}
          onPointerMove={event => {
            if (!drag.current || !event.isPrimary) return;
            const distance = event.clientX - drag.current.x;
            if (isSinglePhoto) setTilt(Math.max(-30, Math.min(30, drag.current.tilt + distance / 5)));
            else moveTo(drag.current.frame - Math.round(distance / (hasSpin ? 13 : 48)));
          }}
          onPointerUp={() => { drag.current = undefined; }}
          onPointerCancel={() => { drag.current = undefined; }}
          onLostPointerCapture={() => { drag.current = undefined; }}>
          <img draggable={false} src={images[currentFrame]}
            style={isSinglePhoto ? { transform: 'perspective(700px) rotateY(' + tilt + 'deg)' } : undefined}
            alt={product.n + (isSinglePhoto ? '' : ' view ' + (currentFrame + 1))} />
        </div>
        {isSinglePhoto ? <label>Tilt photo <input type="range" min={-30} max={30} value={tilt}
          onChange={event => setTilt(Number(event.target.value))} /></label> : <div className="e-spin-controls">
          <button type="button" aria-label="Previous view" onClick={() => moveTo(currentFrame - 1)}>←</button>
          <label>{hasSpin ? 'Rotate product' : 'Product photo'} <input type="range" min={0} max={images.length - 1} value={currentFrame}
            aria-valuetext={'View ' + (currentFrame + 1) + ' of ' + images.length}
            onChange={event => setFrame(Number(event.target.value))} /></label>
          <button type="button" aria-label="Next view" onClick={() => moveTo(currentFrame + 1)}>→</button>
        </div>}
      </>}
    </div>}
  </div>;
}
