import { useEffect, useState } from 'react';
import { PDFDocument } from 'pdf-lib';
import { api } from '@/bridge/api';
import { toast } from '@/ui/toast';
import { Frame, fileToDataUrl, loadImage, saveDataUrl, type PluginViewProps } from './PluginKit';
import './toolsNew.css';

interface ScanSource {
  id: string;
  name: string;
  orig: string;
}

interface ScanOutput {
  id: string;
  name: string;
  orig: string;
  out: string;
  width: number;
  height: number;
}

interface EnhanceOptions {
  rotate: number;
  gray: boolean;
  strength: number;
}

async function enhanceImage(url: string, opts: EnhanceOptions): Promise<{ dataUrl: string; width: number; height: number }> {
  const img = await loadImage(url);
  const rotate = ((opts.rotate % 360) + 360) % 360;
  const swap = rotate === 90 || rotate === 270;
  const width = swap ? img.naturalHeight : img.naturalWidth;
  const height = swap ? img.naturalWidth : img.naturalHeight;
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, width);
  canvas.height = Math.max(1, height);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('无法创建画布');
  ctx.save();
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.rotate((rotate * Math.PI) / 180);
  ctx.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2);
  ctx.restore();
  const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const data = imageData.data;
  // luminance histogram for auto levels (1% / 99%)
  const hist = new Uint32Array(256);
  for (let i = 0; i < data.length; i += 4) {
    const lum = Math.round(0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]);
    hist[lum] += 1;
  }
  const total = data.length / 4;
  const lowTarget = total * 0.01;
  const highTarget = total * 0.99;
  let acc = 0;
  let low = 0;
  let high = 255;
  for (let v = 0; v < 256; v += 1) {
    acc += hist[v];
    if (acc >= lowTarget) { low = v; break; }
  }
  acc = 0;
  for (let v = 0; v < 256; v += 1) {
    acc += hist[v];
    if (acc >= highTarget) { high = v; break; }
  }
  if (high <= low + 4) { low = 0; high = 255; }
  const strength = Math.max(0, Math.min(1, opts.strength / 100));
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    let nr = Math.max(0, Math.min(255, ((r - low) / (high - low)) * 255));
    let ng = Math.max(0, Math.min(255, ((g - low) / (high - low)) * 255));
    let nb = Math.max(0, Math.min(255, ((b - low) / (high - low)) * 255));
    if (opts.gray) {
      const lum = 0.299 * nr + 0.587 * ng + 0.114 * nb;
      // gentle contrast curve for document text
      const curved = Math.max(0, Math.min(255, ((lum - 128) * 1.18) + 128));
      nr = curved;
      ng = curved;
      nb = curved;
    }
    data[i] = Math.round(r + (nr - r) * strength);
    data[i + 1] = Math.round(g + (ng - g) * strength);
    data[i + 2] = Math.round(b + (nb - b) * strength);
  }
  ctx.putImageData(imageData, 0, 0);
  return { dataUrl: canvas.toDataURL('image/png'), width: canvas.width, height: canvas.height };
}

function base64Bytes(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}

