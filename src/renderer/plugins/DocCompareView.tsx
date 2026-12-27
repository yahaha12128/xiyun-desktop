import { useState } from 'react';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { Frame, copyText, type PluginViewProps } from './PluginKit';
import './toolsNew.css';

interface DiffRow {
  type: 'same' | 'add' | 'del';
  text: string;
  leftNo: number | null;
  rightNo: number | null;
}

function diffLines(left: string, right: string): DiffRow[] {
  const a = left.replace(/\r\n/g, '\n').split('\n');
  const b = right.replace(/\r\n/g, '\n').split('\n');
  if (a.length > 1200 || b.length > 1200) throw new Error('文本太长了，每边最多对比 1200 行');
  const n = a.length;
  const m = b.length;
  const dp: Uint16Array[] = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let i = n - 1; i >= 0; i -= 1) {
    for (let j = m - 1; j >= 0; j -= 1) {
      dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }
  const rows: DiffRow[] = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (a[i] === b[j]) {
      rows.push({ type: 'same', text: a[i], leftNo: i + 1, rightNo: j + 1 });
      i += 1;
      j += 1;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      rows.push({ type: 'del', text: a[i], leftNo: i + 1, rightNo: null });
      i += 1;
    } else {
      rows.push({ type: 'add', text: b[j], leftNo: null, rightNo: j + 1 });
      j += 1;
    }
  }
  while (i < n) {
    rows.push({ type: 'del', text: a[i], leftNo: i + 1, rightNo: null });
    i += 1;
  }
  while (j < m) {
    rows.push({ type: 'add', text: b[j], leftNo: null, rightNo: j + 1 });
    j += 1;
  }
  return rows;
}

async function readDocumentText(file: File): Promise<string> {
  if (file.name.toLowerCase().endsWith('.pdf')) {
    const pdfjs = await import('pdfjs-dist');
    pdfjs.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;
    const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
    const pages: string[] = [];
    const max = Math.min(doc.numPages, 40);
    for (let pageNo = 1; pageNo <= max; pageNo += 1) {
      const page = await doc.getPage(pageNo);
      const content = await page.getTextContent();
      pages.push(content.items.map((item) => ('str' in item ? item.str : '')).join(' '));
    }
    return pages.join('\n');
  }
  return file.text();
}

/** 文档对比：支持粘贴文本或导入 txt / md / pdf，按行差异高亮 */
export function DocCompareView({ close }: PluginViewProps) {
  const [left, setLeft] = useState('');
  const [right, setRight] = useState('');
  const [leftName, setLeftName] = useState('');
  const [rightName, setRightName] = useState('');
  const [rows, setRows] = useState<DiffRow[] | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const loadFile = async (side: 'left' | 'right', file: File | undefined) => {
    if (!file) return;
    setError('');
    setBusy(true);
    try {
      const text = await readDocumentText(file);
      if (side === 'left') {
        setLeft(text);
        setLeftName(file.name);
      } else {
        setRight(text);
        setRightName(file.name);
      }
      setRows(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : '读取文件失败');
    } finally {
      setBusy(false);
    }
  };

  const compare = () => {
    setError('');
    try {
      setRows(diffLines(left, right));
    } catch (err) {
      setError(err instanceof Error ? err.message : '对比失败');
      setRows(null);
    }
  };

  const added = rows?.filter((row) => row.type === 'add').length ?? 0;
  const removed = rows?.filter((row) => row.type === 'del').length ?? 0;
  const textForCopy = rows
    ?.filter((row) => row.type !== 'same')
    .map((row) => `${row.type === 'add' ? '+' : '-'} ${row.text}`)
    .join('\n') ?? '';

  return (
    <Frame title="文档对比" hint="粘贴或导入两份文本 / PDF，按行显示差异" onBack={close}>
      <div className="diff-grid">
        <div className="diff-pane">
          <div className="diff-pane__head">
            <b>左：原文档</b>
            <span>{leftName || (left ? `${left.split('\n').length} 行` : '')}</span>
          </div>
          <label className="tool__btn diff-file">
            导入文件
            <input type="file" accept=".txt,.md,.log,.csv,.pdf" onChange={(event) => void loadFile('left', event.target.files?.[0])} />
          </label>
          <textarea
            className="diff-text"
            placeholder="粘贴原文档内容…"
            value={left}
            onChange={(event) => { setLeft(event.target.value); setRows(null); setLeftName(''); }}
          />
        </div>
        <div className="diff-pane">
          <div className="diff-pane__head">
            <b>右：新文档</b>
            <span>{rightName || (right ? `${right.split('\n').length} 行` : '')}</span>
          </div>
          <label className="tool__btn diff-file">
            导入文件
            <input type="file" accept=".txt,.md,.log,.csv,.pdf" onChange={(event) => void loadFile('right', event.target.files?.[0])} />
          </label>
          <textarea
            className="diff-text"
            placeholder="粘贴新文档内容…"
            value={right}
            onChange={(event) => { setRight(event.target.value); setRows(null); setRightName(''); }}
          />
        </div>
      </div>
      <div className="plugin-toolbar">
        <button type="button" className="tool__btn btn--primary" onClick={compare} disabled={busy}>{busy ? '读取中…' : '开始对比'}</button>
        <button type="button" className="tool__btn" onClick={() => { setLeft(right); setRight(left); setLeftName(rightName); setRightName(leftName); setRows(null); }} disabled={busy}>交换左右</button>
        {rows && (
          <button type="button" className="tool__btn" onClick={() => { setLeft(''); setRight(''); setRows(null); setLeftName(''); setRightName(''); setError(''); }}>
            清空
          </button>
        )}
        {rows && textForCopy && (
          <button type="button" className="tool__btn" onClick={() => void copyText(textForCopy)}>复制差异</button>
        )}
      </div>
      {error && <p className="plugin-error">{error}</p>}
      {rows && (
        <>
          <div className="diff-summary">
            <span className="diff-stat diff-stat--add">+{added} 新增</span>
            <span className="diff-stat diff-stat--del">-{removed} 删除</span>
            <span className="diff-stat">共 {rows.length} 行</span>
          </div>
          <div className="diff-result scroll-thin">
            {rows.map((row, index) => (
              <div key={`${index}-${row.type}`} className={`diff-row diff-row--${row.type}`}>
                <span className="diff-ln">{row.leftNo ?? ''}</span>
                <span className="diff-ln">{row.rightNo ?? ''}</span>
                <span className="diff-mark">{row.type === 'add' ? '+' : row.type === 'del' ? '-' : ' '}</span>
                <span className="diff-content">{row.text || ' '}</span>
              </div>
            ))}
          </div>
        </>
      )}
    </Frame>
  );

}
