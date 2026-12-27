import { useMemo, useState } from 'react';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { api } from '@/bridge/api';
import { toast } from '@/ui/toast';
import { Frame, copyText, fileToDataUrl, loadImage, type PluginViewProps } from './PluginKit';
import './toolsNew.css';

interface InvoiceRow {
  id: string;
  file: string;
  invoiceNo: string;
  date: string;
  total: string;
  tax: string;
  seller: string;
  raw: string;
  error?: string;
}

function normalize(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

function parseInvoice(raw: string, file: string): InvoiceRow {
  const text = normalize(raw);
  const no = /(?:发票号码|发票代码\/号码|票据号码|号码)[：:]?\s*([0-9]{6,24})/.exec(text)?.[1]
    ?? /\b(\d{20})\b/.exec(text)?.[1]
    ?? '';
  const dm = /(?:开票日期|日期)[：:]?\s*(\d{4})\s*[年\-/.]\s*(\d{1,2})\s*[月\-/.]\s*(\d{1,2})/.exec(text);
  const date = dm ? `${dm[1]}-${dm[2].padStart(2, '0')}-${dm[3].padStart(2, '0')}` : '';
  const total = /价税合计[^0-9¥￥]{0,24}[¥￥]?\s*([0-9][0-9,]*\.\d{2})/.exec(text)?.[1]
    ?? /(?:小写|合计金额|金额合计)[^0-9¥￥]{0,16}[¥￥]?\s*([0-9][0-9,]*\.\d{2})/.exec(text)?.[1]
    ?? /[¥￥]\s*([0-9][0-9,]*\.\d{2})/.exec(text)?.[1]
    ?? '';
  const tax = /税额[^0-9¥￥]{0,16}[¥￥]?\s*([0-9][0-9,]*\.\d{2})/.exec(text)?.[1] ?? '';
  const seller = /(?:销售方名称|销售方|销方名称)[：:]?\s*([^\s，,；;。]{2,40})/.exec(text)?.[1] ?? '';
  return { id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, file, invoiceNo: no, date, total, tax, seller, raw: text };
}

async function ocrFile(file: File): Promise<string> {
  if (file.name.toLowerCase().endsWith('.pdf')) {
    const pdfjs = await import('pdfjs-dist');
    pdfjs.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;
    const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
    const max = Math.min(doc.numPages, 2);
    const texts: string[] = [];
    for (let pageNo = 1; pageNo <= max; pageNo += 1) {
      const page = await doc.getPage(pageNo);
      const viewport = page.getViewport({ scale: 2 });
      const canvas = document.createElement('canvas');
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('无法渲染 PDF 页面');
      await page.render({ canvasContext: ctx, viewport }).promise;
      const res = await api.invoke('ocr:recognize', { dataUrl: canvas.toDataURL('image/png') });
      texts.push(res.text || '');
    }
    return texts.join('\n');
  }
  const dataUrl = await fileToDataUrl(file);
  await loadImage(dataUrl);
  const res = await api.invoke('ocr:recognize', { dataUrl });
  return res.text || '';
}

function csvCell(value: string): string {
  return `"${value.replace(/"/g, '""')}"`;
}

function base64Utf8(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}

/** 发票 / 票据整理：批量识别图片和 PDF 发票，抽取关键字段，可编辑后导出 CSV */
export function InvoiceView({ close }: PluginViewProps) {
  const [rows, setRows] = useState<InvoiceRow[]>([]);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState('');
  const [error, setError] = useState('');
  const [openRaw, setOpenRaw] = useState<string>('');

  const processFiles = async (files: File[]) => {
    if (!files.length) return;
    setError('');
    setBusy(true);
    try {
      const limited = files.slice(0, 30);
      const out: InvoiceRow[] = [];
      for (let i = 0; i < limited.length; i += 1) {
        const file = limited[i];
        setProgress(`正在识别 ${i + 1}/${limited.length}：${file.name}`);
        try {
          const text = await ocrFile(file);
          if (!text.trim()) {
            out.push({ ...parseInvoice('', file.name), error: '没有识别到文字' });
          } else {
            out.push(parseInvoice(text, file.name));
          }
        } catch (err) {
          out.push({ ...parseInvoice('', file.name), error: err instanceof Error ? err.message : '识别失败' });
        }
        setRows([...out]);
      }
      if (files.length > 30) setError('一次最多处理 30 个文件，已处理前 30 个');
    } finally {
      setBusy(false);
      setProgress('');
    }
  };

  const update = (id: string, field: keyof InvoiceRow, value: string) => {
    setRows((prev) => prev.map((row) => (row.id === id ? { ...row, [field]: value } : row)));
  };

  const exportCsv = async () => {
    if (!rows.length) return;
    const header = ['文件名', '发票号码', '开票日期', '价税合计', '税额', '销售方', '备注'];
    const lines = [header.map(csvCell).join(',')];
    for (const row of rows) {
      lines.push([row.file, row.invoiceNo, row.date, row.total, row.tax, row.seller, row.error || ''].map(csvCell).join(','));
    }
    const csv = `\uFEFF${lines.join('\r\n')}`;
    const path = await api.invoke('files:save', {
      name: `fudao-invoices-${new Date().toISOString().slice(0, 10)}.csv`,
      dataBase64: base64Utf8(csv),
      filters: [{ name: 'CSV 表格', extensions: ['csv'] }],
    });
    if (path) toast(`已导出 ${rows.length} 条到 ${path}`, { tone: 'success' });
  };

  const summary = useMemo(() => {
    const total = rows.reduce((sum, row) => sum + (Number(row.total.replace(/,/g, '')) || 0), 0);
    const tax = rows.reduce((sum, row) => sum + (Number(row.tax.replace(/,/g, '')) || 0), 0);
    return { total, tax };
  }, [rows]);

  return (
    <Frame title="发票 / 票据整理" hint="图片 / PDF 发票 → 识别字段 → 导出 CSV" onBack={close}>
      <div className="plugin-toolbar">
        <label className="tool__btn btn--primary invoice-pick">
          {busy ? '识别中…' : '选择发票 / 票据'}
          <input
            type="file"
            accept="image/*,.pdf"
            multiple
            disabled={busy}
            onChange={(event) => {
              const selected = Array.from(event.target.files || []);
              event.target.value = '';
              void processFiles(selected);
            }}
          />
        </label>
        {rows.length > 0 && <button type="button" className="tool__btn" onClick={() => void exportCsv()} disabled={busy}>导出 CSV</button>}
        {rows.length > 0 && <button type="button" className="tool__btn" onClick={() => setRows([])} disabled={busy}>清空</button>}
      </div>
      {progress && <p className="plugin-note">{progress}</p>}
      {error && <p className="plugin-error">{error}</p>}
      {rows.length === 0 && !busy && (
        <p className="plugin-note">支持一次选择多张发票图片或 PDF 发票（每份 PDF 识别前 2 页）。识别后可以直接改表格里的字段，再导出 CSV。</p>
      )}
      {rows.length > 0 && (
        <>
          <div className="invoice-summary">共 {rows.length} 张 · 价税合计 {summary.total.toFixed(2)} · 税额 {summary.tax.toFixed(2)}</div>
          <div className="invoice-table-wrap scroll-thin">
            <table className="invoice-table">
              <thead>
                <tr><th>文件</th><th>发票号码</th><th>开票日期</th><th>价税合计</th><th>税额</th><th>销售方</th><th>原文</th></tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.id} className={row.error ? 'is-error' : ''}>
                    <td title={row.file}>{row.file}{row.error ? <small>（{row.error}）</small> : null}</td>
                    <td><input value={row.invoiceNo} onChange={(e) => update(row.id, 'invoiceNo', e.target.value)} /></td>
                    <td><input value={row.date} onChange={(e) => update(row.id, 'date', e.target.value)} /></td>
                    <td><input value={row.total} onChange={(e) => update(row.id, 'total', e.target.value)} /></td>
                    <td><input value={row.tax} onChange={(e) => update(row.id, 'tax', e.target.value)} /></td>
                    <td><input value={row.seller} onChange={(e) => update(row.id, 'seller', e.target.value)} /></td>
                    <td>
                      <button type="button" className="tool__btn" onClick={() => setOpenRaw(openRaw === row.id ? '' : row.id)}>查看</button>
                      <button type="button" className="tool__btn" onClick={() => void copyText(row.raw)}>复制</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {openRaw && (
            <pre className="invoice-raw">{rows.find((row) => row.id === openRaw)?.raw}</pre>
          )}
        </>
      )}
    </Frame>
  );
}
