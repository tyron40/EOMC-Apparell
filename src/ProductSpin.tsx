import { createElement, useEffect, useRef, useState } from 'react';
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

export default function ProductSpin({ product }: { product: StoreProduct }) {
  const [open, setOpen] = useState(false);
  const [frame, setFrame] = useState(0);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState(false);
  const drag = useRef<{ x: number; frame: number }>();
  const frames = (product.frames || []).map(imageUrl).filter(Boolean);
  const model = product.model?.startsWith('https://') ? product.model : '';
  const hasFrames = frames.length >= 2;
  useEffect(() => {
    if (!open || !model) return;
    let active = true;
    loadModelViewer().then(() => { if (active) setReady(true); }).catch(() => { if (active) setError(true); });
    return () => { active = false; };
  }, [open, model]);
  useEffect(() => {
    if (!open) return;
    for (const url of frames) new Image().src = url;
  }, [open, product.frames]);
  if (!model && !hasFrames) return null;
  const wrap = (next: number) => ((next % frames.length) + frames.length) % frames.length;
  return <div className="e-spin">
    <button type="button" className="e-spin-toggle" aria-expanded={open} onClick={() => setOpen(!open)}>
      {open ? 'Hide' : 'Open'} {model ? '3D viewer' : '360° view'}
    </button>
    {open && model && ready && !error && createElement('model-viewer', {
      src: model, alt: product.n + ' 3D model', 'camera-controls': '', 'touch-action': 'pan-y',
      'interaction-prompt': 'none', poster: imageUrl(product.i[0]),
      ref: (node: HTMLElement | null) => { if (node) node.onerror = () => setError(true); },
      style: { width: '100%', height: 'min(72vw, 470px)', background: '#f2f2f2' },
    })}
    {open && model && !ready && !error && <p role="status">Loading 3D viewer…</p>}
    {open && model && error && <p role="status">The 3D model is unavailable.</p>}
    {open && hasFrames && (!model || error) && <>
      <div className="e-spin-stage" aria-label="Product rotation"
        onPointerDown={event => { event.currentTarget.setPointerCapture(event.pointerId); drag.current = { x: event.clientX, frame }; }}
        onPointerMove={event => { if (drag.current) setFrame(wrap(drag.current.frame + Math.round((drag.current.x - event.clientX) / 13))); }}
        onPointerUp={() => { drag.current = undefined; }} onPointerCancel={() => { drag.current = undefined; }}>
        <img draggable={false} src={frames[frame]} alt={product.n + ' angle ' + (frame + 1)} />
      </div>
      <label>Rotate product <input type="range" min={0} max={frames.length - 1} value={frame} onChange={event => setFrame(Number(event.target.value))} /></label>
    </>}
  </div>;
}
