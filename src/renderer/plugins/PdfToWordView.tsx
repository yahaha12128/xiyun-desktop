import { useState } from 'react';
import { api } from '@/bridge/api';
import { toast } from '@/ui/toast';
import { Frame, type PluginViewProps } from './PluginKit';
import './toolsNew.css';

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}

/** PDF 转 Word：调用本地 pdf2docx（文字型 PDF，尽量保留排版/表格） */
export function PdfToWordView({ close }: PluginViewProps) {
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState('');
  const [ocr, setOcr] = useState(false);

  const convert = async () => {
    if (!file) return;
    setBusy(true);
    setError('');
    setResult('');
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const res = await api.invoke('pdf:to-word', { pdfBase64: bytesToBase64(bytes), name: file.name, ocr });
      if (!res.ok || !res.docxBase64) {
        setError(res.error || '转换失败');
        return;
      }
      const path = await api.invoke('files:save', {
        name: file.name.replace(/\.pdf$/i, '') + '.docx',
        dataBase64: res.docxBase64,
        filters: [{ name: 'Word 文档', extensions: ['docx'] }],
      });
      if (path) {
        setResult(`已保存到 ${path}`);
        toast('PDF 已转换为 Word', { tone: 'success' });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : '转换失败');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Frame title="PDF 转 Word" onBack={close}>
      <div className="plugin-toolbar">
        <label className="tool__btn invoice-pick">
          {file ? `已选：${file.name}` : '选择 PDF 文件'}
          <input type="file" accept=".pdf" disabled={busy} onChange={(event) => { setFile(event.target.files?.[0] ?? null); setResult(''); setError(''); event.target.value = ''; }} />
        </label>
        <button type="button" className="tool__btn btn--primary" onClick={() => void convert()} disabled={!file || busy}>{busy ? '转换中…' : '转换为 Word'}</button>
      </div>
      <label className="plugin-note"><input type="checkbox" checked={ocr} onChange={(event) => setOcr(event.target.checked)} disabled={busy} /> 扫描件：先 OCR 再生成 Word（最多前 30 页，按行输出）</label>
      {result && <p className="plugin-chip">{result}</p>}
      {error && <p className="plugin-error">{error}</p>}
      <p className="plugin-note">普通模式用本地 pdf2docx，文字和表格尽量保留原排版；扫描件勾选上面的 OCR 模式。转换在 D 盘本地完成，不上传网络。</p>
    </Frame>
  );
}
