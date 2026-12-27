import {
  app,
  BrowserWindow,
  clipboard,
  desktopCapturer,
  dialog,
  ipcMain,
  nativeImage,
  screen,
  session,
  shell,
} from 'electron';
import { execFile, spawn, type ChildProcess } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { runPowerShellScript } from './powerShell';
import { registerExtraPluginIpc } from './pluginExtra';
import { registerRecordingIpc, registerRecordingProtocol } from './recordings';
import { registerVaultIpc } from './vault';
import { registerPythonEnvIpc, resolvePythonPath } from './pythonEnv';
import { registerFxIpc } from './fx';
import type {
  ArchiveResult,
  BatchRenamePair,
  BatchRenameResult,
  CaptureResult,
  DirEntry,
  FileScanItem,
  FileScanResult,
  LanTransferInfo,
  LongShotRequest,
  LongShotResult,
  NetProbeRequest,
  OcrResult,
  PdfMergeRequest,
  PdfResult,
  PdfSplitRequest,
  SaveDataRequest,
  ShotState,
  TranslateResult,
  TranslateVoiceResult,
  LiveLine,
} from '../src/shared/ipc';
import { LIVE_CLOSED_EVENT, LIVE_EVENT, OCR_SHOT_EVENT, RECORD_REGION_EVENT, TRANSLATE_SHOT_EVENT } from '../src/shared/ipc';

const TEST_MODE = process.env.FUDAO_TEST_MODE === '1';
const TEST_SAVE_FILE = process.env.FUDAO_TEST_SAVE_FILE ?? '';
const TEST_DIR = process.env.FUDAO_TEST_DIR ?? '';
const DEV_URL = process.env.VITE_DEV_SERVER_URL;

function psQuote(value: string): string {
  return `'${value.replace(/'/g, "''")}'`;
}

function decodeDataUrl(dataUrl: string): { mime: string; buffer: Buffer } | null {
  const match = /^data:([^;]+);base64,(.+)$/i.exec(dataUrl);
  if (!match) return null;
  try {
    return { mime: match[1], buffer: Buffer.from(match[2], 'base64') };
  } catch {
    return null;
  }
}

function tempFile(ext: string): string {
  return path.join(os.tmpdir(), `fudao-plugin-${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}.${ext}`);
}

async function saveBuffer(name: string, buffer: Buffer, filters?: Array<{ name: string; extensions: string[] }>): Promise<string | null> {
  if (TEST_SAVE_FILE) {
    try {
      fs.mkdirSync(path.dirname(TEST_SAVE_FILE), { recursive: true });
      fs.writeFileSync(TEST_SAVE_FILE, buffer);
      return TEST_SAVE_FILE;
    } catch {
      return null;
    }
  }
  if (TEST_MODE) return null;
  const options = {
    title: '保存到…',
    defaultPath: path.join(app.getPath('downloads'), name || 'fudao-output'),
    filters: filters && filters.length ? filters : undefined,
  };
  const win = BrowserWindow.getFocusedWindow();
  const result = win ? await dialog.showSaveDialog(win, options) : await dialog.showSaveDialog(options);
  if (result.canceled || !result.filePath) return null;
  try {
    fs.writeFileSync(result.filePath, buffer);
    return result.filePath;
  } catch {
    return null;
  }
}

async function captureDisplay(display: Electron.Display, maxSide = 2560): Promise<CaptureResult | null> {
  try {
    const scale = display.scaleFactor || 1;
    const rawW = Math.round(display.size.width * scale);
    const rawH = Math.round(display.size.height * scale);
    const factor = Math.min(1, maxSide / Math.max(rawW, rawH));
    const sources = await desktopCapturer.getSources({
      types: ['screen'],
      thumbnailSize: { width: Math.max(1, Math.round(rawW * factor)), height: Math.max(1, Math.round(rawH * factor)) },
      fetchWindowIcons: false,
    });
    const source = sources.find((item) => String(display.id) === item.display_id) ?? sources[0];
    if (!source || source.thumbnail.isEmpty()) return null;
    const size = source.thumbnail.getSize();
    return { dataUrl: source.thumbnail.toDataURL(), width: size.width, height: size.height };
  } catch {
    return null;
  }
}

async function captureScreen(): Promise<CaptureResult | null> {
  return captureDisplay(screen.getPrimaryDisplay(), 2560);
}
function openPin(dataUrl: string, width: number, height: number): boolean {
  if (!dataUrl || typeof dataUrl !== 'string' || !dataUrl.startsWith('data:image/')) return false;
  const maxW = 480;
  const ratio = width > 0 && height > 0 ? width / height : 1.5;
  const w = Math.min(maxW, Math.max(120, Math.round(width || maxW)));
  const h = Math.max(80, Math.round(w / ratio));
  const point = screen.getCursorScreenPoint();
  const display = screen.getDisplayNearestPoint(point);
  const x = Math.min(Math.max(display.workArea.x + 12, point.x - 30), display.workArea.x + display.workArea.width - w - 12);
  const y = Math.min(Math.max(display.workArea.y + 12, point.y - 30), display.workArea.y + display.workArea.height - h - 12);
  const html = `<!doctype html><html><head><meta charset="utf-8"><style>
    html,body{margin:0;width:100%;height:100%;overflow:hidden;background:transparent}
    body{position:relative;border-radius:14px;box-shadow:0 10px 34px rgba(0,0,0,.35);overflow:hidden}
    img{width:100%;height:100%;object-fit:contain;display:block;background:#12131a;-webkit-app-region:drag;user-select:none}
    button{position:absolute;top:6px;right:6px;width:24px;height:24px;border:0;border-radius:50%;background:rgba(20,20,30,.62);color:#fff;font-size:15px;line-height:1;cursor:pointer;-webkit-app-region:no-drag}
    button:hover{background:rgba(236,106,156,.9)}
  </style></head><body><img src="${dataUrl}" alt="汐云贴图"><button onclick="window.close()" title="关闭 (Esc)">×</button>
  <script>document.addEventListener('keydown',(e)=>{if(e.key==='Escape')window.close()})</script></body></html>`;
  try {
    const win = new BrowserWindow({
      x,
      y,
      width: w,
      height: h,
      frame: false,
      transparent: true,
      resizable: true,
      alwaysOnTop: true,
      skipTaskbar: true,
      hasShadow: false,
      backgroundColor: '#00000000',
      title: '汐云贴图',
      webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false },
    });
    win.setAlwaysOnTop(true, 'floating');
    void win.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html));
    return true;
  } catch {
    return false;
  }
}

function ocrScript(imagePath: string): string {
  return [
    "$ErrorActionPreference = 'Stop'",
    '[Console]::OutputEncoding = [System.Text.Encoding]::UTF8',
    'try {',
    '  Add-Type -AssemblyName System.Runtime.WindowsRuntime',
    '  [Windows.Media.Ocr.OcrEngine, Windows.Foundation, ContentType=WindowsRuntime] | Out-Null',
    '  [Windows.Graphics.Imaging.BitmapDecoder, Windows.Graphics.Imaging, ContentType=WindowsRuntime] | Out-Null',
    '  [Windows.Storage.StorageFile, Windows.Storage, ContentType=WindowsRuntime] | Out-Null',
    '  [Windows.Storage.FileAccessMode, Windows.Storage, ContentType=WindowsRuntime] | Out-Null',
    '  [Windows.Storage.Streams.IRandomAccessStream, Windows.Storage.Streams, ContentType=WindowsRuntime] | Out-Null',
    '  [Windows.Graphics.Imaging.SoftwareBitmap, Windows.Graphics.Imaging, ContentType=WindowsRuntime] | Out-Null',
    "  $ext = [System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' } | Select-Object -First 1",
    '  function Await($op, $type) { $m = $ext.MakeGenericMethod($type); $t = $m.Invoke($null, @($op)); $t.Wait(8000) | Out-Null; return $t.Result }',
    `  $file = Await ([Windows.Storage.StorageFile]::GetFileFromPathAsync(${psQuote(imagePath)})) ([Windows.Storage.StorageFile])`,
    '  $stream = Await ($file.OpenAsync([Windows.Storage.FileAccessMode]::Read)) ([Windows.Storage.Streams.IRandomAccessStream])',
    '  $decoder = Await ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($stream)) ([Windows.Graphics.Imaging.BitmapDecoder])',
    '  $bitmap = Await ($decoder.GetSoftwareBitmapAsync()) ([Windows.Graphics.Imaging.SoftwareBitmap])',
    '  $engine = [Windows.Media.Ocr.OcrEngine]::TryCreateFromUserProfileLanguages()',
    '  if (-not $engine) { $langs = [Windows.Media.Ocr.OcrEngine]::AvailableRecognizerLanguages; if ($langs.Count -gt 0) { $engine = [Windows.Media.Ocr.OcrEngine]::TryCreateFromLanguage($langs[0]) } }',
    `  if (-not $engine) { Write-Output '{"ok":false,"error":"系统未安装 OCR 语言包"}'; exit 0 }`,
    '  $result = Await ($engine.RecognizeAsync($bitmap)) ([Windows.Media.Ocr.OcrResult])',
    '  $lines = @($result.Lines | ForEach-Object {',
    '    $line = $_',
    '    $minX = 999999; $minY = 999999; $maxX = 0; $maxY = 0',
    '    foreach ($word in $line.Words) {',
    '      $rect = $word.BoundingRect',
    '      if ($rect.X -lt $minX) { $minX = $rect.X }',
    '      if ($rect.Y -lt $minY) { $minY = $rect.Y }',
    '      if (($rect.X + $rect.Width) -gt $maxX) { $maxX = $rect.X + $rect.Width }',
    '      if (($rect.Y + $rect.Height) -gt $maxY) { $maxY = $rect.Y + $rect.Height }',
    '    }',
    '    if ($minX -eq 999999) { $minX = 0; $minY = 0; $maxX = 0; $maxY = 0 }',
    '    @{ text = $line.Text; x = [double]$minX; y = [double]$minY; w = [double]($maxX - $minX); h = [double]($maxY - $minY) }',
    '  })',
    '  $out = @{ ok = $true; lines = @($lines) }',
    '  $out | ConvertTo-Json -Compress -Depth 6',
    '} catch {',
    `  Write-Output ('{"ok":false,"error":"' + ($_.Exception.Message -replace '"','') + '"}')`,
    '}',
  ].join('\n');
}
function ensureScriptFile(name: string): string {
  const target = path.join(app.getPath('userData'), name);
  try {
    fs.mkdirSync(path.dirname(target), { recursive: true });
    const source = path.join(app.getAppPath(), 'scripts', name);
    if (fs.existsSync(source)) fs.copyFileSync(source, target);
  } catch {
    /* ignore */
  }
  return target;
}

