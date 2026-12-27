import { app, dialog, ipcMain, protocol } from 'electron';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import type { RecordItem, RecordSaveRequest, RecordSaveResult, RecordState } from '../src/shared/ipc';

export const RECORD_SCHEME = 'fudao-rec';
const EXTS = new Set(['.webm', '.mp4', '.gif']);
let protocolRegistered = false;

function appRootDir(): string {
  // 项目/数据都在 D 盘；默认落在这里，用户可在录屏页自行更改
  return path.join(app.getAppPath(), 'recordings');
}

export function defaultRecordDir(): string {
  if (process.env.FUDAO_RECORDINGS_DIR) return process.env.FUDAO_RECORDINGS_DIR;
  const preferred = 'D:\\AI\\zhuomian\\recordings';
  try {
    if (fs.existsSync('D:\\AI\\zhuomian')) return preferred;
  } catch {
    /* ignore */
  }
  return appRootDir();
}

function configFile(): string {
  return path.join(app.getPath('userData'), 'recordings.json');
}

function ensureDir(dir: string): string {
  try {
    fs.mkdirSync(dir, { recursive: true });
  } catch {
    /* ignore */
  }
  return dir;
}

function recordDir(): string {
  try {
    const raw = JSON.parse(fs.readFileSync(configFile(), 'utf8')) as { dir?: unknown };
    if (typeof raw.dir === 'string' && raw.dir.trim()) return ensureDir(raw.dir.trim());
  } catch {
    /* ignore */
  }
  return ensureDir(defaultRecordDir());
}

function saveDir(dir: string): void {
  try {
    fs.mkdirSync(path.dirname(configFile()), { recursive: true });
    fs.writeFileSync(configFile(), JSON.stringify({ dir }, null, 2), 'utf8');
  } catch {
    /* ignore */
  }
}

function encodeName(name: string): string {
  return name.split('/').map(encodeURIComponent).join('/');
}

function itemFromName(name: string, dir = recordDir()): RecordItem | null {
  const full = path.join(dir, name);
  try {
    const stat = fs.statSync(full);
    if (!stat.isFile()) return null;
    return {
      name,
      path: full,
      url: `${RECORD_SCHEME}://file/${encodeName(name)}`,
      size: stat.size,
      createdAt: stat.mtimeMs,
      kind: path.extname(name).toLowerCase() === '.gif' ? 'gif' : 'video',
    };
  } catch {
    return null;
  }
}

function listItems(): RecordItem[] {
  const dir = recordDir();
  try {
    return fs
      .readdirSync(dir)
      .filter((name) => !name.startsWith('.') && EXTS.has(path.extname(name).toLowerCase()))
      .map((name) => itemFromName(name, dir))
      .filter((item): item is RecordItem => !!item)
      .sort((a, b) => b.createdAt - a.createdAt);
  } catch {
    return [];
  }
}

export function recordState(): RecordState {
  return { dir: recordDir(), defaultDir: defaultRecordDir(), items: listItems() };
}

