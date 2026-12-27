import { useState } from 'react';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { api } from '@/bridge/api';
import { Frame, saveDataUrl, type PluginViewProps } from './PluginKit';

/** PDF 合并 / 拆分 / 转 PNG（pdf-lib 在主进程，页面渲染用 pdfjs-dist） */
export function PdfToolsView({ close, initialTab }: PluginViewProps) {
  const [mode, setMode] = useState<'merge' | 'split' | 'images'>(
    initialTab === 'split' || initialTab === 'images' ? initialTab : 'merge',
  );
  const [files, setFiles] = useState<string[]>([]);
  const [single, setSingle] = useState('');
  const [ranges, setRanges] = useState('1-1');
  const [pageRanges, setPageRanges] = useState('1');
  const [name, setName] = useState('fudao-merged.pdf');
  const [images, setImages] = useState<string[]>([]);
  const [result, setResult] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const pick = async (multiple: boolean) => {
    const picked = await api.invoke('files:pick');
    if (!picked.length) return;
    if (multiple) setFiles(picked.map((item) => item.path));
    else {
      setSingle(picked[0].path);
      setImages([]);
    }
    setError('');
    setResult('');
  };

  const merge = async () => {
    setBusy(true);
    setError('');
    try {
      const res = await api.invoke('pdf:merge', { paths: files, name });
      if (res.ok) setResult(res.message);
      else setError(res.message);
    } finally {
      setBusy(false);
    }
  };

  const split = async () => {
    if (!single) return;
    setBusy(true);
    setError('');
    try {
      const res = await api.invoke('pdf:split', { path: single, ranges });
      if (res.ok) setResult(`${res.message}\n${(res.paths ?? []).join('\n')}`);
      else setError(res.message);
    } finally {
      setBusy(false);
    }
  };

  const renderPages = async () => {
    if (!single) return;
    setBusy(true);
    setError('');
    setImages([]);
    try {
      const read = await api.invoke('files:read', single);
      if (!read) throw new Error('PDF 读取失败（文件可能超过 60MB）');
      const binary = atob(read.base64);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
      const pdfjs = await import('pdfjs-dist');
      pdfjs.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;
      const doc = await pdfjs.getDocument({ data: bytes }).promise;
      const wanted = new Set<number>();
      for (const part of pageRanges.split(/[，,\s]+/).filter(Boolean)) {
        const match = /^(\d+)(?:-(\d+))?$/.exec(part);
        if (!match) continue;
        const start = Math.max(1, Math.min(doc.numPages, Number(match[1])));
        const end = Math.max(1, Math.min(doc.numPages, Number(match[2] ?? match[1])));
        for (let page = Math.min(start, end); page <= Math.max(start, end); page += 1) wanted.add(page);
      }
      if (!wanted.size) throw new Error('页码格式不对，例如 1-3,5');
      if (wanted.size > 20) throw new Error('一次最多导出 20 页');
      const out: string[] = [];
      for (const pageNumber of [...wanted].sort((a, b) => a - b)) {
        const page = await doc.getPage(pageNumber);
        const viewport = page.getViewport({ scale: 2 });
        const canvas = document.createElement('canvas');
        canvas.width = Math.ceil(viewport.width);
        canvas.height = Math.ceil(viewport.height);
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('无法创建画布');
        await page.render({ canvasContext: ctx, viewport }).promise;
        out.push(canvas.toDataURL('image/png'));
      }
      setImages(out);
      setResult(`已导出 ${out.length} 页`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'PDF 转图片失败');
    } finally {
      setBusy(false);
    }
  };

  const saveAll = async () => {
    const base = (single.split(/[\\/]/).pop() || 'pdf').replace(/\.pdf$/i, '');
    for (let i = 0; i < images.length; i += 1) {
      await saveDataUrl(images[i], `${base}-p${i + 1}.png`, [{ name: 'PNG 图片', extensions: ['png'] }]);
    }
  };

  return (
    <Frame title="PDF 工具" hint="合并、拆分、转 PNG 都在本地完成" onBack={close}>
      <div className="plugin-toolbar">
        {([
          ['merge', '合并'],
          ['split', '拆分'],
          ['images', '转图片'],
        ] as const).map(([id, label]) => (
          <button
            key={id}
            type="button"
            className={`tool__btn${mode === id ? ' is-active' : ''}`}
            onClick={() => {
              setMode(id);
              setError('');
              setResult('');
            }}
          >
            {label}
          </button>
        ))}
      </div>
      {mode === 'merge' ? (
        <>
          <div className="plugin-toolbar">
            <button type="button" className="tool__btn" onClick={() => pick(true)}>选择多个 PDF</button>
            <label className="plugin-field">输出名<input className="tool__input" value={name} onChange={(event) => setName(event.target.value)} /></label>
            <button type="button" className="tool__btn" onClick={merge} disabled={busy || files.length < 2}>{busy ? '合并中…' : '开始合并'}</button>
          </div>
          {files.length > 0 && <p className="plugin-note">已选：{files.map((file) => file.split(/[\\/]/).pop()).join('、')}</p>}
        </>
      ) : mode === 'split' ? (
        <>
          <div className="plugin-toolbar">
            <button type="button" className="tool__btn" onClick={() => pick(false)}>选择一个 PDF</button>
            <label className="plugin-field">页码范围<input className="tool__input" value={ranges} placeholder="1-3,5" onChange={(event) => setRanges(event.target.value)} /></label>
            <button type="button" className="tool__btn" onClick={split} disabled={busy || !single}>{busy ? '拆分中…' : '开始拆分'}</button>
          </div>
          {single && <p className="plugin-note">已选：{single}</p>}
          <p className="plugin-note">结果保存在原 PDF 旁边，文件名后缀 _p1-3.pdf。</p>
        </>
      ) : (
        <>
          <div className="plugin-toolbar">
            <button type="button" className="tool__btn" onClick={() => pick(false)}>选择一个 PDF</button>
            <label className="plugin-field">页码<input className="tool__input" value={pageRanges} placeholder="1-3,5" onChange={(event) => setPageRanges(event.target.value)} /></label>
            <button type="button" className="tool__btn" onClick={renderPages} disabled={busy || !single}>{busy ? '渲染中…' : '导出 PNG'}</button>
            {images.length > 0 && <button type="button" className="tool__btn" onClick={saveAll}>保存全部图片</button>}
          </div>
          {single && <p className="plugin-note">已选：{single}</p>}
          {images.length > 0 && (
            <div className="grid-preview">
              {images.map((item, index) => <img key={index} src={item} alt={`第 ${index + 1} 页`} />)}
            </div>
          )}
          <p className="plugin-note">一次最多 20 页；渲染在本地，不上传文件。</p>
        </>
      )}
      {result && <div className="plugin-result">{result}</div>}
      {error && <p className="plugin-error">{error}</p>}
    </Frame>
  );
}
