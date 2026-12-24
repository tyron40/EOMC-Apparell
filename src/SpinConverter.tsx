import { useEffect, useRef, useState } from 'react';

const FRAME_COUNT = 36;
const MIN_FRAMES = 12;
type Publish = (frames: Blob[], progress: (message: string) => void) => Promise<void>;
type PreviewFrame = { blob: Blob; url: string };

function waitForMedia(video: HTMLVideoElement, event: 'loadedmetadata' | 'seeked' | 'loadeddata', start: () => void) {
  return new Promise<void>((resolve, reject) => {
    const cleanup = () => {
      clearTimeout(timeout);
      video.removeEventListener(event, onReady);
      video.removeEventListener('error', onError);
    };
    const onReady = () => { cleanup(); resolve(); };
    const onError = () => { cleanup(); reject(new Error('The video could not be read. Try an MP4 exported with H.264.')); };
    const timeout = window.setTimeout(onError, 12000);
    video.addEventListener(event, onReady);
    video.addEventListener('error', onError);
    try { start(); } catch { onError(); }
  });
}

function canvasFor(width: number, height: number) {
  const canvas = document.createElement('canvas');
  const scale = Math.min(1, 1200 / Math.max(width, height));
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  return canvas;
}

function encodeFrame(canvas: HTMLCanvasElement) {
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('A frame could not be encoded.')), 'image/jpeg', 0.88);
  });
}

async function frameFromPhoto(file: File) {
  const bitmap = await createImageBitmap(file);
  try {
    const canvas = canvasFor(bitmap.width, bitmap.height);
    const context = canvas.getContext('2d')!;
    context.fillStyle = 'white';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return await encodeFrame(canvas);
  } finally {
    bitmap.close();
  }
}

// Store the generated JPEGs in a ZIP without recompressing them.
function crc32(bytes: Uint8Array) {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
  }
  return (crc ^ 0xffffffff) >>> 0;
}

