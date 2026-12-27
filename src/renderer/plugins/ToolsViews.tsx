import { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import jsQR from 'jsqr';
import { api } from '@/bridge/api';
import { toast } from '@/ui/toast';
import {
  Frame,
  copyText,
  dataUrlToBase64,
  fileToDataUrl,
  formatBytes,
  loadImage,
  saveDataUrl,
  type PluginViewProps,
} from './PluginKit';

/* ---------------- 自然语言计算器 / 单位换算 ---------------- */
interface UnitDef {
  dim: string;
  names: string[];
  factor?: number;
  temp?: 'C' | 'F' | 'K';
}
const UNITS: UnitDef[] = [
  { dim: 'len', names: ['mm', '毫米'], factor: 0.001 },
  { dim: 'len', names: ['cm', '厘米'], factor: 0.01 },
  { dim: 'len', names: ['km', '千米', '公里'], factor: 1000 },
  { dim: 'len', names: ['m', '米'], factor: 1 },
  { dim: 'len', names: ['inch', '英寸'], factor: 0.0254 },
  { dim: 'len', names: ['ft', '英尺'], factor: 0.3048 },
  { dim: 'mass', names: ['mg', '毫克'], factor: 0.000001 },
  { dim: 'mass', names: ['g', '克'], factor: 0.001 },
  { dim: 'mass', names: ['kg', '千克', '公斤'], factor: 1 },
  { dim: 'mass', names: ['斤'], factor: 0.5 },
  { dim: 'mass', names: ['lb', '磅'], factor: 0.45359237 },
  { dim: 'data', names: ['kb'], factor: 1024 },
  { dim: 'data', names: ['mb'], factor: 1024 * 1024 },
  { dim: 'data', names: ['gb'], factor: 1024 ** 3 },
  { dim: 'data', names: ['tb'], factor: 1024 ** 4 },
  { dim: 'time', names: ['s', '秒'], factor: 1 },
  { dim: 'time', names: ['min', '分钟'], factor: 60 },
  { dim: 'time', names: ['h', '小时'], factor: 3600 },
  { dim: 'time', names: ['d', '天'], factor: 86400 },
  { dim: 'area', names: ['平方米', '㎡'], factor: 1 },
  { dim: 'area', names: ['公顷'], factor: 10000 },
  { dim: 'area', names: ['亩'], factor: 666.6667 },
  { dim: 'speed', names: ['km/h', '公里/小时'], factor: 1 },
  { dim: 'speed', names: ['m/s', '米/秒'], factor: 3.6 },
  { dim: 'temp', names: ['c', '℃', '摄氏', '摄氏度'], temp: 'C' },
  { dim: 'temp', names: ['f', '℉', '华氏', '华氏度'], temp: 'F' },
  { dim: 'temp', names: ['k', '开尔文'], temp: 'K' },
];
const UNIT_LOOKUP: Array<{ alias: string; def: UnitDef }> = [];
for (const def of UNITS) for (const alias of def.names) UNIT_LOOKUP.push({ alias, def });
UNIT_LOOKUP.sort((a, b) => b.alias.length - a.alias.length);

function findUnits(text: string): Array<{ index: number; length: number; def: UnitDef; alias: string }> {
  const lower = text.toLowerCase();
  const found: Array<{ index: number; length: number; def: UnitDef; alias: string }> = [];
  let cursor = 0;
  while (cursor < lower.length) {
    let matched: (typeof UNIT_LOOKUP)[number] | null = null;
    for (const item of UNIT_LOOKUP) {
      if (item.alias.length > 0 && lower.startsWith(item.alias, cursor)) {
        const before = cursor === 0 ? '' : lower[cursor - 1];
        const after = lower[cursor + item.alias.length] ?? '';
        if (/[a-z]/.test(item.alias[0]) && /[a-z]/.test(before)) continue;
        if (/[a-z]/.test(item.alias[item.alias.length - 1]) && /[a-z]/.test(after)) continue;
        matched = item;
        break;
      }
    }
    if (matched) {
      found.push({ index: cursor, length: matched.alias.length, def: matched.def, alias: matched.alias });
      cursor += matched.alias.length;
    } else {
      cursor += 1;
    }
  }
  return found;
}

function formatNumber(value: number): string {
  if (!Number.isFinite(value)) return '—';
  if (Math.abs(value) >= 1e12) return value.toExponential(4);
  const rounded = Math.round(value * 1e6) / 1e6;
  return String(rounded);
}

function convertUnits(text: string): string | null {
  const found = findUnits(text);
  if (found.length < 2) return null;
  const first = found[0];
  const second = found[1];
  if (first.def.dim !== second.def.dim) return `单位不匹配：${first.alias} 和 ${second.alias} 不是同一类`;
  const numMatch = /\d+(?:\.\d+)?/.exec(text);
  if (!numMatch) return null;
  const value = Number(numMatch[0]);
  if (first.def.dim === 'temp') {
    const toC = (v: number, t: string) => (t === 'C' ? v : t === 'F' ? ((v - 32) * 5) / 9 : v - 273.15);
    const fromC = (v: number, t: string) => (t === 'C' ? v : t === 'F' ? (v * 9) / 5 + 32 : v + 273.15);
    const celsius = toC(value, first.def.temp ?? 'C');
    return `${numMatch[0]} ${first.alias} = ${formatNumber(fromC(celsius, second.def.temp ?? 'C'))} ${second.alias}`;
  }
  const base = value * (first.def.factor ?? 1);
  return `${numMatch[0]} ${first.alias} = ${formatNumber(base / (second.def.factor ?? 1))} ${second.alias}`;
}

export function calculate(input: string): { text: string; error?: string } {
  const text = input.trim();
  if (!text) return { text: '' };
  const converted = convertUnits(text);
  if (converted) return { text: converted };
  const expr = text
    .replace(/[，,]/g, '')
    .replace(/[×xX]/g, '*')
    .replace(/÷/g, '/')
    .replace(/（/g, '(')
    .replace(/）/g, ')')
    .replace(/[＝=？?]/g, '')
    .replace(/等于多少|等于几|等于|是多少|多少|请问|帮我算|算一下|计算/g, '')
    .trim();
  if (!/^[\d+\-*/().\s%]+$/.test(expr)) {
    return { text: '', error: '没看懂：支持 12*3+5、1小时等于多少分钟、10GB转换成MB 这类写法' };
  }
  if (!/\d/.test(expr)) return { text: '', error: '算式里至少要有一个数字' };
  try {
    const safe = expr.replace(/(\d+(?:\.\d+)?)%/g, '($1/100)');
    const result = new Function(`"use strict"; return (${safe});`)() as unknown;
    if (typeof result !== 'number' || !Number.isFinite(result)) return { text: '', error: '算不出来（结果不是有限数字）' };
    return { text: `${expr} = ${formatNumber(result)}` };
  } catch {
    return { text: '', error: '算式格式有误，检查一下括号或运算符' };
  }
}

export function CalcView({ close }: PluginViewProps) {
  const [input, setInput] = useState('');
  const [result, setResult] = useState('');
  const [error, setError] = useState('');
  const calc = (value = input) => {
    const out = calculate(value);
    setResult(out.text);
    setError(out.error || '');
  };
  return (
    <Frame title="计算器 / 单位换算" hint="本地计算，不联网；支持自然语言和常见单位" onBack={close}>
      <div className="plugin-row">
        <input
          className="tool__input"
          value={input}
          placeholder="例如：12*3+5、1小时等于多少分钟、10GB转换成MB、100华氏度是多少摄氏度"
          autoFocus
          onChange={(event) => setInput(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') calc();
          }}
        />
        <button type="button" className="tool__btn" onClick={() => calc()}>
          计算
        </button>
      </div>
      <div className="plugin-toolbar">
        {['1小时等于多少分钟', '10GB转换成MB', '2米转厘米', '100华氏度是多少摄氏度', '12*3+5'].map((item) => (
          <button key={item} type="button" className="plugin-chip plugin-chip--btn" onClick={() => { setInput(item); calc(item); }}>
            {item}
          </button>
        ))}
      </div>
      {result && <div className="plugin-result plugin-result--big">{result}</div>}
      {error && <p className="plugin-error">{error}</p>}
    </Frame>
  );
}

/* ---------------- 翻译 ---------------- */
export function TranslateView({ close }: PluginViewProps) {
  const [text, setText] = useState('');
  const [target, setTarget] = useState('zh-CN');
  const [out, setOut] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const run = () => {
    if (!text.trim() || busy) return;
    setBusy(true);
    setError('');
    void api
      .invoke('translate:text', { text, from: 'auto', to: target })
      .then((res) => {
        if (res.ok) setOut(res.text);
        else {
          setOut('');
          setError(res.error || '翻译失败');
        }
      })
      .catch(() => setError('翻译失败：无法与主进程通信'))
      .finally(() => setBusy(false));
  };
  return (
    <Frame title="翻译" hint="自动识别中 / 英 / 日文，联网调用公共翻译接口" onBack={close}>
      <textarea
        className="plugin-textarea"
        rows={5}
        value={text}
        placeholder="粘贴要翻译的文字…"
        onChange={(event) => setText(event.target.value)}
      />
      <div className="plugin-toolbar">
        <select className="tool__input plugin-select" value={target} aria-label="目标语言" onChange={(event) => setTarget(event.target.value)}>
          <option value="zh-CN">翻成中文</option>
          <option value="en">翻成英语</option>
          <option value="ja">翻成日语</option>
        </select>
        <button type="button" className="tool__btn" onClick={run} disabled={busy || !text.trim()}>
          {busy ? '翻译中…' : '翻译'}
        </button>
        {out && (
          <button type="button" className="tool__btn" onClick={() => copyText(out)}>
            复制结果
          </button>
        )}
      </div>
      {error && <p className="plugin-error">{error}</p>}
      {out && <div className="plugin-result">{out}</div>}
    </Frame>
  );
}

/* ---------------- 二维码 ---------------- */
export function QrView({ close, initialTab }: PluginViewProps) {
  const [tab, setTab] = useState(initialTab || 'make');
  const [text, setText] = useState('');
  const [readText, setReadText] = useState('');
  const [error, setError] = useState('');
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (tab !== 'make' || !canvasRef.current) return;
    const value = text.trim() || 'https://fudao.local';
    void QRCode.toCanvas(canvasRef.current, value, { width: 240, margin: 1, color: { dark: '#1a1730', light: '#ffffff' } }).catch(() => {
      setError('二维码生成失败，内容可能太长了');
    });
  }, [text, tab]);

  const readImage = async (file: File | undefined) => {
    if (!file) return;
    setError('');
    setReadText('');
    try {
      const url = await fileToDataUrl(file);
      const img = await loadImage(url);
      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('无法读取图片');
      ctx.drawImage(img, 0, 0);
      const data = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const result = jsQR(new Uint8ClampedArray(data.data), data.width, data.height);
      if (result?.data) setReadText(result.data);
      else setError('没有识别到二维码，换个清晰一点的图片试试');
    } catch (err) {
      setError(err instanceof Error ? err.message : '识别失败');
    }
  };

  return (
    <Frame title="二维码生成 / 识别" hint="内容只在本地处理" onBack={close}>
      <div className="plugin-toolbar">
        <button type="button" className={`tool__btn${tab === 'make' ? ' is-active' : ''}`} onClick={() => setTab('make')}>生成</button>
        <button type="button" className={`tool__btn${tab === 'read' ? ' is-active' : ''}`} onClick={() => setTab('read')}>识别图片</button>
      </div>
      {tab === 'make' ? (
        <>
          <div className="plugin-row">
            <input className="tool__input" value={text} placeholder="输入网址或文字，生成二维码" onChange={(event) => setText(event.target.value)} />
            <button
              type="button"
              className="tool__btn"
              onClick={() => {
                const canvas = canvasRef.current;
                if (canvas) void saveDataUrl(canvas.toDataURL('image/png'), 'fudao-qrcode.png', [{ name: 'PNG 图片', extensions: ['png'] }]);
              }}
            >
              保存 PNG
            </button>
          </div>
          <div className="qr-preview"><canvas ref={canvasRef} /></div>
        </>
      ) : (
        <>
          <input type="file" accept="image/*" onChange={(event) => void readImage(event.target.files?.[0])} />
          {readText && (
            <>
              <div className="plugin-result">{readText}</div>
              <button type="button" className="tool__btn" onClick={() => copyText(readText)}>复制内容</button>
            </>
          )}
        </>
      )}
      {error && <p className="plugin-error">{error}</p>}
    </Frame>
  );
}

