import { useCallback, useEffect, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import type { CaptureResult } from '@shared/ipc';
import { api } from '@/bridge/api';
import { toast } from '@/ui/toast';
import { Frame, loadImage, saveDataUrl, type PluginViewProps } from './PluginKit';

interface Region {
  x: number;
  y: number;
  w: number;
  h: number;
}

function overlapHeight(a: HTMLImageElement, b: HTMLImageElement): number {
  const w = Math.min(a.naturalWidth, b.naturalWidth);
  const minH = Math.min(a.naturalHeight, b.naturalHeight);
  if (w < 8 || minH < 40) return 0;
  const canvasA = document.createElement('canvas');
  canvasA.width = w;
  canvasA.height = a.naturalHeight;
  const ctxA = canvasA.getContext('2d', { willReadFrequently: true });
  const canvasB = document.createElement('canvas');
  canvasB.width = w;
  canvasB.height = b.naturalHeight;
  const ctxB = canvasB.getContext('2d', { willReadFrequently: true });
  if (!ctxA || !ctxB) return 0;
  ctxA.drawImage(a, 0, 0);
  ctxB.drawImage(b, 0, 0);
  const dataA = ctxA.getImageData(0, 0, w, a.naturalHeight).data;
  const dataB = ctxB.getImageData(0, 0, w, b.naturalHeight).data;
  const maxOverlap = Math.floor(minH * 0.85);
  const minOverlap = Math.floor(minH * 0.08);
  const rowStep = Math.max(1, Math.floor(maxOverlap / 14));
  const colStep = Math.max(1, Math.floor(w / 36));
  for (let overlap = maxOverlap; overlap >= minOverlap; overlap -= 6) {
    let diff = 0;
    let samples = 0;
    for (let row = 0; row < overlap; row += rowStep) {
      const rowA = a.naturalHeight - overlap + row;
      const rowB = row;
      for (let x = 0; x < w; x += colStep) {
        const ia = (rowA * w + x) * 4;
        const ib = (rowB * w + x) * 4;
        diff += Math.abs(dataA[ia] - dataB[ib]) + Math.abs(dataA[ia + 1] - dataB[ib + 1]) + Math.abs(dataA[ia + 2] - dataB[ib + 2]);
        samples += 3;
      }
    }
    if (samples > 0 && diff / samples < 11) return overlap;
  }
  return 0;
}

async function stitchFrames(frames: string[]): Promise<string> {
  const images = await Promise.all(frames.map((frame) => loadImage(frame)));
  const width = Math.max(...images.map((image) => image.naturalWidth));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = Math.min(30000, images.reduce((sum, image) => sum + image.naturalHeight, 0));
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('无法创建画布');
  let y = 0;
  for (let i = 0; i < images.length; i += 1) {
    const image = images[i];
    const overlap = i === 0 ? 0 : overlapHeight(images[i - 1], image);
    const drawY = Math.max(0, y - overlap);
    if (drawY + image.naturalHeight > canvas.height) break;
    ctx.drawImage(image, Math.round((width - image.naturalWidth) / 2), drawY);
    y = drawY + image.naturalHeight;
  }
  if (y < canvas.height) {
    const cropped = document.createElement('canvas');
    cropped.width = width;
    cropped.height = Math.max(1, y);
    cropped.getContext('2d')?.drawImage(canvas, 0, 0);
    return cropped.toDataURL('image/png');
  }
  return canvas.toDataURL('image/png');
}

/** 自动滚动截长图：选区域 → 自动隐藏面板、向区域中心发滚轮 → 多帧裁剪拼接 */
export function LongShotView({ close }: PluginViewProps) {
  const [shot, setShot] = useState<CaptureResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [region, setRegion] = useState<Region | null>(null);
  const [frames, setFrames] = useState('4');
  const [busy, setBusy] = useState(false);
  const [resultUrl, setResultUrl] = useState('');
  const [error, setError] = useState('');
  const imgRef = useRef<HTMLImageElement>(null);
  const dragRef = useRef<{ x: number; y: number } | null>(null);

  const capture = useCallback(() => {
    setLoading(true);
    setError('');
    setRegion(null);
    setResultUrl('');
    void api
      .invoke('capture:screen')
      .then((result) => {
        if (result) setShot(result);
        else setError('没拿到屏幕画面，请确认没有开启独占全屏');
      })
      .catch(() => setError('截屏失败'))
      .finally(() => setLoading(false));
  }, []);
  useEffect(() => capture(), [capture]);

  const point = (clientX: number, clientY: number) => {
    const img = imgRef.current;
    if (!img || !shot) return null;
    const rect = img.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    return {
      x: Math.max(0, Math.min(shot.width, Math.round(((clientX - rect.left) / rect.width) * shot.width))),
      y: Math.max(0, Math.min(shot.height, Math.round(((clientY - rect.top) / rect.height) * shot.height))),
    };
  };
  const onDown = (event: ReactPointerEvent<HTMLImageElement>) => {
    const p = point(event.clientX, event.clientY);
    if (!p) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = p;
    setRegion({ x: p.x, y: p.y, w: 0, h: 0 });
  };
  const onMove = (event: ReactPointerEvent<HTMLImageElement>) => {
    if (!dragRef.current) return;
    const p = point(event.clientX, event.clientY);
    if (!p) return;
    const start = dragRef.current;
    setRegion({
      x: Math.min(start.x, p.x),
      y: Math.min(start.y, p.y),
      w: Math.abs(p.x - start.x),
      h: Math.abs(p.y - start.y),
    });
  };
  const onUp = () => {
    dragRef.current = null;
    setRegion((current) => (current && current.w >= 30 && current.h >= 30 ? current : null));
  };

  const run = async () => {
    if (!shot || busy) return;
    setBusy(true);
    setError('');
    setResultUrl('');
    try {
      const rect = region
        ? { x: region.x / shot.width, y: region.y / shot.height, w: region.w / shot.width, h: region.h / shot.height }
        : { x: 0.08, y: 0.1, w: 0.84, h: 0.62 };
      const count = Math.max(2, Math.min(10, Math.round(Number(frames) || 4)));
      const result = await api.invoke('capture:long', { rect, frames: count });
      if (!result.ok || result.frames.length < 2) {
        setError(result.error || '自动截长图失败');
        return;
      }
      const stitched = await stitchFrames(result.frames);
      setResultUrl(stitched);
      toast(`已拼接 ${result.frames.length} 帧长图`, { tone: 'success' });
    } catch (err) {
      setError(err instanceof Error ? err.message : '自动截长图失败');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Frame title="截长图（自动滚动）" hint="先切到要截取的网页/文档窗口，再回来点开始；会自动隐藏面板并滚动截取" onBack={close}>
      <div className="plugin-toolbar">
        <button type="button" className="tool__btn" onClick={capture} disabled={loading || busy}>{loading ? '读取中…' : '重新截屏'}</button>
        <label className="plugin-field">滚动帧数
          <input className="tool__input" value={frames} inputMode="numeric" onChange={(event) => setFrames(event.target.value.replace(/[^\d]/g, ''))} />
        </label>
        <button type="button" className="tool__btn btn--primary" onClick={run} disabled={!shot || busy}>{busy ? '滚动截图中…' : '开始自动截长图'}</button>
        {frames && <span className="plugin-chip">{Math.max(2, Math.min(10, Number(frames) || 4))} 帧</span>}
      </div>
      {error && <p className="plugin-error">{error}</p>}
      {!resultUrl && shot && (
        <div className="capture-stage">
          <img
            ref={imgRef}
            src={shot.dataUrl}
            alt="屏幕预览"
            draggable={false}
            onPointerDown={onDown}
            onPointerMove={onMove}
            onPointerUp={onUp}
            onPointerCancel={onUp}
          />
          {region && region.w > 1 && region.h > 1 && (
            <span
              className="capture-selection"
              style={{
                left: `${(region.x / shot.width) * 100}%`,
                top: `${(region.y / shot.height) * 100}%`,
                width: `${(region.w / shot.width) * 100}%`,
                height: `${(region.h / shot.height) * 100}%`,
              }}
            />
          )}
        </div>
      )}
      {!region && shot && !resultUrl && <p className="plugin-note">在预览里拖出一个区域（不选则使用屏幕中间偏上的默认区域）。</p>}
      {resultUrl && (
        <>
          <div className="plugin-toolbar">
            <button type="button" className="tool__btn" onClick={() => saveDataUrl(resultUrl, `fudao-longshot-${Date.now()}.png`, [{ name: 'PNG 图片', extensions: ['png'] }])}>
              保存长图 PNG
            </button>
            <button type="button" className="tool__btn" onClick={() => { setResultUrl(''); }}>重新截取</button>
          </div>
          <div className="image-preview"><img src={resultUrl} alt="长图结果" /></div>
        </>
      )}
      <p className="plugin-note">自动滚动会把滚轮发到区域中心，目标窗口需要在鼠标下方；某些应用不响应或滚动步长异常时，请改用「图片拼接 / 九宫格」手动拼长图。</p>
    </Frame>
  );
}