async function downloadFrames(frames: PreviewFrame[]) {
  const records: BlobPart[] = [];
  const directory: BlobPart[] = [];
  let offset = 0;
  let directoryLength = 0;
  for (const [index, frame] of frames.entries()) {
    const name = new TextEncoder().encode('frame-' + String(index + 1).padStart(2, '0') + '.jpg');
    const data = new Uint8Array(await frame.blob.arrayBuffer());
    const crc = crc32(data);
    const local = new ArrayBuffer(30);
    const l = new DataView(local);
    l.setUint32(0, 0x04034b50, true); l.setUint16(4, 20, true); l.setUint16(12, 33, true);
    l.setUint32(14, crc, true); l.setUint32(18, data.length, true); l.setUint32(22, data.length, true);
    l.setUint16(26, name.length, true);
    records.push(local, name, data);
    const entry = new ArrayBuffer(46);
    const c = new DataView(entry);
    c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(14, 33, true);
    c.setUint32(16, crc, true); c.setUint32(20, data.length, true); c.setUint32(24, data.length, true);
    c.setUint16(28, name.length, true); c.setUint32(42, offset, true);
    directory.push(entry, name);
    offset += 30 + name.length + data.length;
    directoryLength += 46 + name.length;
  }
  const end = new ArrayBuffer(22);
  const e = new DataView(end);
  e.setUint32(0, 0x06054b50, true); e.setUint16(8, frames.length, true); e.setUint16(10, frames.length, true);
  e.setUint32(12, directoryLength, true); e.setUint32(16, offset, true);
  const url = URL.createObjectURL(new Blob([...records, ...directory, end], { type: 'application/zip' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'eomc-turntable-frames.zip';
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export default function SpinConverter({ publish, productName, published = false }: {
  publish?: Publish; productName?: string; published?: boolean;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const previewUrls = useRef<string[]>([]);
  const revision = useRef(0);
  const pointerStart = useRef<{ x: number; frame: number } | null>(null);
  const [mode, setMode] = useState<'video' | 'photos'>('video');
  const [source, setSource] = useState('');
  const [duration, setDuration] = useState(0);
  const [start, setStart] = useState(0);
  const [end, setEnd] = useState(0);
  const [photos, setPhotos] = useState<File[]>([]);
  const [frames, setFrames] = useState<PreviewFrame[]>([]);
  const [frameIndex, setFrameIndex] = useState(0);
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => () => { if (source) URL.revokeObjectURL(source); }, [source]);
  useEffect(() => {
    return () => {
      revision.current++;
      previewUrls.current.forEach(url => URL.revokeObjectURL(url));
    };
  }, []);

  const clearPreview = () => {
    previewUrls.current.forEach(url => URL.revokeObjectURL(url));
    previewUrls.current = [];
    setFrames([]);
    setFrameIndex(0);
    setConfirmed(false);
  };

  const build = async () => {
    clearPreview();
    setBusy(true);
    setMessage('');
    const job = ++revision.current;
    const blobs: Blob[] = [];
    try {
      if (mode === 'photos') {
        if (photos.length < MIN_FRAMES || photos.length > 72) throw new Error('Choose 12 to 72 numbered photos from one full turn.');
        if (new Set(photos.map(file => file.name.toLowerCase())).size !== photos.length) throw new Error('Give each frame a unique numbered filename.');
        for (const [index, file] of photos.entries()) {
          if (job !== revision.current) return;
          setMessage('Processing photo ' + (index + 1) + ' of ' + photos.length + '…');
          blobs.push(await frameFromPhoto(file));
        }
      } else {
        const video = videoRef.current;
        if (!video || !duration || start < 0 || end > duration || end - start < 1) throw new Error('Select at least one second containing exactly one complete turn.');
        video.pause();
        const canvas = canvasFor(video.videoWidth, video.videoHeight);
        const context = canvas.getContext('2d')!;
        for (let index = 0; index < FRAME_COUNT; index++) {
          if (job !== revision.current) return;
          setMessage('Extracting frame ' + (index + 1) + ' of ' + FRAME_COUNT + '…');
          const at = start + (end - start) * index / FRAME_COUNT;
          if (Math.abs(video.currentTime - at) > 0.001 || video.seeking) await waitForMedia(video, 'seeked', () => { video.currentTime = at; });
          if (video.readyState < 2) await waitForMedia(video, 'loadeddata', () => {});
          context.drawImage(video, 0, 0, canvas.width, canvas.height);
          blobs.push(await encodeFrame(canvas));
        }
      }
      if (job !== revision.current) return;
      const fingerprints = await Promise.all(blobs.map(async blob => {
        const bytes = new Uint8Array(await blob.arrayBuffer());
        return bytes.length + ':' + crc32(bytes);
      }));
      if (job !== revision.current) return;
      if (new Set(fingerprints).size < blobs.length) throw new Error('Some frames are identical. Remove the repeated start/end photo or trim the stationary part of the video.');
      const result = blobs.map(blob => ({ blob, url: URL.createObjectURL(blob) }));
      previewUrls.current = result.map(frame => frame.url);
      setFrames(result);
      setMessage('Preview ready. Drag through the full spin before syncing.');
    } catch (error) {
      if (job === revision.current) setMessage(error instanceof Error ? error.message : 'The capture could not be converted.');
    } finally {
      if (job === revision.current) setBusy(false);
    }
  };

  const sync = async () => {
    if (!publish || !confirmed || frames.length < MIN_FRAMES || busy) return;
    setBusy(true);
    try {
      await publish(frames.map(frame => frame.blob), setMessage);
      setMessage(published ? 'Spin synced to ' + productName + '.' : 'Spin saved to ' + productName + '. Publish the product to show it to shoppers.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Sync failed. Your preview is still available to retry.');
    } finally {
      setBusy(false);
    }
  };

  return <section className="e-spin-converter">
    <h3>360° turntable converter</h3>
    <p>Use a full turn of the garment on a ghost mannequin. Keep the camera fixed and remove visible supports in the source capture. For video, turn at a steady speed so the extracted frames are evenly spaced.</p>
    <div className="e-admin-actions">
      <button type="button" disabled={busy} aria-pressed={mode === 'video'} onClick={() => { setMode('video'); clearPreview(); }}>Turntable video</button>
      <button type="button" disabled={busy} aria-pressed={mode === 'photos'} onClick={() => { setMode('photos'); clearPreview(); }}>Numbered photos</button>
    </div>
    {mode === 'video' ? <>
      <label className="e-admin-field">Video of one full turn
        <input type="file" accept="video/*,.mov,.mp4" disabled={busy} onChange={event => {
          clearPreview(); setMessage(''); setDuration(0);
          const file = event.currentTarget.files?.[0];
          setSource(file ? URL.createObjectURL(file) : '');
        }} />
      </label>
      {source && <video key={source} className="e-spin-source" ref={videoRef} src={source} muted playsInline controls={!busy} preload="metadata"
        onLoadedMetadata={event => {
          const seconds = event.currentTarget.duration;
          if (Number.isFinite(seconds)) { setDuration(seconds); setStart(0); setEnd(seconds); }
          else setMessage('Choose a video with a fixed duration.');
        }} onError={() => setMessage('This browser could not read the video. Try an H.264 MP4.')} />}
      {duration > 0 && <div className="e-admin-grid">
        <label className="e-admin-field">Front-facing start (seconds)<input type="number" min={0} max={duration} step="any" value={start} disabled={busy} onChange={event => { setStart(event.currentTarget.valueAsNumber || 0); clearPreview(); }} /></label>
        <label className="e-admin-field">One full turn ends (seconds)<input type="number" min={0} max={duration} step="any" value={end} disabled={busy} onChange={event => { setEnd(event.currentTarget.valueAsNumber || 0); clearPreview(); }} /></label>
      </div>}
    </> : <label className="e-admin-field">12–72 photos, named in rotation order
      <input type="file" multiple accept="image/jpeg,image/png,image/webp,image/avif" disabled={busy} onChange={event => {
        clearPreview(); setMessage('');
        setPhotos(Array.from(event.currentTarget.files || []).sort((first, second) => first.name.localeCompare(second.name, undefined, { numeric: true })));
      }} />
      {photos.length > 0 && <span>{photos.length} selected</span>}
    </label>}
    <button type="button" disabled={busy || (mode === 'video' ? duration <= 0 : photos.length < MIN_FRAMES)} onClick={() => void build()}>Convert and preview</button>
    {frames.length > 0 && <>
      <div className="e-spin-stage e-spin-converter-preview"
        onPointerDown={event => { if (!event.isPrimary) return; event.currentTarget.setPointerCapture(event.pointerId); pointerStart.current = { x: event.clientX, frame: frameIndex }; }}
        onPointerMove={event => {
          if (!pointerStart.current || !event.isPrimary) return;
          const next = pointerStart.current.frame - Math.round((event.clientX - pointerStart.current.x) / 12);
          setFrameIndex((next % frames.length + frames.length) % frames.length);
        }}
        onLostPointerCapture={() => { pointerStart.current = null; }}>
        <img src={frames[frameIndex].url} alt={'Turntable preview frame ' + (frameIndex + 1)} draggable={false} />
      </div>
      <label className="e-admin-field">Frame {frameIndex + 1} of {frames.length}
        <input type="range" min={0} max={frames.length - 1} value={frameIndex} onChange={event => setFrameIndex(Number(event.currentTarget.value))} />
      </label>
      <div className="e-admin-actions">
        <button type="button" disabled={busy} onClick={() => { setFrames([...frames.slice(frameIndex), ...frames.slice(0, frameIndex)]); setFrameIndex(0); setConfirmed(false); }}>Use this angle as front</button>
        <button type="button" disabled={busy} onClick={() => { setFrames([frames[0], ...frames.slice(1).reverse()]); setFrameIndex(0); setConfirmed(false); }}>Reverse direction</button>
        <button type="button" disabled={busy} onClick={() => { void downloadFrames(frames).catch(() => setMessage('The frame ZIP could not be downloaded.')); }}>Download frames ZIP</button>
      </div>
      {publish && <>
        <label><input type="checkbox" checked={confirmed} disabled={busy} onChange={event => setConfirmed(event.currentTarget.checked)} /> I checked this shows one complete turn of the same garment.</label>
        <div className="e-admin-actions"><button type="button" disabled={busy || !confirmed} onClick={() => void sync()}>Sync to {productName}</button></div>
      </>}
    </>}
    {message && <p className="e-admin-feedback" role="status">{message}</p>}
  </section>;
}
