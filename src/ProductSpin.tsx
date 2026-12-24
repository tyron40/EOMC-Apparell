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

export const MIN_TURNTABLE_FRAMES = 12;

export default function ProductSpin({ product, frontAndBack = false }: { product: StoreProduct; frontAndBack?: boolean }) {
  const [open, setOpen] = useState(false);
  const [frame, setFrame] = useState(0);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState(false);
  const viewerId = useId();
  const drag = useRef<{ x: number; frame: number }>();
  const spinFrames = useMemo(() => (product.frames || []).map(imageUrl).filter(Boolean), [product.frames]);
  const photos = useMemo(() => product.i.map(imageUrl).filter(Boolean), [product.i]);
  const model = product.model?.startsWith('https://') ? product.model : '';
  const hasSpin = spinFrames.length >= MIN_TURNTABLE_FRAMES;
  const useFrontAndBack = frontAndBack && !hasSpin && !model && photos.length === 2;
  const images = useFrontAndBack ? photos : spinFrames;
  const hasPhotoViews = hasSpin || useFrontAndBack;
  const currentFrame = images.length ? frame % images.length : 0;
  const title = hasSpin ? '360° view' : useFrontAndBack ? 'front & back' : '3D viewer';
  const side = currentFrame === 0 ? 'Front' : 'Back';
  const useModel = Boolean(model && !hasSpin);

  useEffect(() => {
    if (!open || !useModel) return;
    let active = true;
    loadModelViewer().then(() => { if (active) setReady(true); }).catch(() => { if (active) setError(true); });
    return () => { active = false; };
  }, [open, useModel]);
  useEffect(() => {
    if (!open || !hasPhotoViews) return;
    for (const url of images) new Image().src = url;
  }, [open, hasPhotoViews, images]);
  if (!useModel && !hasPhotoViews) return null;

  function moveTo(next: number) {
    if (images.length) setFrame(((next % images.length) + images.length) % images.length);
  }

  return <div className="e-spin">
    <button type="button" className="e-spin-toggle" aria-expanded={open} aria-controls={viewerId}
      onClick={() => setOpen(value => !value)}>
      {open ? 'Hide' : 'Open'} {title}
    </button>
    {open && <div id={viewerId} className="e-spin-panel">
      {useModel && ready && !error && createElement('model-viewer', {
        src: model, alt: product.n + ' 3D model', 'camera-controls': '', 'touch-action': 'pan-y',
        'interaction-prompt': 'none', poster: photos[0],
        ref: (node: HTMLElement | null) => { if (node) node.onerror = () => setError(true); },
        style: { width: '100%', height: 'min(72vw, 470px)', background: '#f2f2f2' },
      })}
      {useModel && !ready && !error && <p role="status">Loading 3D viewer…</p>}
      {useModel && error && <p role="status">The 3D model is unavailable.</p>}
      {hasPhotoViews && <>
        <p className="e-spin-instruction">{useFrontAndBack ? 'Swipe to switch between the front and back photos.' : 'Drag left or right to rotate the product.'}</p>
        <div className="e-spin-stage" aria-label={useFrontAndBack ? "Front and back product photos" : "360 degree product rotation"}
          onPointerDown={event => {
            if (!event.isPrimary || event.button !== 0) return;
            event.currentTarget.setPointerCapture(event.pointerId);
            drag.current = { x: event.clientX, frame: currentFrame };
          }}
          onPointerMove={event => {
            if (!drag.current || !event.isPrimary) return;
            const distance = event.clientX - drag.current.x;
            moveTo(drag.current.frame - Math.round(distance / (useFrontAndBack ? 60 : 13)));
          }}
          onPointerUp={() => { drag.current = undefined; }}
          onPointerCancel={() => { drag.current = undefined; }}
          onLostPointerCapture={() => { drag.current = undefined; }}>
          <img draggable={false} src={images[currentFrame]} alt={product.n + (useFrontAndBack ? ' — ' + side : ' angle ' + (currentFrame + 1))} />
        </div>
        {useFrontAndBack ? <div className="e-spin-controls" aria-label="Select garment view">
          <button type="button" aria-pressed={currentFrame === 0} onClick={() => moveTo(0)}>Front</button>
          <button type="button" aria-pressed={currentFrame === 1} onClick={() => moveTo(1)}>Back</button>
        </div> : <div className="e-spin-controls">
          <button type="button" aria-label="Previous view" onClick={() => moveTo(currentFrame - 1)}>←</button>
          <label>Rotate product <input type="range" min={0} max={images.length - 1} value={currentFrame}
            aria-valuetext={'View ' + (currentFrame + 1) + ' of ' + images.length}
            onChange={event => setFrame(Number(event.target.value))} /></label>
          <button type="button" aria-label="Next view" onClick={() => moveTo(currentFrame + 1)}>→</button>
        </div>}
      </>}
    </div>}
  </div>;
}