function cleanOcrText(raw: string): string {
  let text = raw.replace(/[ \t]+/g, ' ').trim();
  text = text.replace(/([\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]) +(?=[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af])/g, '$1');
  text = text.replace(/ {2,}/g, ' ').trim();
  if (!text || /^[\s\p{P}\p{S}]+$/u.test(text)) return '';
  if (text.length === 1 && !/[A-Za-z0-9\u3400-\u9fff\u3040-\u30ff\uac00-\ud7af]/.test(text)) return '';
  return text;
}

/** 本地 RapidOCR（PP-OCRv4，中英识别准确率高于 Windows OCR）；不可用时返回 ok:false 走系统 OCR 兜底 */
async function recognizeRapidOcr(image: Electron.NativeImage): Promise<OcrResult> {
  try {
    const py = process.env.FUDAO_OCR_PYTHON || resolvePythonPath();
    const script = ensureScriptFile('rapid_ocr.py');
    if (!fs.existsSync(py) || !fs.existsSync(script)) return { ok: false, text: '', error: '本地 OCR 环境不存在' };
    const dir = path.join(app.getPath('userData'), 'ocr-temp');
    fs.mkdirSync(dir, { recursive: true });
    const file = path.join(dir, `ocr-${Date.now()}-${Math.random().toString(36).slice(2, 7)}.png`);
    fs.writeFileSync(file, image.toPNG());
    try {
      const stdout = await new Promise<string>((resolve, reject) => {
        execFile(
          py,
          [script, file],
          { timeout: 60000, maxBuffer: 8 * 1024 * 1024, windowsHide: true, env: { ...process.env, PYTHONIOENCODING: 'utf-8', PYTHONUTF8: '1' } },
          (error, out, errOut) => {
            if (error) reject(new Error(String(errOut || error.message).trim().slice(0, 300)));
            else resolve(String(out || ''));
          },
        );
      });
      const lines = String(stdout || '').trim().split(/\r?\n/).filter(Boolean);
      let parsed: { ok?: boolean; lines?: Array<{ text?: string; x?: number; y?: number; w?: number; h?: number; score?: number }>; error?: string } | null = null;
      for (let i = lines.length - 1; i >= 0; i -= 1) {
        try {
          parsed = JSON.parse(lines[i]);
          break;
        } catch {
          /* keep */
        }
      }
      if (!parsed) return { ok: false, text: '', error: 'OCR 输出解析失败' };
      if (!parsed.ok) return { ok: false, text: '', error: parsed.error || 'OCR 失败' };
      const boxes: OcrBoxInternal[] = [];
      for (const item of parsed.lines ?? []) {
        if (!item || typeof item !== 'object') continue;
        if (Number(item.score ?? 1) < 0.32) continue;
        const text = cleanOcrText(String(item.text ?? ''));
        if (!text) continue;
        boxes.push({ text, x: Number(item.x) || 0, y: Number(item.y) || 0, w: Number(item.w) || 0, h: Number(item.h) || 0 });
      }
      return { ok: true, text: boxes.map((b) => b.text).join('\n'), lines: boxes };
    } finally {
      try {
        fs.unlinkSync(file);
      } catch {
        /* ignore */
      }
    }
  } catch (err) {
    return { ok: false, text: '', error: err instanceof Error ? err.message : '本地 OCR 失败' };
  }
}

async function recognizeBest(image: Electron.NativeImage): Promise<OcrResult> {
  const rapid = await recognizeRapidOcr(image);
  if (rapid.ok && (rapid.lines?.length ?? 0) > 0) return rapid;
  return recognizeImageBoxes(image, 2.5);
}