/* ---------------- 图片压缩 / 改尺寸 / 转格式 / 拼接 / 九宫格 ---------------- */
export function ImageStudioView({ close, initialTab }: PluginViewProps) {
  const [tab, setTab] = useState(initialTab || 'convert');
  const [source, setSource] = useState('');
  const [sourceName, setSourceName] = useState('image');
  const [sources, setSources] = useState<string[]>([]);
  const [maxSide, setMaxSide] = useState('1600');
  const [quality, setQuality] = useState(0.82);
  const [format, setFormat] = useState('image/jpeg');
  const [output, setOutput] = useState('');
  const [outputs, setOutputs] = useState<string[]>([]);
  const [info, setInfo] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const pickImage = async (file: File | undefined) => {
    if (!file) return;
    setSourceName(file.name.replace(/\.[^.]+$/, '') || 'image');
    setSource(await fileToDataUrl(file));
    setOutput('');
    setOutputs([]);
    setError('');
  };
  const pickImages = async (files: FileList | null) => {
    if (!files?.length) return;
    setSources(await Promise.all(Array.from(files).slice(0, 12).map((file) => fileToDataUrl(file))));
    setOutput('');
    setOutputs([]);
    setError('');
  };

  const processConvert = async () => {
    if (!source) return;
    setBusy(true);
    setError('');
    try {
      const img = await loadImage(source);
      const limit = Math.max(0, Number(maxSide) || 0);
      const ratio = limit > 0 ? Math.min(1, limit / Math.max(img.naturalWidth, img.naturalHeight)) : 1;
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(img.naturalWidth * ratio));
      canvas.height = Math.max(1, Math.round(img.naturalHeight * ratio));
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('无法创建画布');
      if (format === 'image/jpeg') {
        ctx.fillStyle = '#fff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const data = canvas.toDataURL(format, quality);
      setOutput(data);
      setInfo(`${canvas.width} × ${canvas.height}，约 ${formatBytes(Math.round((dataUrlToBase64(data).length * 3) / 4))}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : '处理失败');
    } finally {
      setBusy(false);
    }
  };

  const stitchVertical = async () => {
    if (!sources.length) return;
    setBusy(true);
    setError('');
    try {
      const images = await Promise.all(sources.map((item) => loadImage(item)));
      const width = Math.max(...images.map((img) => img.naturalWidth));
      const height = images.reduce((sum, img) => sum + img.naturalHeight, 0);
      if (height > 16000) throw new Error('拼出来太长了（超过 16000px），请减少图片');
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('无法创建画布');
      let y = 0;
      for (const img of images) {
        ctx.drawImage(img, Math.round((width - img.naturalWidth) / 2), y);
        y += img.naturalHeight;
      }
      const data = canvas.toDataURL('image/png');
      setOutput(data);
      setOutputs([]);
      setInfo(`${width} × ${height}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : '拼接失败');
    } finally {
      setBusy(false);
    }
  };

  const sliceNine = async () => {
    if (!source) return;
    setBusy(true);
    setError('');
    try {
      const img = await loadImage(source);
      const size = Math.min(img.naturalWidth, img.naturalHeight);
      const cell = Math.floor(size / 3);
      const base = document.createElement('canvas');
      base.width = cell * 3;
      base.height = cell * 3;
      const baseCtx = base.getContext('2d');
      if (!baseCtx) throw new Error('无法创建画布');
      baseCtx.drawImage(img, Math.floor((img.naturalWidth - size) / 2), Math.floor((img.naturalHeight - size) / 2), size, size, 0, 0, base.width, base.height);
      const result: string[] = [];
      for (let row = 0; row < 3; row += 1) {
        for (let col = 0; col < 3; col += 1) {
          const cellCanvas = document.createElement('canvas');
          cellCanvas.width = cell;
          cellCanvas.height = cell;
          const ctx = cellCanvas.getContext('2d');
          if (!ctx) throw new Error('无法创建画布');
          ctx.drawImage(base, col * cell, row * cell, cell, cell, 0, 0, cell, cell);
          result.push(cellCanvas.toDataURL('image/png'));
        }
      }
      setOutputs(result);
      setOutput('');
      setInfo(`已切成 9 张，每张 ${cell} × ${cell}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : '切图失败');
    } finally {
      setBusy(false);
    }
  };

  const saveAll = async () => {
    for (let i = 0; i < outputs.length; i += 1) {
      await saveDataUrl(outputs[i], `fudao-grid-${i + 1}.png`, [{ name: 'PNG 图片', extensions: ['png'] }]);
    }
  };

  return (
    <Frame title={tab === 'convert' ? '图片压缩 / 改尺寸 / 转格式' : '图片拼接 / 九宫格切图'} hint="全部在本地用画布处理" onBack={close}>
      <div className="plugin-toolbar">
        <button type="button" className={`tool__btn${tab === 'convert' ? ' is-active' : ''}`} onClick={() => { setTab('convert'); setError(''); }}>压缩 / 转格式</button>
        <button type="button" className={`tool__btn${tab === 'collage' ? ' is-active' : ''}`} onClick={() => { setTab('collage'); setError(''); }}>拼长图 / 九宫格</button>
      </div>
      {tab === 'convert' ? (
        <>
          <div className="plugin-row">
            <input type="file" accept="image/*" onChange={(event) => void pickImage(event.target.files?.[0])} />
          </div>
          {source && (
            <>
              <div className="plugin-toolbar">
                <label className="plugin-field">最长边 px<input className="tool__input" value={maxSide} inputMode="numeric" onChange={(event) => setMaxSide(event.target.value.replace(/[^\d]/g, ''))} /></label>
                <label className="plugin-field">格式
                  <select className="tool__input plugin-select" value={format} onChange={(event) => setFormat(event.target.value)}>
                    <option value="image/jpeg">JPG</option>
                    <option value="image/png">PNG</option>
                    <option value="image/webp">WebP</option>
                  </select>
                </label>
                <label className="plugin-field">质量 {Math.round(quality * 100)}%
                  <input type="range" min="0.3" max="1" step="0.02" value={quality} onChange={(event) => setQuality(Number(event.target.value))} />
                </label>
                <button type="button" className="tool__btn" onClick={processConvert} disabled={busy}>{busy ? '处理中…' : '处理'}</button>
                {output && <button type="button" className="tool__btn" onClick={() => saveDataUrl(output, `${sourceName}-fudao.${format === 'image/png' ? 'png' : format === 'image/webp' ? 'webp' : 'jpg'}`, [{ name: '图片', extensions: ['png', 'jpg', 'webp'] }])}>保存</button>}
              </div>
              {info && <p className="plugin-note">{info}（原图 ${formatBytes(Math.round((dataUrlToBase64(source).length * 3) / 4))}）</p>}
              <div className="image-preview"><img src={output || source} alt="图片预览" /></div>
            </>
          )}
        </>
      ) : (
        <>
          <div className="plugin-toolbar">
            <input type="file" accept="image/*" multiple onChange={(event) => void pickImages(event.target.files)} />
            <button type="button" className="tool__btn" onClick={stitchVertical} disabled={busy || sources.length === 0}>拼接成长图</button>
            <button type="button" className="tool__btn" onClick={sliceNine} disabled={busy || sources.length === 0}>第一张切九宫格</button>
            <input type="file" accept="image/*" onChange={(event) => void pickImage(event.target.files?.[0])} title="选一张图用于九宫格" />
            {output && <button type="button" className="tool__btn" onClick={() => saveDataUrl(output, 'fudao-collage.png', [{ name: 'PNG 图片', extensions: ['png'] }])}>保存拼图</button>}
            {outputs.length > 0 && <button type="button" className="tool__btn" onClick={saveAll}>保存 9 张</button>}
          </div>
          {sources.length > 0 && <p className="plugin-note">已选 {sources.length} 张图片（最多 12 张）；九宫格使用上面「选一张图」或第一张。</p>}
          {info && <p className="plugin-note">{info}</p>}
          {output && <div className="image-preview"><img src={output} alt="拼图预览" /></div>}
          {outputs.length > 0 && <div className="grid-preview">{outputs.map((item, index) => <img key={index} src={item} alt={`九宫格 ${index + 1}`} />)}</div>}
        </>
      )}
      {error && <p className="plugin-error">{error}</p>}
    </Frame>
  );
}

/* ---------------- 屏幕录制 ---------------- */
export function RecordView({ close }: PluginViewProps) {
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [resultUrl, setResultUrl] = useState('');
  const [error, setError] = useState('');
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);

  useEffect(() => () => {
    if (timerRef.current) window.clearInterval(timerRef.current);
    streamRef.current?.getTracks().forEach((track) => track.stop());
  }, []);

  const start = async () => {
    setError('');
    setResultUrl('');
    try {
      if (!navigator.mediaDevices?.getDisplayMedia) throw new Error('当前环境不支持屏幕录制');
      const stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true });
      streamRef.current = stream;
      chunksRef.current = [];
      const mime = MediaRecorder.isTypeSupported('video/webm;codecs=vp9') ? 'video/webm;codecs=vp9' : 'video/webm';
      const recorder = new MediaRecorder(stream, { mimeType: mime });
      recorderRef.current = recorder;
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) chunksRef.current.push(event.data);
      };
      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: 'video/webm' });
        setResultUrl(URL.createObjectURL(blob));
        stream.getTracks().forEach((track) => track.stop());
        setRecording(false);
        if (timerRef.current) window.clearInterval(timerRef.current);
        timerRef.current = null;
      };
      stream.getVideoTracks()[0]?.addEventListener('ended', () => {
        if (recorder.state !== 'inactive') recorder.stop();
      });
      recorder.start();
      setRecording(true);
      setSeconds(0);
      timerRef.current = window.setInterval(() => setSeconds((value) => value + 1), 1000);
    } catch (err) {
      setError(err instanceof Error && /NotAllowed|denied/i.test(err.message) ? '你取消了屏幕共享' : '录屏启动失败：系统没有提供可录制的屏幕');
    }
  };

  const stop = () => {
    if (recorderRef.current && recorderRef.current.state !== 'inactive') recorderRef.current.stop();
  };

  const save = async () => {
    if (!resultUrl) return;
    const blob = await fetch(resultUrl).then((res) => res.blob());
    const dataUrl = await fileToDataUrl(blob);
    await api.invoke('files:save', {
      name: `fudao-record-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.webm`,
      dataBase64: dataUrlToBase64(dataUrl),
      filters: [{ name: 'WebM 视频', extensions: ['webm'] }],
    });
  };

  return (
    <Frame title="屏幕录制" hint="全屏 / 窗口由系统选择器决定；先输出 WebM，无提示音" onBack={close}>
      <div className="plugin-toolbar">
        <button type="button" className="tool__btn btn--primary" onClick={start} disabled={recording}>{recording ? '录制中…' : '开始录制'}</button>
        <button type="button" className="tool__btn" onClick={stop} disabled={!recording}>停止</button>
        {recording && <span className="plugin-chip">● {String(Math.floor(seconds / 60)).padStart(2, '0')}:{String(seconds % 60).padStart(2, '0')}</span>}
        {resultUrl && <button type="button" className="tool__btn" onClick={save}>保存 WebM</button>}
      </div>
      {error && <p className="plugin-error">{error}</p>}
      {resultUrl && <video className="record-preview" src={resultUrl} controls />}
      <p className="plugin-note">录制内容只在本地；需要 MP4 / GIF 时可后续在「压缩与转码」里处理。</p>
    </Frame>
  );
}
