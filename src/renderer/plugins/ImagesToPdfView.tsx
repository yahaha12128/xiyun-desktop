import { useState } from 'react';
import { PDFDocument } from 'pdf-lib';
import { api } from '@/bridge/api';
import { toast } from '@/ui/toast';
import { Frame, fileToDataUrl, loadImage, type PluginViewProps } from './PluginKit';
import './toolsNew.css';

interface ImageItem {
  id: string;
  name: string;
  url: string;
  width: number;
  height: number;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}

const SIZES: Record<string, [number, number]> = {
  a4: [595.28, 841.89],
  letter: [612, 792],
  original: [0, 0],
};

/** 图片转 PDF：多图排序、纸张/方向/边距，合并导出 PDF */
export function ImagesToPdfView({ close }: PluginViewProps) {
  const [items, setItems] = useState<ImageItem[]>([]);
  const [pageSize, setPageSize] = useState('a4');
  const [orientation, setOrientation] = useState('auto');
  const [marginMm, setMarginMm] = useState(10);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const pick = async (files: FileList | null) => {
    const list = Array.from(files || []).filter((f) => /image\/(jpeg|png)/.test(f.type));
    if (!list.length) return;
    setError('');
    setBusy(true);
    try {
      const next: ImageItem[] = [];
      for (const file of list.slice(0, 100)) {
        const url = await fileToDataUrl(file);
        const img = await loadImage(url);
        next.push({ id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, name: file.name, url, width: img.naturalWidth, height: img.naturalHeight });
      }
      setItems((prev) => [...prev, ...next]);
    } catch {
      setError('读取图片失败');
    } finally {
      setBusy(false);
    }
  };

  const move = (index: number, delta: number) => {
    setItems((prev) => {
      const next = [...prev];
      const target = index + delta;
      if (target < 0 || target >= next.length) return prev;
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  };

  const exportPdf = async () => {
    if (!items.length) return;
    setBusy(true);
    setError('');
    try {
      const pdf = await PDFDocument.create();
      const margin = Math.max(0, Math.min(50, Number(marginMm) || 0)) * 72 / 25.4;
      for (const item of items) {
        let embedded;
        try {
          const bytes = await fetch(item.url).then((r) => r.arrayBuffer());
          if (/\.png$/i.test(item.name) || item.url.startsWith('data:image/png')) embedded = await pdf.embedPng(bytes);
          else embedded = await pdf.embedJpg(bytes);
        } catch {
          throw new Error(`图片格式不支持（仅支持 JPG/PNG）：${item.name}`);
        }
        let pw: number;
        let ph: number;
        if (pageSize === 'original') {
          const max = 841.89;
          const scale = Math.min(1, max / Math.max(embedded.width, embedded.height));
          pw = embedded.width * scale;
          ph = embedded.height * scale;
        } else {
          let [w, h] = SIZES[pageSize] || SIZES.a4;
          const isLandscape = orientation === 'landscape' || (orientation === 'auto' && embedded.width > embedded.height);
          if (isLandscape) [pw, ph] = [h, w]; else [pw, ph] = [w, h];
        }
        const page = pdf.addPage([pw, ph]);
        const availableW = Math.max(1, pw - margin * 2);
        const availableH = Math.max(1, ph - margin * 2);
        const scale = Math.min(availableW / embedded.width, availableH / embedded.height);
        const dw = embedded.width * scale;
        const dh = embedded.height * scale;
        page.drawImage(embedded, { x: (pw - dw) / 2, y: (ph - dh) / 2, width: dw, height: dh });
      }
      const bytes = await pdf.save();
      const path = await api.invoke('files:save', {
        name: `fudao-images-${new Date().toISOString().slice(0, 10)}.pdf`,
        dataBase64: bytesToBase64(bytes),
        filters: [{ name: 'PDF', extensions: ['pdf'] }],
      });
      if (path) toast(`已导出 ${items.length} 张图片到 PDF`, { tone: 'success' });
    } catch (err) {
      setError(err instanceof Error ? err.message : '图片转 PDF 失败');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Frame title="图片转 PDF" onBack={close}>
      <div className="plugin-toolbar">
        <label className="tool__btn btn--primary invoice-pick">
          {busy ? '处理中…' : '选择图片（JPG/PNG）'}
          <input type="file" accept="image/jpeg,image/png" multiple disabled={busy} onChange={(event) => { const files = event.target.files; void pick(files); event.target.value = ''; }} />
        </label>
        {items.length > 0 && <button type="button" className="tool__btn" onClick={() => setItems([])} disabled={busy}>清空</button>}
        {items.length > 0 && <button type="button" className="tool__btn" onClick={() => void exportPdf()} disabled={busy}>{busy ? '生成中…' : `导出 PDF（${items.length} 页）`}</button>}
      </div>
      <div className="scan-controls">
        <label>纸张
          <select className="tool__input" value={pageSize} onChange={(e) => setPageSize(e.target.value)}>
            <option value="a4">A4</option>
            <option value="letter">Letter</option>
            <option value="original">图片原尺寸</option>
          </select>
        </label>
        <label>方向
          <select className="tool__input" value={orientation} onChange={(e) => setOrientation(e.target.value)} disabled={pageSize === 'original'}>
            <option value="auto">自动</option>
            <option value="portrait">竖向</option>
            <option value="landscape">横向</option>
          </select>
        </label>
        <label>页边距 mm
          <input className="tool__input stamp-num" type="number" min={0} max={50} value={marginMm} onChange={(e) => setMarginMm(Number(e.target.value))} />
        </label>
      </div>
      {error && <p className="plugin-error">{error}</p>}
      {!items.length && <p className="plugin-note">按选择的顺序生成 PDF，每张图片一页；可上下调整顺序，支持 A4 / Letter / 原尺寸和页边距。</p>}
      <div className="scan-list">
        {items.map((item, index) => (
          <div className="scan-item" key={item.id}>
            <div className="scan-item__media"><img src={item.url} alt={item.name} /></div>
            <div className="scan-item__info">
              <b>{index + 1}. {item.name}</b>
              <small>{item.width}×{item.height}</small>
              <div className="rec-item__actions">
                <button type="button" className="tool__btn" onClick={() => move(index, -1)} disabled={index === 0 || busy}>上移</button>
                <button type="button" className="tool__btn" onClick={() => move(index, 1)} disabled={index === items.length - 1 || busy}>下移</button>
                <button type="button" className="tool__btn rec-delete" onClick={() => setItems((prev) => prev.filter((x) => x.id !== item.id))} disabled={busy}>移除</button>
              </div>
            </div>
          </div>
        ))}
      </div>
    </Frame>
  );
}
