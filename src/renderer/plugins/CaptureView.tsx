import { useCallback, useEffect, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import type { CaptureResult } from '@shared/ipc';
import { api } from '@/bridge/api';
import { toast } from '@/ui/toast';
import { Frame, copyDataUrlImage, copyText, saveDataUrl, type PluginViewProps } from './PluginKit';

interface Region {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** 截图 / 取色 / 贴图 / OCR：抓当前主屏，在预览里拖选裁剪或点选取色，再决定复制/保存/贴图/识字 */
export function CaptureView({ close, initialTab }: PluginViewProps) {
  const [shot, setShot] = useState<CaptureResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [mode, setMode] = useState(initialTab || 'shot');
  const [region, setRegion] = useState<Region | null>(null);
  const [picked, setPicked] = useState<{ hex: string; x: number; y: number } | null>(null);
  const [ocrText, setOcrText] = useState('');
  const [busy, setBusy] = useState(false);
  const imgRef = useRef<HTMLImageElement>(null);
  const dragRef = useRef<{ x: number; y: number } | null>(null);

  const capture = useCallback(() => {
    setLoading(true);
    setError('');
    setRegion(null);
    setPicked(null);
    setOcrText('');
    void api
      .invoke('capture:screen')
      .then((result) => {
        if (!result) {
          setShot(null);
          setError('没有拿到屏幕画面（请确认没有开启全屏独占或测试模式限制）');
          return;
        }
        setShot(result);
      })
      .catch(() => setError('截屏失败：无法调用系统屏幕捕获'))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    capture();
  }, [capture]);

  const pointInImage = (clientX: number, clientY: number): { x: number; y: number } | null => {
    const img = imgRef.current;
    if (!img || !shot) return null;
    const rect = img.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const x = Math.max(0, Math.min(shot.width, Math.round(((clientX - rect.left) / rect.width) * shot.width)));
    const y = Math.max(0, Math.min(shot.height, Math.round(((clientY - rect.top) / rect.height) * shot.height)));
    return { x, y };
  };

  const sampleColor = (clientX: number, clientY: number) => {
    const point = pointInImage(clientX, clientY);
    const img = imgRef.current;
    if (!point || !img || !shot) return;
    try {
      const canvas = document.createElement('canvas');
      canvas.width = shot.width;
      canvas.height = shot.height;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.drawImage(img, 0, 0, shot.width, shot.height);
      const data = ctx.getImageData(point.x, point.y, 1, 1).data;
      const hex = `#${[data[0], data[1], data[2]].map((n) => n.toString(16).padStart(2, '0')).join('')}`;
      setPicked({ hex, x: point.x, y: point.y });
      void copyText(hex);
    } catch {
      toast('取色失败：图片尚未加载完成', { tone: 'error' });
    }
  };

  const onDown = (event: ReactPointerEvent<HTMLImageElement>) => {
    if (!shot) return;
    if (mode === 'color') {
      sampleColor(event.clientX, event.clientY);
      return;
    }
    const point = pointInImage(event.clientX, event.clientY);
    if (!point) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = point;
    setRegion({ x: point.x, y: point.y, w: 0, h: 0 });
  };

  const onMove = (event: ReactPointerEvent<HTMLImageElement>) => {
    if (!dragRef.current || !shot) return;
    const point = pointInImage(event.clientX, event.clientY);
    if (!point) return;
    const start = dragRef.current;
    setRegion({
      x: Math.min(start.x, point.x),
      y: Math.min(start.y, point.y),
      w: Math.abs(point.x - start.x),
      h: Math.abs(point.y - start.y),
    });
  };

  const onUp = () => {
    dragRef.current = null;
    setRegion((current) => (current && current.w >= 4 && current.h >= 4 ? current : null));
  };

  const getOutput = async (): Promise<{ dataUrl: string; width: number; height: number } | null> => {
    if (!shot) return null;
    if (!region || region.w < 2 || region.h < 2) {
      return { dataUrl: shot.dataUrl, width: shot.width, height: shot.height };
    }
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('图片加载失败'));
      img.src = shot.dataUrl;
    });
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(region.w));
    canvas.height = Math.max(1, Math.round(region.h));
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.drawImage(image, region.x, region.y, region.w, region.h, 0, 0, canvas.width, canvas.height);
    return { dataUrl: canvas.toDataURL('image/png'), width: canvas.width, height: canvas.height };
  };

  const copyShot = async () => {
    const out = await getOutput();
    if (out) await copyDataUrlImage(out.dataUrl);
  };

  const saveShot = async () => {
    const out = await getOutput();
    if (out) await saveDataUrl(out.dataUrl, `fudao-shot-${Date.now()}.png`, [{ name: 'PNG 图片', extensions: ['png'] }]);
  };

  const pinShot = async () => {
    const out = await getOutput();
    if (!out) return;
    const ok = await api.invoke('capture:pin', out);
    if (ok) toast('已贴到屏幕上，拖动可移动，Esc 或 × 关闭', { tone: 'success' });
    else toast('贴图失败', { tone: 'error' });
  };

  const runOcr = async () => {
    const out = await getOutput();
    if (!out) return;
    setBusy(true);
    try {
      const result = await api.invoke('ocr:recognize', { dataUrl: out.dataUrl });
      if (result.ok) {
        setOcrText(result.text);
        toast(result.text ? '识别完成' : '没有识别到文字', { tone: result.text ? 'success' : 'info' });
      } else {
        toast(result.error || 'OCR 识别失败', { tone: 'error' });
      }
    } catch {
      toast('OCR 识别失败', { tone: 'error' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Frame
      title={
        mode === 'color'
          ? '取色器'
          : mode === 'pin'
            ? '贴图置顶'
            : mode === 'ocr'
              ? 'OCR 截图识字'
              : mode === 'ruler'
                ? '屏幕标尺'
                : '截图标注'
      }
      hint={mode === 'color' ? '点一下画面取色，自动复制色值' : '在画面上拖出选区可裁剪；不选就是整屏'}
      onBack={close}
    >
      <div className="plugin-toolbar">
        <button type="button" className="tool__btn" onClick={capture} disabled={loading}>
          {loading ? '截取中…' : '重新截图'}
        </button>
        <button type="button" className="tool__btn" onClick={() => setMode('shot')} disabled={!shot}>
          框选
        </button>
        <button type="button" className="tool__btn" onClick={() => setMode('color')} disabled={!shot}>
          取色
        </button>
        <button type="button" className="tool__btn" onClick={copyShot} disabled={!shot}>
          复制
        </button>
        <button type="button" className="tool__btn" onClick={saveShot} disabled={!shot}>
          保存
        </button>
        <button type="button" className="tool__btn" onClick={pinShot} disabled={!shot}>
          贴图置顶
        </button>
        <button type="button" className="tool__btn" onClick={runOcr} disabled={!shot || busy}>
          {busy ? '识字中…' : 'OCR 识字'}
        </button>
        {region && (
          <span className="plugin-chip">
            {Math.round(region.w)} × {Math.round(region.h)}
          </span>
        )}
        {picked && (
          <span className="plugin-chip">
            <i style={{ background: picked.hex }} /> {picked.hex}（已复制）
          </span>
        )}
      </div>
      {error && <p className="plugin-error">{error}</p>}
      {shot ? (
        <div className="capture-stage">
          <img
            ref={imgRef}
            src={shot.dataUrl}
            alt="当前屏幕预览"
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
      ) : (
        <div className="plugin-empty">
          <p>{loading ? '正在读取主屏画面…' : '点「重新截图」抓一张当前屏幕'}</p>
        </div>
      )}
      {ocrText !== '' && (
        <div className="plugin-result">
          <textarea className="plugin-textarea" value={ocrText} readOnly rows={5} aria-label="OCR 识别结果" />
          <button type="button" className="tool__btn" onClick={() => copyText(ocrText)}>
            复制文字
          </button>
        </div>
      )}
      {shot && <p className="plugin-note">图片只在本地处理与保存；OCR 由 Windows 自带语言包完成。</p>}
    </Frame>
  );
}