/** 扫描件增强：自动色阶、黑白文档模式、旋转、多页合并导出 PDF */
export function ScanEnhanceView({ close }: PluginViewProps) {
  const [sources, setSources] = useState<ScanSource[]>([]);
  const [outputs, setOutputs] = useState<ScanOutput[]>([]);
  const [rotate, setRotate] = useState(0);
  const [gray, setGray] = useState(false);
  const [strength, setStrength] = useState(75);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!sources.length) {
      setOutputs([]);
      return undefined;
    }
    let alive = true;
    setBusy(true);
    void (async () => {
      try {
        const out: ScanOutput[] = [];
        for (const src of sources) {
          const result = await enhanceImage(src.orig, { rotate, gray, strength });
          out.push({ id: src.id, name: src.name, orig: src.orig, out: result.dataUrl, width: result.width, height: result.height });
        }
        if (alive) {
          setOutputs(out);
          setError('');
        }
      } catch (err) {
        if (alive) setError(err instanceof Error ? err.message : '图片处理失败');
      } finally {
        if (alive) setBusy(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [sources, rotate, gray, strength]);

  const pick = async (files: FileList | null) => {
    const list = Array.from(files || []).slice(0, 30);
    if (!list.length) return;
    setError('');
    setBusy(true);
    try {
      const next = [...sources];
      for (const file of list) {
        if (!file.type.startsWith('image/')) continue;
        const orig = await fileToDataUrl(file);
        next.push({ id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, name: file.name, orig });
      }
      setSources(next);
    } catch {
      setError('读取图片失败');
    } finally {
      setBusy(false);
    }
  };

  const exportPdf = async () => {
    if (!outputs.length) return;
    setBusy(true);
    setError('');
    try {
      const pdf = await PDFDocument.create();
      for (const item of outputs) {
        const png = await pdf.embedPng(item.out);
        const page = pdf.addPage([png.width, png.height]);
        page.drawImage(png, { x: 0, y: 0, width: png.width, height: png.height });
      }
      const bytes = await pdf.save();
      const path = await api.invoke('files:save', {
        name: `fudao-scan-${new Date().toISOString().slice(0, 10)}.pdf`,
        dataBase64: base64Bytes(bytes),
        filters: [{ name: 'PDF', extensions: ['pdf'] }],
      });
      if (path) toast(`已导出 PDF 到 ${path}`, { tone: 'success' });
    } catch (err) {
      setError(err instanceof Error ? err.message : '导出 PDF 失败');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Frame title="扫描件增强" hint="自动色阶 / 黑白文档 / 旋转 / 合并导出 PDF" onBack={close}>
      <div className="plugin-toolbar">
        <label className="tool__btn btn--primary invoice-pick">
          {busy ? '处理中…' : '选择扫描图片'}
          <input type="file" accept="image/*" multiple disabled={busy} onChange={(event) => { const files = event.target.files; void pick(files); event.target.value = ''; }} />
        </label>
        {sources.length > 0 && <button type="button" className="tool__btn" onClick={() => setSources([])} disabled={busy}>清空</button>}
        {outputs.length > 0 && <button type="button" className="tool__btn btn--primary" onClick={() => void exportPdf()} disabled={busy}>合并导出 PDF</button>}
      </div>
      <div className="scan-controls">
        <label>旋转
          <select className="tool__input" value={rotate} onChange={(event) => setRotate(Number(event.target.value))}>
            {[0, 90, 180, 270].map((deg) => <option key={deg} value={deg}>{deg}°</option>)}
          </select>
        </label>
        <label><input type="checkbox" checked={gray} onChange={(event) => setGray(event.target.checked)} /> 黑白文档</label>
        <label>增强强度
          <input type="range" min="0" max="100" value={strength} onChange={(event) => setStrength(Number(event.target.value))} />
          <span>{strength}%</span>
        </label>
      </div>
      {error && <p className="plugin-error">{error}</p>}
      {!sources.length && <p className="plugin-note">选择纸质材料拍照或扫描图，自动拉正、增强对比度、去除灰底；可多页合成一个 PDF。</p>}
      <div className="scan-list">
        {outputs.map((item) => (
          <div className="scan-item" key={item.id}>
            <div className="scan-item__media">
              <img src={item.out} alt={item.name} />
            </div>
            <div className="scan-item__info">
              <b title={item.name}>{item.name}</b>
              <small>{item.width}×{item.height}</small>
              <div className="rec-item__actions">
                <button type="button" className="tool__btn" onClick={() => void saveDataUrl(item.out, item.name.replace(/\.[^.]+$/, '') + '-enhanced.png', [{ name: 'PNG 图片', extensions: ['png'] }])}>保存 PNG</button>
                <button type="button" className="tool__btn rec-delete" onClick={() => setSources((prev) => prev.filter((src) => src.id !== item.id))} disabled={busy}>移除</button>
              </div>
            </div>
          </div>
        ))}
      </div>
    </Frame>
  );
}