interface OcrBoxInternal {
  text: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

async function recognizeText(dataUrl: string): Promise<OcrResult> {
  const decoded = decodeDataUrl(dataUrl);
  if (!decoded) return { ok: false, text: '', error: '图片数据无效' };
  const file = tempFile('png');
  try {
    fs.writeFileSync(file, decoded.buffer);
    const stdout = await runPowerShellScript(ocrScript(file), 15000);
    if (!stdout) return { ok: false, text: '', error: 'OCR 服务启动失败' };
    const line = stdout.split(/\r?\n/).map((s) => s.trim()).filter(Boolean).pop() ?? '';
    const parsed = JSON.parse(line) as { ok?: boolean; lines?: Array<string | { text?: string; x?: number; y?: number; w?: number; h?: number }>; error?: string };
    if (!parsed.ok) return { ok: false, text: '', error: parsed.error || '识别失败' };
    const cleanLine = (raw: string): string => {
      let text = raw.replace(/[ 	]+/g, ' ').trim();
      // Windows OCR 会在中日韩字符之间插空格，去掉；再剔除纯符号行
      text = text.replace(/([぀-ヿ㐀-鿿가-힯]) +(?=[぀-ヿ㐀-鿿가-힯])/g, '$1');
      text = text.replace(/ {2,}/g, ' ').trim();
      if (!text || /^[\s\p{P}\p{S}]+$/u.test(text)) return '';
      if (text.length === 1 && !/[A-Za-z0-9㐀-鿿぀-ヿ가-힯]/.test(text)) return '';
      return text;
    };
    const lines: OcrBoxInternal[] = [];
    for (const item of parsed.lines ?? []) {
      if (typeof item === 'string') {
        const text = cleanLine(item);
        if (text) lines.push({ text, x: 0, y: 0, w: 0, h: 0 });
      } else if (item && typeof item === 'object') {
        const text = cleanLine(String(item.text ?? ''));
        if (text) lines.push({ text, x: Number(item.x) || 0, y: Number(item.y) || 0, w: Number(item.w) || 0, h: Number(item.h) || 0 });
      }
    }
    return { ok: true, text: lines.map((l) => l.text).join('\n'), lines };
  } catch {
    return { ok: false, text: '', error: '识别失败：系统 OCR 不可用' };
  } finally {
    try {
      fs.unlinkSync(file);
    } catch {
      /* ignore */
    }
  }
}

/** 截图翻译用：先放大 2 倍再 OCR，识别更准，坐标再缩回原截图 */
async function recognizeImageBoxes(image: Electron.NativeImage, upscale = 2): Promise<OcrResult> {
  try {
    const size = image.getSize();
    const factor = upscale > 1 ? Math.max(1, Math.min(3, upscale)) : 1;
    const scaled = factor > 1 ? image.resize({ width: Math.round(size.width * factor), height: Math.round(size.height * factor), quality: 'best' }) : image;
    const res = await recognizeText(scaled.toDataURL());
    if (!res.ok) return res;
    const lines = (res.lines ?? []).map((line) => ({
      text: line.text,
      x: line.x / factor,
      y: line.y / factor,
      w: line.w / factor,
      h: line.h / factor,
    }));
    return { ok: true, text: lines.map((l) => l.text).join('\n'), lines };
  } catch {
    return { ok: false, text: '', error: '识别失败' };
  }
}
async function translateText(text: string, from: string, to: string): Promise<TranslateResult> {
  const clean = text.trim().slice(0, 2000);
  if (!clean) return { ok: false, text: '', error: '要翻译的内容是空的' };
  const detect = (value: string) =>
    /[\u3040-\u30ff]/.test(value) ? 'ja' : /[\uac00-\ud7af]/.test(value) ? 'ko' : /[\u4e00-\u9fff]/.test(value) ? 'zh-CN' : 'en';
  let source = ['zh-CN', 'en', 'ja', 'ko', 'fr'].includes(from) ? from : detect(clean);
  if (source === to) source = to === 'zh-CN' ? 'en' : 'zh-CN';
  try {
    const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(clean)}&langpair=${encodeURIComponent(source)}|${encodeURIComponent(to)}`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 9000);
    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) return { ok: false, text: '', error: `翻译接口返回 ${res.status}` };
    const json = (await res.json()) as { responseData?: { translatedText?: string }; responseStatus?: number };
    const out = json.responseData?.translatedText ?? '';
    if (!out || (typeof json.responseStatus === 'number' && json.responseStatus !== 200)) {
      return { ok: false, text: '', error: '没有拿到翻译结果' };
    }
    return { ok: true, text: out };
  } catch {
    return { ok: false, text: '', error: '翻译失败：离线或接口不可用' };
  }
}

async function pickDirectory(title: string): Promise<string | null> {
  if (TEST_DIR) return TEST_DIR;
  if (TEST_MODE) return null;
  const win = BrowserWindow.getFocusedWindow();
  const options = { title, properties: ['openDirectory' as const] };
  const result = win ? await dialog.showOpenDialog(win, options) : await dialog.showOpenDialog(options);
  return result.canceled ? null : result.filePaths[0] ?? null;
}

function listDirectory(dir: string): DirEntry[] {
  const out: DirEntry[] = [];
  try {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.name.startsWith('.')) continue;
      const full = path.join(dir, entry.name);
      let size = 0;
      try {
        size = entry.isDirectory() ? 0 : fs.statSync(full).size;
      } catch {
        /* ignore */
      }
      out.push({ path: full, name: entry.name, size, isDir: entry.isDirectory() });
    }
  } catch {
    /* ignore */
  }
  return out.sort((a, b) => Number(b.isDir) - Number(a.isDir) || a.name.localeCompare(b.name, 'zh-CN'));
}

function hashFile(file: string): string | null {
  try {
    const stat = fs.statSync(file);
    if (!stat.isFile() || stat.size > 120 * 1024 * 1024) return null;
    return crypto.createHash('sha1').update(fs.readFileSync(file)).digest('hex');
  } catch {
    return null;
  }
}

function scanDirectory(root: string): FileScanResult {
  const files: FileScanItem[] = [];
  const walk = (dir: string, depth: number) => {
    if (depth > 6 || files.length >= 6000) return;
    let entries: fs.Dirent[] = [];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (files.length >= 6000) break;
      if (entry.name.startsWith('.') || entry.name === 'node_modules') continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full, depth + 1);
      else if (entry.isFile()) {
        try {
          const stat = fs.statSync(full);
          files.push({ path: full, name: entry.name, size: stat.size });
        } catch {
          /* ignore */
        }
      }
    }
  };
  walk(root, 0);
  const large = [...files].sort((a, b) => b.size - a.size).slice(0, 30);
  const bySize = new Map<number, FileScanItem[]>();
  for (const file of files) {
    if (file.size <= 0) continue;
    const list = bySize.get(file.size) ?? [];
    list.push(file);
    bySize.set(file.size, list);
  }
  const duplicates: FileScanResult['duplicates'] = [];
  for (const [size, list] of bySize) {
    if (list.length < 2 || size > 120 * 1024 * 1024) continue;
    const groups = new Map<string, FileScanItem[]>();
    for (const file of list) {
      const hash = hashFile(file.path);
      if (!hash) continue;
      const group = groups.get(hash) ?? [];
      group.push(file);
      groups.set(hash, group);
    }
    for (const [hash, group] of groups) {
      if (group.length >= 2) duplicates.push({ hash, size, files: group });
    }
  }
  return { root, large, duplicates: duplicates.slice(0, 80) };
}

async function batchRename(pairs: BatchRenamePair[]): Promise<BatchRenameResult> {
  const valid: Array<{ from: string; to: string }> = [];
  for (const pair of Array.isArray(pairs) ? pairs : []) {
    if (!pair || typeof pair.from !== 'string' || typeof pair.to !== 'string') continue;
    const to = pair.to.trim();
    if (!to || /[\\/:*?"<>|]/.test(to)) return { ok: false, renamed: 0, error: `文件名不合法：${pair.to}` };
    const from = path.resolve(pair.from);
    const target = path.join(path.dirname(from), to);
    if (from === target) continue;
    if (!fs.existsSync(from)) return { ok: false, renamed: 0, error: `源文件不存在：${pair.from}` };
    if (fs.existsSync(target)) return { ok: false, renamed: 0, error: `目标已存在：${to}` };
    valid.push({ from, to: target });
  }
  let renamed = 0;
  try {
    for (const item of valid) {
      fs.renameSync(item.from, item.to);
      renamed += 1;
    }
  } catch (error) {
    return { ok: false, renamed, error: `重命名中断：${(error as Error).message}` };
  }
  return { ok: true, renamed };
}

async function archiveZip(op: 'compress' | 'extract'): Promise<ArchiveResult> {
  if (TEST_MODE) return { ok: false, message: '测试模式不弹压缩包对话框' };
  const win = BrowserWindow.getFocusedWindow();
  const openOptions = (options: Electron.OpenDialogOptions) => (win ? dialog.showOpenDialog(win, options) : dialog.showOpenDialog(options));
  if (op === 'compress') {
    const picked = await openOptions({ title: '选择要压缩的文件', properties: ['openFile', 'multiSelections'] });
    if (picked.canceled || !picked.filePaths.length) return { ok: false, message: '已取消' };
    const save = await dialog.showSaveDialog(win ?? undefined as never, {
      title: '保存压缩包',
      defaultPath: path.join(path.dirname(picked.filePaths[0]), 'fudao-archive.zip'),
      filters: [{ name: 'ZIP 压缩包', extensions: ['zip'] }],
    });
    if (save.canceled || !save.filePath) return { ok: false, message: '已取消' };
    const list = picked.filePaths.map(psQuote).join(',');
    const script = [`$ErrorActionPreference='Stop'`, `Compress-Archive -LiteralPath @(${list}) -DestinationPath ${psQuote(save.filePath)} -Force`].join('\n');
    const out = await runPowerShellScript(script, 30000);
    return out === null ? { ok: false, message: '压缩失败，请检查文件是否被占用' } : { ok: true, message: `已压缩到 ${save.filePath}`, path: save.filePath };
  }
  const picked = await openOptions({ title: '选择 zip 压缩包', properties: ['openFile'], filters: [{ name: 'ZIP', extensions: ['zip'] }] });
  if (picked.canceled || !picked.filePaths[0]) return { ok: false, message: '已取消' };
  const folder = await pickDirectory('选择解压到哪个文件夹');
  if (!folder) return { ok: false, message: '已取消' };
  const script = [`$ErrorActionPreference='Stop'`, `Expand-Archive -LiteralPath ${psQuote(picked.filePaths[0])} -DestinationPath ${psQuote(folder)} -Force`].join('\n');
  const out = await runPowerShellScript(script, 30000);
  return out === null ? { ok: false, message: '解压失败，压缩包可能已损坏' } : { ok: true, message: `已解压到 ${folder}`, path: folder };
}

function parseRanges(text: string, pageCount: number): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  for (const part of text.split(/[，,\s]+/).filter(Boolean)) {
    const match = /^(\d+)(?:-(\d+))?$/.exec(part);
    if (!match) return [];
    const start = Math.max(1, Math.min(pageCount, Number(match[1])));
    const end = Math.max(1, Math.min(pageCount, Number(match[2] ?? match[1])));
    if (start > end) return [];
    out.push([start, end]);
  }
  return out;
}

async function pdfMerge(request: PdfMergeRequest): Promise<PdfResult> {
  try {
    const paths = (request?.paths ?? []).filter((item) => typeof item === 'string' && item);
    if (paths.length < 2) return { ok: false, message: '至少选择两个 PDF' };
    const { PDFDocument } = await import('pdf-lib');
    const merged = await PDFDocument.create();
    for (const file of paths) {
      const doc = await PDFDocument.load(fs.readFileSync(file), { ignoreEncryption: true });
      const pages = await merged.copyPages(doc, doc.getPageIndices());
      pages.forEach((page) => merged.addPage(page));
    }
    const bytes = await merged.save();
    const out = await saveBuffer(request.name || 'fudao-merged.pdf', Buffer.from(bytes), [{ name: 'PDF', extensions: ['pdf'] }]);
    return out ? { ok: true, message: `已合并到 ${out}`, paths: [out] } : { ok: false, message: '已取消保存' };
  } catch (error) {
    return { ok: false, message: `合并失败：${(error as Error).message}` };
  }
}

async function pdfSplit(request: PdfSplitRequest): Promise<PdfResult> {
  try {
    if (!request?.path || !fs.existsSync(request.path)) return { ok: false, message: '找不到 PDF 文件' };
    const { PDFDocument } = await import('pdf-lib');
    const source = await PDFDocument.load(fs.readFileSync(request.path), { ignoreEncryption: true });
    const count = source.getPageCount();
    const ranges = parseRanges(request.ranges || `1-${count}`, count);
    if (!ranges.length) return { ok: false, message: '页码范围格式不对，例如 1-3,5' };
    const base = path.basename(request.path, path.extname(request.path));
    const dir = path.dirname(request.path);
    const outputs: string[] = [];
    for (const [start, end] of ranges) {
      const target = await PDFDocument.create();
      const pages = await target.copyPages(source, Array.from({ length: end - start + 1 }, (_, i) => start - 1 + i));
      pages.forEach((page) => target.addPage(page));
      const bytes = await target.save();
      const file = path.join(dir, `${base}_p${start}${end > start ? `-${end}` : ''}.pdf`);
      fs.writeFileSync(file, Buffer.from(bytes));
      outputs.push(file);
    }
    return { ok: true, message: `已拆分出 ${outputs.length} 个 PDF`, paths: outputs };
  } catch (error) {
    return { ok: false, message: `拆分失败：${(error as Error).message}` };
  }
}

function probeNetwork(request: NetProbeRequest): Promise<{ ok: boolean; output: string }> {
  const host = String(request?.host ?? '').trim();
  if (!/^[a-zA-Z0-9_.:-]{1,253}$/.test(host)) return Promise.resolve({ ok: false, output: '请输入合法的域名或 IP' });
  const args = request.op === 'dns' ? ['-NoProfile', '-Command', `nslookup ${host}`] : ['-n', '4', host];
  const file = request.op === 'dns' ? 'powershell.exe' : 'ping.exe';
  return new Promise((resolve) => {
    execFile(file, args, { windowsHide: true, timeout: 15000 }, (error, stdout, stderr) => {
      const text = `${stdout ?? ''}${stderr ?? ''}`.trim();
      resolve({ ok: !error, output: text || (error ? '请求超时或主机不可达' : '') });
    });
  });
}

/* ---------------- 局域网快传（仅在插件打开时启动） ---------------- */
let lanServer: http.Server | null = null;
let lanInfo: LanTransferInfo = { ok: false };

function lanAddress(): string {
  const interfaces = os.networkInterfaces();
  const candidates: string[] = [];
  for (const list of Object.values(interfaces)) {
    for (const item of list ?? []) {
      if (item.family !== 'IPv4' || item.internal) continue;
      candidates.push(item.address);
    }
  }
  return candidates.find((ip) => /^192\.168\.|^10\.|^172\.(1[6-9]|2\d|3[01])\./.test(ip)) ?? candidates[0] ?? '127.0.0.1';
}

function lanPage(port: number): string {
  return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>汐云快传</title>
  <style>body{font-family:system-ui,'Microsoft YaHei',sans-serif;background:#171225;color:#f4f0ff;margin:0;padding:24px}main{max-width:560px;margin:0 auto}h1{font-size:22px}p{opacity:.75;font-size:14px}label{display:block;margin:20px 0 8px;font-size:14px}.btn{display:block;width:100%;box-sizing:border-box;padding:14px;border:0;border-radius:14px;background:#6f85ff;color:#fff;font-size:15px;text-align:center;cursor:pointer}input[type=file]{width:100%;box-sizing:border-box;padding:12px;border-radius:12px;background:#251d3b;color:#fff;border:1px solid #443763}.file{display:flex;justify-content:space-between;padding:10px 0;border-bottom:1px solid #342a52;font-size:13px}</style></head>
  <body><main><h1>汐云 · 局域网快传</h1><p>手机和电脑连同一个 Wi-Fi，选文件传过来就行。</p>
  <label>选择文件</label><input id="f" type="file" multiple>
  <button class="btn" id="up">发送到电脑</button><p id="msg" style="margin-top:12px"></p><h2 style="font-size:16px;margin-top:28px">已收到的文件</h2><div id="list">加载中…</div></main>
  <script>
  const port=${port};
  const code=new URLSearchParams(location.search).get('c')||'';
  async function refresh(){const r=await fetch('/list?c='+encodeURIComponent(code));const j=await r.json();const el=document.getElementById('list');el.innerHTML=j.length?j.map(f=>'<div class="file"><span>'+f.name.replace(/</g,'&lt;')+'</span><span>'+f.size+' B</span></div>').join(''):'<div class="file">还没有文件</div>';}
  document.getElementById('up').onclick=async()=>{const files=[...document.getElementById('f').files];if(!files.length){document.getElementById('msg').textContent='先选文件';return}for(let i=0;i<files.length;i++){document.getElementById('msg').textContent='正在发送 '+(i+1)+'/'+files.length;const r=await fetch('/upload?c='+encodeURIComponent(code)+'&name='+encodeURIComponent(files[i].name),{method:'POST',body:files[i]});if(!r.ok){document.getElementById('msg').textContent='发送失败：'+files[i].name;return}}document.getElementById('msg').textContent='发送完成';refresh();};
  refresh();
  </script></body></html>`;
}

function startLan(): Promise<LanTransferInfo> {
  if (lanServer && lanInfo.ok) return Promise.resolve(lanInfo);
  return new Promise((resolve) => {
    const folder = path.join(app.getPath('userData'), 'lan-inbox');
    try {
      fs.mkdirSync(folder, { recursive: true });
    } catch {
      resolve({ ok: false, error: '无法创建接收目录' });
      return;
    }
    const server = http.createServer((req, res) => {
      const url = new URL(req.url ?? '/', 'http://localhost');
      if (!lanInfo.code || url.searchParams.get('c') !== lanInfo.code) {
        res.writeHead(403, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end('<!doctype html><meta charset="utf-8"><body style="font-family:system-ui;padding:24px"><h2>需要配对码</h2><p>请用电脑端「局域网快传」页面显示的二维码重新扫码。</p></body>');
        return;
      }
      if (req.method === 'GET' && url.pathname === '/') {
        const bind = server.address();
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(lanPage(bind && typeof bind === 'object' ? bind.port : 0));
        return;
      }
      if (req.method === 'GET' && url.pathname === '/list') {
        const files = fs.existsSync(folder) ? fs.readdirSync(folder).map((name) => {
          try {
            return { name, size: fs.statSync(path.join(folder, name)).size };
          } catch {
            return null;
          }
        }).filter(Boolean) : [];
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify(files));
        return;
      }
      if (req.method === 'POST' && url.pathname === '/upload') {
        const name = path.basename(url.searchParams.get('name') || `file-${Date.now()}`);
        const safe = name.replace(/[\\/:*?"<>|]/g, '_').slice(0, 180) || `file-${Date.now()}`;
        const target = path.join(folder, safe);
        const chunks: Buffer[] = [];
        let total = 0;
        req.on('data', (chunk: Buffer) => {
          total += chunk.length;
          if (total <= 300 * 1024 * 1024) chunks.push(chunk);
        });
        req.on('end', () => {
          if (total > 300 * 1024 * 1024) {
            res.writeHead(413);
            res.end('too large');
            return;
          }
          try {
            fs.writeFileSync(target, Buffer.concat(chunks));
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ ok: true, name: safe }));
          } catch {
            res.writeHead(500);
            res.end('write failed');
          }
        });
        return;
      }
      if (req.method === 'GET' && url.pathname.startsWith('/file/')) {
        const name = path.basename(decodeURIComponent(url.pathname.slice(6)));
        const file = path.join(folder, name);
        if (!fs.existsSync(file)) {
          res.writeHead(404);
          res.end('not found');
          return;
        }
        res.writeHead(200, { 'Content-Type': 'application/octet-stream', 'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(name)}` });
        fs.createReadStream(file).pipe(res);
        return;
      }
      res.writeHead(404);
      res.end('not found');
    });
    server.on('error', () => {
      lanServer = null;
      resolve({ ok: false, error: '快传服务启动失败（端口可能被占用）' });
    });
    server.listen(0, '0.0.0.0', () => {
      const address = server.address();
      const port = address && typeof address === 'object' ? address.port : 0;
      lanServer = server;
      const code = String(Math.floor(100000 + Math.random() * 900000));
      lanInfo = { ok: true, url: `http://${lanAddress()}:${port}/?c=${code}`, code, folder };
      resolve(lanInfo);
    });
  });
}

function stopLan(): LanTransferInfo {
  try {
    lanServer?.close();
  } catch {
    /* ignore */
  }
  lanServer = null;
  lanInfo = { ok: false };
  return lanInfo;
}

const waitMs = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function wheelScript(x: number, y: number): string {
  return [
    'Add-Type -AssemblyName System.Windows.Forms',
    'Add-Type -AssemblyName System.Drawing',
    '$sig = @"',
    'using System;',
    'using System.Runtime.InteropServices;',
    'public static class FudaoWheel {',
    '  [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();',
    '  [DllImport("user32.dll")] public static extern void mouse_event(uint f, uint dx, uint dy, int data, UIntPtr extra);',
    '}',
    '"@',
    'Add-Type -TypeDefinition $sig',
    '[FudaoWheel]::SetProcessDPIAware() | Out-Null',
    `[System.Windows.Forms.Cursor]::Position = New-Object System.Drawing.Point(${x}, ${y})`,
    '[FudaoWheel]::mouse_event(0x0800, 0, 0, -480, [UIntPtr]::Zero)',
  ].join('\n');
}

async function captureLong(getWindow: () => BrowserWindow | null, raw: LongShotRequest): Promise<LongShotResult> {
  if (TEST_MODE) return { ok: false, frames: [], error: '测试模式不执行自动滚动' };
  const rect = raw?.rect;
  if (!rect || ![rect.x, rect.y, rect.w, rect.h].every((value) => Number.isFinite(value))) {
    return { ok: false, frames: [], error: '截图区域无效' };
  }
  const frames = Math.max(2, Math.min(12, Math.round(Number(raw?.frames) || 4)));
  const win = getWindow();
  const wasVisible = !!win && !win.isDestroyed() && win.isVisible();
  try {
    if (win && !win.isDestroyed()) win.hide();
    await waitMs(420);
    const captured: string[] = [];
    const take = async () => {
      const shot = await captureScreen();
      if (!shot) throw new Error('屏幕捕获失败');
      const image = nativeImage.createFromDataURL(shot.dataUrl);
      const x = Math.max(0, Math.min(shot.width - 1, Math.round(rect.x * shot.width)));
      const y = Math.max(0, Math.min(shot.height - 1, Math.round(rect.y * shot.height)));
      const width = Math.max(1, Math.min(shot.width - x, Math.round(rect.w * shot.width)));
      const height = Math.max(1, Math.min(shot.height - y, Math.round(rect.h * shot.height)));
      captured.push(image.crop({ x, y, width, height }).toDataURL());
    };
    await take();
    const display = screen.getPrimaryDisplay();
    const scale = display.scaleFactor || 1;
    const cx = Math.round((display.bounds.x + (rect.x + rect.w / 2) * display.bounds.width) * scale);
    const cy = Math.round((display.bounds.y + (rect.y + rect.h / 2) * display.bounds.height) * scale);
    const script = wheelScript(cx, cy);
    for (let i = 1; i < frames; i += 1) {
      await runPowerShellScript(script, 4000);
      await waitMs(700);
      await take();
    }
    return { ok: true, frames: captured };
  } catch (error) {
    return { ok: false, frames: [], error: error instanceof Error ? error.message : '自动截长图失败' };
  } finally {
    if (wasVisible && win && !win.isDestroyed()) win.showInactive();
  }
}

let shotWindow: BrowserWindow | null = null;
let shotDisplay: Electron.Display | null = null;
let shotBusy = false;
let shotMode: 'copy' | 'ocr' | 'ocr-text' | 'record' = 'copy';
let shotOcrLang = 'auto';
let shotOcrSettled = true;
let shotOwner: (() => BrowserWindow | null) | null = null;
let shotState: ShotState | null = null;

/** 参考 PixPin 的自由截图：不冻结、不隐藏主面板，直接透明全屏框选；松手后再抓屏 */
export async function openShotOverlay(getWindow: () => BrowserWindow | null, mode: 'copy' | 'ocr' | 'ocr-text' | 'record' = 'copy'): Promise<boolean> {
  shotMode = mode;
  shotOwner = getWindow;
  shotOcrSettled = mode === 'copy';
  if (shotWindow && !shotWindow.isDestroyed()) {
    shotWindow.show();
    shotWindow.focus();
    return true;
  }
  const point = screen.getCursorScreenPoint();
  const display = screen.getDisplayNearestPoint(point);
  shotDisplay = display;
  // 先把屏幕抓成静态底图：透明全屏窗口在部分机器上会渲染成不透明灰底，改为直接显示这张底图
  const base = await captureDisplay(display, 4096);
  shotState = base
    ? {
        dataUrl: base.dataUrl,
        width: base.width,
        height: base.height,
        displayWidth: display.bounds.width,
        displayHeight: display.bounds.height,
        displayScale: display.scaleFactor || 1,
      }
    : null;
  const win = new BrowserWindow({
    x: display.bounds.x,
    y: display.bounds.y,
    width: display.bounds.width,
    height: display.bounds.height,
    useContentSize: true,
    frame: false,
    transparent: true,
    backgroundColor: '#00000000',
    hasShadow: false,
    roundedCorners: false,
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    show: false,
    title: '自由截图',
    webPreferences: {
      preload: path.join(__dirname, '../src/preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      backgroundThrottling: false,
    },
  });
  shotWindow = win;
  win.setAlwaysOnTop(true, 'screen-saver');
  try {
    win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  } catch {
    /* ignore */
  }
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  if (DEV_URL) {
    void win.loadURL(`${DEV_URL.replace(/\/$/, '')}/shot.html`);
  } else {
    void win.loadFile(path.join(__dirname, '../../dist/shot.html'));
  }
  win.webContents.on('did-finish-load', () => {
    if (win.isDestroyed()) return;
    win.setAlwaysOnTop(true, 'screen-saver');
    win.show();
    win.focus();
  });
  win.on('closed', () => {
    if (shotWindow === win) shotWindow = null;
    if (shotDisplay) shotDisplay = null;
    shotBusy = false;
    shotState = null;
    if (!shotOcrSettled) {
      shotOcrSettled = true;
      try {
        if (shotMode === 'ocr') shotOwner?.()?.webContents.send(TRANSLATE_SHOT_EVENT, { ok: false, cancelled: true });
        else if (shotMode === 'ocr-text') shotOwner?.()?.webContents.send(OCR_SHOT_EVENT, { ok: false, cancelled: true });
        else if (shotMode === 'record') shotOwner?.()?.webContents.send(RECORD_REGION_EVENT, { cancelled: true });
      } catch {
        /* ignore */
      }
    }
    shotMode = 'copy';
    shotOwner = null;
  });
  return true;
}

async function captureShotRegion(raw: unknown): Promise<boolean> {
  const data = raw as { x?: unknown; y?: unknown; w?: unknown; h?: unknown; viewportWidth?: unknown; viewportHeight?: unknown } | null;
  if (!data) return false;
  const x = Number(data.x);
  const y = Number(data.y);
  const w = Number(data.w);
  const h = Number(data.h);
  const vw = Number(data.viewportWidth);
  const vh = Number(data.viewportHeight);
  if (![x, y, w, h, vw, vh].every(Number.isFinite) || w < 2 || h < 2 || vw <= 0 || vh <= 0) return false;
  const win = shotWindow;
  const display = shotDisplay;
  if (!win || win.isDestroyed() || !display || shotBusy) return false;
  shotBusy = true;
  try {
    if (shotMode === 'record') {
      shotOcrSettled = true;
      try {
        shotOwner?.()?.webContents.send(RECORD_REGION_EVENT, {
          x,
          y,
          w,
          h,
          displayWidth: display.bounds.width,
          displayHeight: display.bounds.height,
        });
      } catch {
        /* ignore */
      }
      if (!win.isDestroyed()) win.close();
      shotBusy = false;
      return true;
    }
    // 优先用打开选区层时抓到的静态底图（选区层不再依赖透明窗口）；没有再退回实时抓屏
    let shot: CaptureResult | null = shotState
      ? { dataUrl: shotState.dataUrl, width: shotState.width, height: shotState.height }
      : null;
    if (!shot) {
      win.hide();
      await new Promise((resolve) => setTimeout(resolve, 140));
      shot = await captureDisplay(display, 4096);
    }
    if (!shot) {
      if (!win.isDestroyed()) {
        win.show();
        win.focus();
      }
      shotBusy = false;
      return false;
    }
    const rx = shot.width / vw;
    const ry = shot.height / vh;
    const sx = Math.max(0, Math.min(shot.width - 1, Math.round(x * rx)));
    const sy = Math.max(0, Math.min(shot.height - 1, Math.round(y * ry)));
    const sw = Math.max(1, Math.min(shot.width - sx, Math.round(w * rx)));
    const sh = Math.max(1, Math.min(shot.height - sy, Math.round(h * ry)));
    const image = nativeImage.createFromDataURL(shot.dataUrl);
    const cropped = image.crop({ x: sx, y: sy, width: sw, height: sh });
    if (shotMode === 'ocr-text') {
      const ocr = await recognizeBest(cropped);
      shotOcrSettled = true;
      try {
        shotOwner?.()?.webContents.send(OCR_SHOT_EVENT, { ok: ocr.ok, text: ocr.text, error: ocr.error });
      } catch {
        /* ignore */
      }
      if (!win.isDestroyed()) win.close();
      shotBusy = false;
      return true;
    }
    if (shotMode === 'ocr') {
      const ocr = await recognizeBest(cropped);
      shotOcrSettled = true;
      try {
        shotOwner?.()?.webContents.send(TRANSLATE_SHOT_EVENT, {
          ok: ocr.ok,
          text: ocr.text,
          error: ocr.error,
          image: cropped.toDataURL(),
          width: cropped.getSize().width,
          height: cropped.getSize().height,
          cssWidth: w,
          cssHeight: h,
          screenX: display.bounds.x + x,
          screenY: display.bounds.y + y,
          displayX: display.bounds.x,
          displayY: display.bounds.y,
          lines: ocr.lines ?? [],
          lang: shotOcrLang,
        });
      } catch {
        /* ignore */
      }
      if (!win.isDestroyed()) win.close();
      shotBusy = false;
      return true;
    }
    clipboard.writeImage(cropped);
    if (!win.isDestroyed()) win.close();
    shotBusy = false;
    return true;
  } catch {
    if (!win.isDestroyed()) {
      win.show();
      win.focus();
    }
    shotBusy = false;
    return false;
  }
}

function ensureWhisperScript(): string {
  const target = path.join(app.getPath('userData'), 'whisper_stt.py');
  try {
    fs.mkdirSync(path.dirname(target), { recursive: true });
    const source = path.join(app.getAppPath(), 'scripts', 'whisper_stt.py');
    if (fs.existsSync(source)) fs.copyFileSync(source, target);
  } catch {
    /* ignore */
  }
  return target;
}

/** 本地语音识别：Comfy 环境里的 transformers Whisper（模型缓存放在 D 盘） */
async function recognizeVoice(audioBase64: string, lang: string): Promise<TranslateVoiceResult> {
  if (!audioBase64) return { ok: false, text: '', error: '没有收到录音' };
  const py = process.env.FUDAO_WHISPER_PYTHON || resolvePythonPath();
  const script = ensureWhisperScript();
  if (!fs.existsSync(py)) return { ok: false, text: '', error: '本地语音识别环境不存在' };
  if (!fs.existsSync(script)) return { ok: false, text: '', error: '语音识别脚本缺失' };
  const dir = path.join(app.getPath('userData'), 'voice-temp');
  fs.mkdirSync(dir, { recursive: true });
  const wav = path.join(dir, `voice-${Date.now()}-${Math.random().toString(36).slice(2, 7)}.wav`);
  try {
    fs.writeFileSync(wav, Buffer.from(audioBase64, 'base64'));
    const hfHome = process.env.FUDAO_HF_HOME || 'D:\\AI\\zhuomian\\.runtime\\hf-cache';
    const result = await new Promise<TranslateVoiceResult>((resolve) => {
      execFile(
        py,
        [script, wav, lang || 'auto'],
        {
          timeout: 240000,
          maxBuffer: 8 * 1024 * 1024,
          windowsHide: true,
          env: { ...process.env, HF_HOME: hfHome, HF_HUB_OFFLINE: '1', TRANSFORMERS_OFFLINE: '1', PYTHONIOENCODING: 'utf-8', PYTHONUTF8: '1' },
        },
        (error, stdout, stderr) => {
          const lines = String(stdout || '').trim().split(/\r?\n/).filter(Boolean);
          for (let i = lines.length - 1; i >= 0; i -= 1) {
            try {
              const parsed = JSON.parse(lines[i]) as { ok?: boolean; text?: string; error?: string };
              if (parsed && typeof parsed === 'object') {
                resolve({ ok: parsed.ok === true, text: String(parsed.text || ''), error: parsed.error });
                return;
              }
            } catch {
              /* keep looking */
            }
          }
          resolve({ ok: false, text: '', error: String(stderr || error?.message || '语音识别失败').trim().slice(0, 300) });
        },
      );
    });
    return result;
  } finally {
    try {
      fs.unlinkSync(wav);
    } catch {
      /* ignore */
    }
  }
}

let resultWindow: BrowserWindow | null = null;
let resultPayload: import('../src/shared/ipc').TranslateShotResultPayload | null = null;

async function openTranslateResult(raw: unknown): Promise<boolean> {
  const data = raw as { image?: unknown; x?: unknown; y?: unknown; w?: unknown; h?: unknown; lines?: unknown } | null;
  if (!data || typeof data.image !== 'string') return false;
  const absX = Number(data.x) || 0;
  const absY = Number(data.y) || 0;
  const w = Math.max(1, Number(data.w) || 1);
  const h = Math.max(1, Number(data.h) || 1);
  const lines = Array.isArray(data.lines)
    ? (data.lines as Array<{ text?: unknown; x?: unknown; y?: unknown; w?: unknown; h?: unknown; translated?: unknown }>)
        .map((line) => ({
          text: String(line.text ?? ''),
          x: Number(line.x) || 0,
          y: Number(line.y) || 0,
          w: Number(line.w) || 0,
          h: Number(line.h) || 0,
          translated: String(line.translated ?? ''),
        }))
        .filter((line) => line.text && line.translated)
    : [];
  const display = screen.getDisplayNearestPoint({ x: Math.round(absX), y: Math.round(absY) });
  resultPayload = {
    image: data.image,
    x: absX - display.bounds.x,
    y: absY - display.bounds.y,
    w,
    h,
    lines,
  };
  if (resultWindow && !resultWindow.isDestroyed()) resultWindow.close();
  const win = new BrowserWindow({
    x: display.bounds.x,
    y: display.bounds.y,
    width: display.bounds.width,
    height: display.bounds.height,
    useContentSize: true,
    frame: false,
    transparent: true,
    backgroundColor: '#00000000',
    hasShadow: false,
    roundedCorners: false,
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    show: false,
    title: '截图翻译',
    webPreferences: {
      preload: path.join(__dirname, '../src/preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      backgroundThrottling: false,
    },
  });
  resultWindow = win;
  win.setAlwaysOnTop(true, 'screen-saver');
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  if (DEV_URL) {
    void win.loadURL(`${DEV_URL.replace(/\/$/, '')}/tr-result.html`);
  } else {
    void win.loadFile(path.join(__dirname, '../../dist/tr-result.html'));
  }
  win.webContents.on('did-finish-load', () => {
    if (win.isDestroyed()) return;
    win.setAlwaysOnTop(true, 'screen-saver');
    win.show();
    win.focus();
  });
  win.on('closed', () => {
    if (resultWindow === win) resultWindow = null;
    resultPayload = null;
  });
  return true;
}

let liveWindow: BrowserWindow | null = null;
let liveWorker: ChildProcess | null = null;
let liveReady: Promise<boolean> | null = null;
const livePending = new Map<number, (result: TranslateVoiceResult) => void>();
let liveSeq = 0;
let liveLineCounter = 0;
let liveLines: LiveLine[] = [];
let liveTargetName = '中文';
let liveOwner: (() => BrowserWindow | null) | null = null;

function ensureWhisperWorkerScript(): string {
  const target = path.join(app.getPath('userData'), 'whisper_worker.py');
  try {
    fs.mkdirSync(path.dirname(target), { recursive: true });
    const source = path.join(app.getAppPath(), 'scripts', 'whisper_worker.py');
    if (fs.existsSync(source)) fs.copyFileSync(source, target);
  } catch {
    /* ignore */
  }
  return target;
}

function ensureLiveWorker(): Promise<boolean> {
  if (liveWorker && !liveWorker.killed && liveReady) return liveReady;
  const py = process.env.FUDAO_WHISPER_PYTHON || resolvePythonPath();
  const script = ensureWhisperWorkerScript();
  if (!fs.existsSync(py) || !fs.existsSync(script)) {
    liveReady = Promise.resolve(false);
    return liveReady;
  }
  const hfHome = process.env.FUDAO_HF_HOME || 'D:\\AI\\zhuomian\\.runtime\\hf-cache';
  const worker = spawn(py, [script], {
    env: { ...process.env, HF_HOME: hfHome, HF_HUB_OFFLINE: '1', TRANSFORMERS_OFFLINE: '1', PYTHONIOENCODING: 'utf-8', PYTHONUTF8: '1' },
    stdio: ['pipe', 'pipe', 'pipe'],
    windowsHide: true,
  });
  liveWorker = worker;
  liveReady = new Promise<boolean>((resolve) => {
    let settled = false;
    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      resolve(ok);
      if (!ok) {
        try {
          worker.kill();
        } catch {
          /* ignore */
        }
      }
    };
    let buf = '';
    worker.stdout?.on('data', (chunk: Buffer) => {
      buf += chunk.toString('utf8');
      let idxLine = buf.indexOf('\n');
      while (idxLine >= 0) {
        const line = buf.slice(0, idxLine).trim();
        buf = buf.slice(idxLine + 1);
        if (line) {
          try {
            const msg = JSON.parse(line) as { ready?: boolean; id?: number; ok?: boolean; text?: string; error?: string };
            if (typeof msg.ready === 'boolean') {
              finish(msg.ready);
            } else if (typeof msg.id === 'number' && livePending.has(msg.id)) {
              const cb = livePending.get(msg.id)!;
              livePending.delete(msg.id);
              cb({ ok: msg.ok !== false, text: String(msg.text || ''), error: msg.error });
            }
          } catch {
            /* ignore non-json */
          }
        }
        idxLine = buf.indexOf('\n');
      }
    });
    worker.stderr?.on('data', () => undefined);
    worker.on('exit', () => {
      if (liveWorker === worker) {
        liveWorker = null;
        liveReady = null;
      }
      for (const [id, cb] of livePending) {
        cb({ ok: false, text: '', error: '语音识别进程已退出' });
        livePending.delete(id);
      }
      finish(false);
    });
    setTimeout(() => finish(false), 180000);
  });
  return liveReady;
}

async function liveTranscribe(audioBase64: string, lang: string): Promise<TranslateVoiceResult> {
  if (!audioBase64) return { ok: false, text: '', error: '没有收到音频' };
  const ok = await ensureLiveWorker();
  if (!ok) return { ok: false, text: '', error: '本地语音模型启动失败' };
  const id = ++liveSeq;
  return new Promise<TranslateVoiceResult>((resolve) => {
    const timer = setTimeout(() => {
      if (livePending.delete(id)) resolve({ ok: false, text: '', error: '语音识别超时' });
    }, 60000);
    livePending.set(id, (result) => {
      clearTimeout(timer);
      resolve(result);
    });
    try {
      liveWorker?.stdin?.write(JSON.stringify({ id, audio: audioBase64, lang: lang || 'auto' }) + '\n');
    } catch {
      clearTimeout(timer);
      livePending.delete(id);
      resolve({ ok: false, text: '', error: '语音识别进程不可用' });
    }
  });
}

function ensureLiveWindow(): boolean {
  if (liveWindow && !liveWindow.isDestroyed()) {
    liveWindow.showInactive();
    return true;
  }
  const wa = screen.getPrimaryDisplay().workArea;
  const nw = Math.min(1180, Math.max(320, Math.round(wa.width * 0.94)));
  const h = 180;
  const win = new BrowserWindow({
    x: wa.x + Math.round((wa.width - nw) / 2),
    y: wa.y + wa.height - h,
    width: nw,
    height: h,
    frame: false,
    transparent: true,
    backgroundColor: '#00000000',
    hasShadow: false,
    roundedCorners: false,
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    focusable: true,
    alwaysOnTop: true,
    show: false,
    title: '实时翻译',
    webPreferences: {
      preload: path.join(__dirname, '../src/preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      backgroundThrottling: false,
    },
  });
  liveWindow = win;
  win.setAlwaysOnTop(true, 'screen-saver');
  try {
    win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  } catch {
    /* ignore */
  }
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  if (DEV_URL) {
    void win.loadURL(`${DEV_URL.replace(/\/$/, '')}/live.html`);
  } else {
    void win.loadFile(path.join(__dirname, '../../dist/live.html'));
  }
  win.webContents.on('did-finish-load', () => {
    if (win.isDestroyed()) return;
    win.setAlwaysOnTop(true, 'screen-saver');
    win.showInactive();
  });
  win.on('closed', () => {
    if (liveWindow === win) liveWindow = null;
  });
  return true;
}

export function registerPluginIpc(getWindow: () => BrowserWindow | null = () => null): void {
  try {
    session.defaultSession.setDisplayMediaRequestHandler((_request, callback) => {
      void desktopCapturer
        .getSources({ types: ['screen'], thumbnailSize: { width: 1, height: 1 } })
        .then((sources) => {
          const primary = screen.getPrimaryDisplay();
          const source = sources.find((item) => String(primary.id) === item.display_id) ?? sources[0];
          callback(source ? { video: source, audio: 'loopback' } : {});
        })
        .catch(() => callback({}));
    });
  } catch {
    /* 某些测试环境没有屏幕捕获服务 */
  }

  ipcMain.handle('capture:screen', () => captureScreen());
  ipcMain.handle('shot:overlay', () => openShotOverlay(getWindow, 'copy'));
  ipcMain.handle('translate:ocr-shot', (_event, raw: unknown) => {
    const data = raw as { lang?: unknown } | null;
    shotOcrLang = typeof data?.lang === 'string' ? data.lang : 'auto';
    return openShotOverlay(getWindow, 'ocr');
  });
  ipcMain.handle('ocr:shot', () => openShotOverlay(getWindow, 'ocr-text'));
  ipcMain.handle('record:select-region', () => openShotOverlay(getWindow, 'record'));
  ipcMain.handle('translate:result-open', (_event, raw: unknown) => openTranslateResult(raw));
  ipcMain.handle('translate:result-state', () => resultPayload);
  ipcMain.handle('translate:result-close', () => {
    if (resultWindow && !resultWindow.isDestroyed()) {
      resultWindow.close();
      return true;
    }
    return false;
  });
  ipcMain.handle('translate:voice', async (_event, raw: unknown) => {
    const data = raw as { audioBase64?: unknown; lang?: unknown } | null;
    return recognizeVoice(String(data?.audioBase64 ?? ''), String(data?.lang ?? 'auto'));
  });
  ipcMain.handle('translate:live-start', async (_event, raw: unknown) => {
    const data = raw as { target?: unknown } | null;
    liveTargetName = String(data?.target || '中文').slice(0, 16);
    liveOwner = getWindow;
    const ok = await ensureLiveWorker();
    if (!ok) return false;
    return ensureLiveWindow();
  });
  ipcMain.handle('translate:live-meta', () => ({ target: liveTargetName }));
  ipcMain.handle('translate:live-interactive', (_event, raw: unknown) => {
    if (liveWindow && !liveWindow.isDestroyed()) liveWindow.setIgnoreMouseEvents(raw !== true, { forward: true });
    return true;
  });
  ipcMain.handle('translate:live-move', (_event, raw: unknown) => {
    if (!liveWindow || liveWindow.isDestroyed()) return false;
    const data = raw as { x?: unknown; y?: unknown } | null;
    const x = Number(data?.x);
    const y = Number(data?.y);
    if (!Number.isFinite(x) || !Number.isFinite(y)) return false;
    const bounds = liveWindow.getBounds();
    const display = screen.getDisplayNearestPoint({ x: Math.round(x + bounds.width / 2), y: Math.round(y + bounds.height - 40) });
    const b = display.bounds;
    const nx = Math.max(b.x - bounds.width + 280, Math.min(b.x + b.width - 280, x));
    const ny = Math.max(b.y - bounds.height + 90, Math.min(b.y + b.height - 90, y));
    liveWindow.setPosition(Math.round(nx), Math.round(ny), false);
    return true;
  });
  ipcMain.handle('translate:live-resize', (_event, raw: unknown) => {
    if (!liveWindow || liveWindow.isDestroyed()) return false;
    const data = raw as { width?: unknown; height?: unknown } | null;
    const w = Math.max(320, Math.round(Number(data?.width) || 1180));
    const h = Math.max(60, Math.round(Number(data?.height) || 160));
    const b = liveWindow.getBounds();
    const display = screen.getDisplayNearestPoint({ x: Math.round(b.x + b.width / 2), y: Math.round(b.y + b.height - 20) });
    const wa = display.workArea;
    const nw = Math.min(w, wa.width);
    const nh = Math.min(h, Math.min(520, wa.height));
    let nx = Math.round(b.x + (b.width - nw) / 2);
    let ny = Math.round(b.y + b.height - nh);
    nx = Math.max(wa.x, Math.min(wa.x + wa.width - nw, nx));
    ny = Math.max(wa.y, Math.min(wa.y + wa.height - nh, ny));
    liveWindow.setBounds({ x: nx, y: ny, width: nw, height: nh });
    return true;
  });
  ipcMain.handle('translate:live-close', () => {
    liveLines = [];
    liveLineCounter = 0;
    if (liveWindow && !liveWindow.isDestroyed()) {
      try {
        liveWindow.webContents.send(LIVE_EVENT, { type: 'clear' });
      } catch {
        /* ignore */
      }
      liveWindow.close();
    }
    try {
      liveOwner?.()?.webContents.send(LIVE_CLOSED_EVENT);
    } catch {
      /* ignore */
    }
    liveOwner = null;
    return true;
  });
  ipcMain.handle('translate:live-audio', (_event, raw: unknown) => {
    const data = raw as { audioBase64?: unknown; lang?: unknown } | null;
    return liveTranscribe(String(data?.audioBase64 ?? ''), String(data?.lang ?? 'auto'));
  });
  ipcMain.handle('translate:live-show', (_event, raw: unknown) => {
    const data = raw as { id?: unknown; original?: unknown; translated?: unknown } | null;
    const original = String(data?.original ?? '').trim();
    if (!original) return false;
    const id = typeof data?.id === 'number' ? data.id : ++liveLineCounter;
    const existing = liveLines.find((line) => line.id === id);
    const translated = String(data?.translated ?? '').trim();
    if (existing) {
      existing.original = original;
      if (translated) existing.translated = translated;
    } else {
      liveLines.push({ id, original, translated });
      if (liveLines.length > 14) liveLines = liveLines.slice(-14);
    }
    const line = liveLines.find((item) => item.id === id)!;
    try {
      liveWindow?.webContents.send(LIVE_EVENT, { type: 'line', line });
    } catch {
      /* ignore */
    }
    return true;
  });
  ipcMain.handle('translate:live-stop', () => {
    liveLines = [];
    liveLineCounter = 0;
    if (liveWindow && !liveWindow.isDestroyed()) {
      try {
        liveWindow.webContents.send(LIVE_EVENT, { type: 'clear' });
      } catch {
        /* ignore */
      }
      liveWindow.close();
    }
    liveOwner = null;
    return true;
  });
  ipcMain.handle('translate:live-state', () => liveLines);
  app.on('before-quit', () => {
    try {
      liveWorker?.kill();
    } catch {
      /* ignore */
    }
  });
  ipcMain.handle('shot:state', () => shotState);
  ipcMain.handle('shot:capture', (_event, raw: unknown) => captureShotRegion(raw));
  ipcMain.handle('shot:close', () => {
    if (shotWindow && !shotWindow.isDestroyed()) {
      shotWindow.close();
      return true;
    }
    return false;
  });
  ipcMain.handle('capture:long', (_event, raw: unknown) => captureLong(getWindow, raw as LongShotRequest));
  ipcMain.handle('capture:pin', (_event, raw: unknown) => {
    const data = raw as { dataUrl?: unknown; width?: unknown; height?: unknown };
    if (!data || typeof data.dataUrl !== 'string') return false;
    return openPin(data.dataUrl, Number(data.width) || 0, Number(data.height) || 0);
  });
  ipcMain.handle('ocr:recognize', async (_event, raw: unknown) => {
    const dataUrl = (raw as { dataUrl?: unknown })?.dataUrl;
    if (typeof dataUrl !== 'string') return { ok: false, text: '', error: '图片数据无效' };
    const decoded = decodeDataUrl(dataUrl);
    if (decoded) {
      const rapid = await recognizeRapidOcr(nativeImage.createFromBuffer(decoded.buffer));
      if (rapid.ok && (rapid.lines?.length ?? 0) > 0) return rapid;
    }
    return recognizeText(dataUrl);
  });
  ipcMain.handle('translate:text', async (_event, raw: unknown) => {
    const data = raw as { text?: unknown; from?: unknown; to?: unknown };
    return translateText(String(data?.text ?? ''), String(data?.from ?? 'auto'), String(data?.to ?? 'zh-CN'));
  });
  ipcMain.handle('pdf:to-word', async (_event, raw: unknown) => {
    const data = raw as { pdfBase64?: unknown; name?: unknown; ocr?: unknown } | null;
    const base64 = typeof data?.pdfBase64 === 'string' ? data.pdfBase64 : '';
    if (!base64) return { ok: false, error: '没有收到 PDF 文件' };
    const py = process.env.FUDAO_OFFICE_PYTHON || resolvePythonPath();
    const script = ensureScriptFile(data?.ocr ? 'pdf_ocr_to_docx.py' : 'pdf_to_docx.py');
    if (!fs.existsSync(py) || !fs.existsSync(script)) return { ok: false, error: '本地 PDF 转 Word 环境不存在（需要 pdf2docx）' };
    const dir = path.join(app.getPath('userData'), 'pdf-word-temp');
    fs.mkdirSync(dir, { recursive: true });
    const stamp = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const input = path.join(dir, `${stamp}.pdf`);
    const output = path.join(dir, `${stamp}.docx`);
    try {
      fs.writeFileSync(input, Buffer.from(base64, 'base64'));
      const result = await new Promise<{ ok: boolean; error?: string }>((resolve) => {
        execFile(
          py,
          [script, input, output],
          { timeout: 240000, maxBuffer: 4 * 1024 * 1024, windowsHide: true, env: { ...process.env, PYTHONIOENCODING: 'utf-8', PYTHONUTF8: '1' } },
          (error, stdout, stderr) => {
            const lines = String(stdout || '').trim().split(/\r?\n/).filter(Boolean);
            for (let i = lines.length - 1; i >= 0; i -= 1) {
              try {
                const parsed = JSON.parse(lines[i]) as { ok?: boolean; error?: string };
                resolve({ ok: !!parsed.ok, error: parsed.error });
                return;
              } catch {
                /* keep */
              }
            }
            if (error) resolve({ ok: false, error: String(stderr || error.message).trim().slice(0, 300) });
            else resolve({ ok: fs.existsSync(output), error: fs.existsSync(output) ? undefined : '转换结束但没有生成文件' });
          },
        );
      });
      if (!result.ok || !fs.existsSync(output)) return { ok: false, error: result.error || 'PDF 转 Word 失败' };
      return { ok: true, docxBase64: fs.readFileSync(output).toString('base64') };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'PDF 转 Word 失败' };
    } finally {
      try {
        fs.unlinkSync(input);
      } catch {
        /* ignore */
      }
      try {
        fs.unlinkSync(output);
      } catch {
        /* ignore */
      }
    }
  });
  ipcMain.handle('files:save', async (_event, raw: unknown) => {
    const data = raw as Partial<SaveDataRequest>;
    if (!data || typeof data.dataBase64 !== 'string') return null;
    let buffer: Buffer;
    try {
      buffer = Buffer.from(data.dataBase64, 'base64');
    } catch {
      return null;
    }
    return saveBuffer(String(data.name || 'fudao-output'), buffer, data.filters);
  });
  ipcMain.handle('dir:pick', (_event, raw: unknown) => pickDirectory(String((raw as { title?: unknown })?.title ?? '选择文件夹')));
  ipcMain.handle('dir:open', async (_event, raw: unknown) => {
    if (typeof raw !== 'string' || !fs.existsSync(raw)) return false;
    try {
      const error = await shell.openPath(raw);
      return !error;
    } catch {
      return false;
    }
  });
  ipcMain.handle('dir:list', (_event, raw: unknown) => (typeof raw === 'string' && fs.existsSync(raw) ? listDirectory(raw) : []));
  ipcMain.handle('dir:scan', (_event, raw: unknown) => (typeof raw === 'string' && fs.existsSync(raw) ? scanDirectory(raw) : { root: '', large: [], duplicates: [] }));
  ipcMain.handle('files:hash', (_event, raw: unknown) => {
    const paths = Array.isArray(raw) ? raw.filter((item): item is string => typeof item === 'string').slice(0, 100) : [];
    return paths.map((file) => {
      try {
        const stat = fs.statSync(file);
        return { path: file, name: path.basename(file), size: stat.size, hash: fs.readFileSync(file) && crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex') };
      } catch {
        return { path: file, name: path.basename(file), size: 0, hash: null };
      }
    });
  });
  ipcMain.handle('files:batch-rename', (_event, raw: unknown) => batchRename(Array.isArray(raw) ? (raw as BatchRenamePair[]) : []));
  ipcMain.handle('archive:zip', (_event, raw: unknown) => archiveZip((raw as { op?: string })?.op === 'extract' ? 'extract' : 'compress'));
  ipcMain.handle('pdf:merge', (_event, raw: unknown) => pdfMerge(raw as PdfMergeRequest));
  ipcMain.handle('pdf:split', (_event, raw: unknown) => pdfSplit(raw as PdfSplitRequest));
  ipcMain.handle('net:probe', (_event, raw: unknown) => probeNetwork(raw as NetProbeRequest));
  ipcMain.handle('lan:start', () => startLan());
  ipcMain.handle('lan:stop', () => stopLan());
  ipcMain.handle('lan:status', () => (lanServer && lanInfo.ok ? lanInfo : { ok: false }));
  registerExtraPluginIpc();
  registerRecordingIpc();
  registerRecordingProtocol();
  registerVaultIpc();
  registerFxIpc();
  registerPythonEnvIpc();
}
