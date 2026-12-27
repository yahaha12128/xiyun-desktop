import { useEffect, useRef, useState } from 'react';
import { PDFDocument, degrees } from 'pdf-lib';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { api } from '@/bridge/api';
import { toast } from '@/ui/toast';
import { Frame, fileToDataUrl, type PluginViewProps } from './PluginKit';
import './toolsNew.css';

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}

/** PDF 盖章：选择 PDF 和透明 PNG 印章，定位后批量导出 */
export function PdfStampView({ close }: PluginViewProps) {
  const [pdfName, setPdfName] = useState('');
  const [stampUrl, setStampUrl] = useState('');
  const [pageCount, setPageCount] = useState(0);
  const [pageNo, setPageNo] = useState(1);
  const [allPages, setAllPages] = useState(false);
  const [xPct, setXPct] = useState(62);
  const [yPct, setYPct] = useState(68);
  const [widthPct, setWidthPct] = useState(20);
  const [opacity, setOpacity] = useState(0.9);
  const [rotate, setRotate] = useState(0);
  const [previewUrl, setPreviewUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const pdfBytesRef = useRef<Uint8Array | null>(null);
  const stampBytesRef = useRef<Uint8Array | null>(null);
  const stampNameRef = useRef('stamp.png');

  const pickPdf = async (file: File | undefined) => {
    if (!file) return;
    setError('');
    setPreviewUrl('');
    setPageCount(0);
    setPageNo(1);
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const pdfjs = await import('pdfjs-dist');
      pdfjs.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;
      const doc = await pdfjs.getDocument({ data: bytes.slice() }).promise;
      pdfBytesRef.current = bytes;
      setPdfName(file.name);
      setPageCount(doc.numPages);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'PDF 读取失败');
    }
  };

  const pickStamp = async (file: File | undefined) => {
    if (!file) return;
    try {
      const dataUrl = await fileToDataUrl(file);
      const bytes = new Uint8Array(await file.arrayBuffer());
      stampBytesRef.current = bytes;
      stampNameRef.current = file.name;
      setStampUrl(dataUrl);
      setError('');
    } catch {
      setError('印章图片读取失败');
    }
  };

  useEffect(() => {
    if (!pdfBytesRef.current || !pageCount) return undefined;
    let alive = true;
    void (async () => {
      try {
        const pdfjs = await import('pdfjs-dist');
        pdfjs.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;
        const doc = await pdfjs.getDocument({ data: pdfBytesRef.current!.slice() }).promise;
        const page = await doc.getPage(Math.min(Math.max(1, pageNo), pageCount));
        const viewport = page.getViewport({ scale: 1.35 });
        const canvas = document.createElement('canvas');
        canvas.width = Math.ceil(viewport.width);
        canvas.height = Math.ceil(viewport.height);
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('无法渲染 PDF');
        await page.render({ canvasContext: ctx, viewport }).promise;
        if (alive) setPreviewUrl(canvas.toDataURL('image/png'));
      } catch (err) {
        if (alive) setError(err instanceof Error ? err.message : 'PDF 预览失败');
      }
    })();
    return () => {
      alive = false;
    };
  }, [pageCount, pageNo, pdfName]);

  const exportPdf = async () => {
    if (!pdfBytesRef.current || !stampBytesRef.current) return;
    setBusy(true);
    setError('');
    try {
      const pdf = await PDFDocument.load(pdfBytesRef.current);
      const stamp = await pdf.embedPng(stampBytesRef.current);
      const pages = pdf.getPages();
      const targets = allPages ? pages : [pages[Math.min(Math.max(1, pageNo), pages.length) - 1]];
      for (const page of targets) {
        if (!page) continue;
        const { width: pw, height: ph } = page.getSize();
        const width = (pw * widthPct) / 100;
        const height = (width * stamp.height) / stamp.width;
        const x = (pw * xPct) / 100;
        const top = (ph * yPct) / 100;
        const y = Math.max(-height, Math.min(ph, ph - top - height));
        page.drawImage(stamp, { x, y, width, height, opacity, rotate: degrees(rotate) });
      }
      const bytes = await pdf.save();
      const path = await api.invoke('files:save', {
        name: pdfName.replace(/\.pdf$/i, '') + '-stamped.pdf',
        dataBase64: bytesToBase64(bytes),
        filters: [{ name: 'PDF', extensions: ['pdf'] }],
      });
      if (path) toast(`已导出到 ${path}`, { tone: 'success' });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'PDF 盖章失败');
    } finally {
      setBusy(false);
    }
  };

  const clampPage = (value: number) => Math.max(1, Math.min(pageCount || 1, Number(value) || 1));

  return (
    <Frame title="PDF 盖章" onBack={close}>
      <div className="plugin-toolbar">
        <label className="tool__btn invoice-pick">
          {pdfName ? `已选 PDF：${pdfName}` : '选择 PDF 文件'}
          <input type="file" accept=".pdf" onChange={(event) => { const f = event.target.files?.[0]; event.target.value = ''; void pickPdf(f); }} />
        </label>
        <label className="tool__btn invoice-pick">
          {stampUrl ? '更换印章 PNG' : '选择印章 PNG'}
          <input type="file" accept="image/png" onChange={(event) => { const f = event.target.files?.[0]; event.target.value = ''; void pickStamp(f); }} />
        </label>
      </div>
      {pageCount > 0 && (
        <>
          <div className="stamp-controls">
            <label>页面 <input className="tool__input stamp-num" type="number" min={1} max={pageCount} value={pageNo} disabled={allPages} onChange={(e) => setPageNo(clampPage(Number(e.target.value)))} /> / {pageCount}</label>
            <label><input type="checkbox" checked={allPages} onChange={(e) => setAllPages(e.target.checked)} /> 应用到所有页</label>
            <label>水平位置 {xPct}%<input type="range" min={0} max={95} value={xPct} onChange={(e) => setXPct(Number(e.target.value))} /></label>
            <label>垂直位置 {yPct}%<input type="range" min={0} max={95} value={yPct} onChange={(e) => setYPct(Number(e.target.value))} /></label>
            <label>印章宽度 {widthPct}%<input type="range" min={5} max={80} value={widthPct} onChange={(e) => setWidthPct(Number(e.target.value))} /></label>
            <label>不透明度 {Math.round(opacity * 100)}%<input type="range" min={10} max={100} value={Math.round(opacity * 100)} onChange={(e) => setOpacity(Number(e.target.value) / 100)} /></label>
            <label>旋转 {rotate}°<input type="range" min={-30} max={30} value={rotate} onChange={(e) => setRotate(Number(e.target.value))} /></label>
          </div>
          {previewUrl && (
            <div className="stamp-preview">
              <img src={previewUrl} alt="PDF 页面预览" />
              {stampUrl && (
                <img
                  className="stamp-overlay"
                  src={stampUrl}
                  alt="印章"
                  style={{
                    left: `${xPct}%`,
                    top: `${yPct}%`,
                    width: `${widthPct}%`,
                    opacity,
                    transform: `rotate(${rotate}deg)`,
                  }}
                />
              )}
            </div>
          )}
          <div className="plugin-toolbar">
            <button type="button" className="tool__btn btn--primary" onClick={() => void exportPdf()} disabled={busy || !stampUrl}>{busy ? '导出中…' : '盖章并导出 PDF'}</button>
          </div>
          {!stampUrl && <p className="plugin-note">请选择一张透明背景 PNG 印章图片。</p>}
        </>
      )}
      {error && <p className="plugin-error">{error}</p>}
      {!pdfName && !error && <p className="plugin-note">选择 PDF 和印章图后，可在预览上拖动滑块调整位置、大小、透明度和角度；只读取本机文件，不上传网络。</p>}
    </Frame>
  );
}