function sanitizeName(raw: string, kind: 'video' | 'gif'): string {
  const base = path.basename(raw || '').replace(/[\\/:*?"<>|]/g, '-').trim() || `fudao-rec-${Date.now()}`;
  const ext = kind === 'gif' ? '.gif' : path.extname(base).toLowerCase() === '.mp4' ? '.mp4' : '.webm';
  return (path.extname(base) ? base : base + ext).slice(0, 120);
}

function uniquePath(dir: string, name: string): string {
  const ext = path.extname(name);
  const stem = name.slice(0, name.length - ext.length);
  let candidate = path.join(dir, name);
  let i = 1;
  while (fs.existsSync(candidate)) {
    candidate = path.join(dir, `${stem}-${i}${ext}`);
    i += 1;
  }
  return candidate;
}

function ffmpegBinary(): string | null {
  const candidates: string[] = [];
  if (process.env.FFMPEG_PATH) candidates.push(process.env.FFMPEG_PATH);
  try {
    // sparkd: in installed app require('ffmpeg-static') points into app.asar (not executable by spawn). Prefer unpacked copy.
    const resUnpacked = path.join(process.resourcesPath || '', 'app.asar.unpacked', 'node_modules', 'ffmpeg-static', 'ffmpeg.exe');
    if (fs.existsSync(resUnpacked)) candidates.push(resUnpacked);
  } catch {
    /* ignore */
  }
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const packaged = require('ffmpeg-static') as string | null;
    if (packaged) {
      if (packaged.includes('app.asar')) {
        const unpacked = packaged.replace('app.asar', 'app.asar.unpacked');
        if (fs.existsSync(unpacked)) candidates.push(unpacked);
      } else {
        candidates.push(packaged);
      }
    }
  } catch {
    /* ignore */
  }
  for (const candidate of candidates) {
    try {
      fs.accessSync(candidate);
      return candidate;
    } catch {
      /* ignore */
    }
  }
  return null;
}

function convertToGif(buffer: Buffer, name: string): Promise<RecordSaveResult> {
  return new Promise((resolve) => {
    const binary = ffmpegBinary();
    if (!binary) {
      resolve({ ok: false, error: '未找到 ffmpeg，无法生成 GIF（请检查 ffmpeg-static 或 FFMPEG_PATH）' });
      return;
    }
    const dir = recordDir();
    const tmpDir = ensureDir(path.join(app.getPath('userData'), 'record-temp'));
    const tmp = path.join(tmpDir, `rec-${Date.now()}-${Math.random().toString(36).slice(2, 7)}.webm`);
    const clean = name.replace(/\.(webm|mp4|gif)$/i, '');
    const out = uniquePath(dir, sanitizeName(clean + '.gif', 'gif'));
    try {
      fs.writeFileSync(tmp, buffer);
    } catch {
      resolve({ ok: false, error: '临时文件写入失败' });
      return;
    }
    const child = spawn(
      binary,
      ['-y', '-hide_banner', '-loglevel', 'error', '-i', tmp, '-vf', 'fps=12,scale=480:-1:flags=lanczos', '-loop', '0', out],
      { windowsHide: true },
    );
    let stderr = '';
    child.stderr?.on('data', (chunk: Buffer) => {
      stderr += chunk.toString();
    });
    const timer = setTimeout(() => {
      try {
        child.kill();
      } catch {
        /* ignore */
      }
    }, 180000);
    child.on('error', () => {
      clearTimeout(timer);
      try {
        fs.unlinkSync(tmp);
      } catch {
        /* ignore */
      }
      resolve({ ok: false, error: 'ffmpeg 启动失败' });
    });
    child.on('exit', (code) => {
      clearTimeout(timer);
      try {
        fs.unlinkSync(tmp);
      } catch {
        /* ignore */
      }
      if (code === 0) {
        const item = itemFromName(path.basename(out), dir);
        if (item) resolve({ ok: true, item, state: recordState() });
        else resolve({ ok: false, error: 'GIF 保存失败' });
      } else {
        resolve({ ok: false, error: `GIF 生成失败${stderr ? '：' + stderr.slice(0, 180) : ''}` });
      }
    });
  });
}

function saveRecording(raw: unknown): Promise<RecordSaveResult> | RecordSaveResult {
  const data = raw as Partial<RecordSaveRequest> | null;
  if (!data || typeof data.dataBase64 !== 'string') return { ok: false, error: '没有收到录制数据' };
  const kind = data.kind === 'gif' ? 'gif' : 'video';
  let buffer: Buffer;
  try {
    buffer = Buffer.from(data.dataBase64, 'base64');
  } catch {
    return { ok: false, error: '录制数据无效' };
  }
  const name = sanitizeName(String(data.name || ''), kind);
  if (kind === 'gif') return convertToGif(buffer, name);
  try {
    const dir = recordDir();
    const full = uniquePath(dir, name);
    fs.writeFileSync(full, buffer);
    const item = itemFromName(path.basename(full), dir);
    return item ? { ok: true, item, state: recordState() } : { ok: false, error: '保存失败' };
  } catch (err) {
    return { ok: false, error: `保存失败：${err instanceof Error ? err.message : '未知错误'}` };
  }
}

export function registerRecordingProtocol(): void {
  if (protocolRegistered) return;
  protocolRegistered = true;
  try {
    protocol.handle(RECORD_SCHEME, async (request) => {
      try {
        const url = new URL(request.url);
        const name = decodeURIComponent(url.pathname.replace(/^\/+/, ''));
        if (!name || path.basename(name) !== name) return new Response('Forbidden', { status: 403 });
        const full = path.join(recordDir(), name);
        const stat = fs.statSync(full);
        if (!stat.isFile()) return new Response('Not Found', { status: 404 });
        const ext = path.extname(name).toLowerCase();
        const mime = ext === '.gif' ? 'image/gif' : ext === '.mp4' ? 'video/mp4' : 'video/webm';
        const range = request.headers.get('range');
        if (range) {
          const m = /^bytes=(\d*)-(\d*)$/.exec(range);
          if (m) {
            const start = m[1] ? Number(m[1]) : 0;
            const end = m[2] ? Math.min(Number(m[2]), stat.size - 1) : stat.size - 1;
            if (start <= end && start < stat.size) {
              const stream = Readable.toWeb(fs.createReadStream(full, { start, end })) as unknown as ReadableStream;
              return new Response(stream, {
                status: 206,
                headers: {
                  'Content-Type': mime,
                  'Content-Length': String(end - start + 1),
                  'Content-Range': `bytes ${start}-${end}/${stat.size}`,
                  'Accept-Ranges': 'bytes',
                  'Cache-Control': 'no-store',
                },
              });
            }
          }
        }
        const stream = Readable.toWeb(fs.createReadStream(full)) as unknown as ReadableStream;
        return new Response(stream, {
          status: 200,
          headers: {
            'Content-Type': mime,
            'Content-Length': String(stat.size),
            'Accept-Ranges': 'bytes',
            'Cache-Control': 'no-store',
          },
        });
      } catch {
        return new Response('Not Found', { status: 404 });
      }
    });
  } catch {
    /* 测试环境可能不支持自定义协议 */
  }
}

export function registerRecordingIpc(): void {
  ipcMain.handle('record:list', () => recordState());
  ipcMain.handle('record:set-dir', async (_event, raw: unknown) => {
    const data = raw as { dir?: unknown } | null;
    let dir = typeof data?.dir === 'string' ? data.dir.trim() : '';
    if (!dir) {
      const result = await dialog.showOpenDialog({
        title: '选择录屏保存位置',
        properties: ['openDirectory', 'createDirectory'],
      });
      if (result.canceled || !result.filePaths[0]) return recordState();
      dir = result.filePaths[0];
    }
    try {
      ensureDir(dir);
      saveDir(dir);
    } catch {
      /* ignore */
    }
    return recordState();
  });
  ipcMain.handle('record:save', (_event, raw: unknown) => saveRecording(raw));
  ipcMain.handle('record:delete', (_event, raw: unknown) => {
    const name = path.basename(String((raw as { name?: unknown })?.name ?? ''));
    if (name) {
      try {
        fs.unlinkSync(path.join(recordDir(), name));
      } catch {
        /* ignore */
      }
    }
    return recordState();
  });
}
