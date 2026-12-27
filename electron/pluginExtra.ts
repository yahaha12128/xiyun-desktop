import { app, dialog, ipcMain, safeStorage, type WebContents } from 'electron';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { runPowerShellScript } from './powerShell';
import { AI_STREAM_EVENT } from '../src/shared/ipc';
import type {
  AiCompleteRequest,
  AiStreamRequest,
  ArchiveResult,
  FileLockResult,
  FileReadResult,
  FileScanItem,
  TranscodeRequest,
} from '../src/shared/ipc';

function psQuote(value: string): string {
  return `'${value.replace(/'/g, "''")}'`;
}

export async function readFileBase64(file: string): Promise<FileReadResult | null> {
  try {
    const stat = fs.statSync(file);
    if (!stat.isFile() || stat.size > 60 * 1024 * 1024) return null;
    return { base64: fs.readFileSync(file).toString('base64'), name: path.basename(file) };
  } catch {
    return null;
  }
}

function ffmpegBinary(): string | null {
  const candidates: string[] = [];
  if (process.env.FFMPEG_PATH) candidates.push(process.env.FFMPEG_PATH);
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const packaged = require('ffmpeg-static') as string | null;
    if (packaged) {
      candidates.push(packaged);
      if (packaged.includes('app.asar')) candidates.push(packaged.replace('app.asar', 'app.asar.unpacked'));
    }
  } catch {
    /* ignore */
  }
  for (const candidate of candidates) {
    if ((candidate.includes('\\') || candidate.includes('/') ? fs.existsSync(candidate) : true)) {
      try {
        fs.accessSync(candidate);
      } catch {
        continue;
      }
      return candidate;
    }
  }
  return null;
}

export function transcode(raw: TranscodeRequest): Promise<ArchiveResult> {
  return new Promise((resolve) => {
    const input = String(raw?.path ?? '');
    const op = String(raw?.op ?? '');
    if (!fs.existsSync(input)) {
      resolve({ ok: false, message: '找不到输入文件' });
      return;
    }
    const binary = ffmpegBinary();
    if (!binary && process.env.FFMPEG_PATH) {
      resolve({ ok: false, message: `FFMPEG_PATH 指向的文件不存在：${process.env.FFMPEG_PATH}` });
      return;
    }
    if (!binary) {
      let checked = false;
      try {
        // eslint-disable-next-line @typescript-eslint/no-var-requires
        const packaged = require('ffmpeg-static') as string | null;
        checked = !!packaged && (fs.existsSync(packaged) || fs.existsSync(packaged.replace('app.asar', 'app.asar.unpacked')));
      } catch {
        checked = false;
      }
      if (!checked) {
        resolve({ ok: false, message: '未找到 ffmpeg：请先运行 npm install（国内镜像见 README）或设置环境变量 FFMPEG_PATH' });
        return;
      }
    }
    const map: Record<string, { ext: string; args: string[] }> = {
      compress: { ext: 'mp4', args: ['-c:v', 'libx264', '-preset', 'veryfast', '-crf', '28', '-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart'] },
      gif: { ext: 'gif', args: ['-vf', 'fps=12,scale=480:-1:flags=lanczos', '-loop', '0'] },
      audio: { ext: 'm4a', args: ['-vn', '-c:a', 'aac', '-b:a', '160k'] },
      gifcompress: { ext: 'gif', args: ['-vf', 'fps=10,scale=360:-1:flags=lanczos'] },
    };
    const config = map[op];
    if (!config) {
      resolve({ ok: false, message: '不支持的转码方式' });
      return;
    }
    const base = path.basename(input, path.extname(input));
    const options = {
      title: '保存转码结果',
      defaultPath: path.join(app.getPath('downloads'), `${base}-fudao.${config.ext}`),
      filters: [{ name: config.ext.toUpperCase(), extensions: [config.ext] }],
    };
    void dialog.showSaveDialog(options).then((picked) => {
      if (picked.canceled || !picked.filePath) {
        resolve({ ok: false, message: '已取消' });
        return;
      }
      const output = picked.filePath;
      const child = spawn(binary ?? 'ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error', '-i', input, ...config.args, output], { windowsHide: true });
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
        resolve({ ok: false, message: 'ffmpeg 启动失败' });
      });
      child.on('exit', (code) => {
        clearTimeout(timer);
        if (code === 0 && fs.existsSync(output)) resolve({ ok: true, message: `已输出到 ${output}`, path: output });
        else resolve({ ok: false, message: `转码失败${stderr ? '：' + stderr.slice(0, 220) : ''}` });
      });
    });
  });
}

function lockScript(file: string): string {
  const csharp = [
    'using System;',
    'using System.Runtime.InteropServices;',
    'using System.Text;',
    'public static class FudaoLock {',
    '  [StructLayout(LayoutKind.Sequential)] struct FILETIME { public uint lo; public uint hi; }',
    '  [StructLayout(LayoutKind.Sequential)] struct RM_UNIQUE_PROCESS { public int dwProcessId; public FILETIME ProcessStartTime; }',
    '  [StructLayout(LayoutKind.Sequential, CharSet=CharSet.Unicode)] struct RM_PROCESS_INFO {',
    '    public RM_UNIQUE_PROCESS Process;',
    '    [MarshalAs(UnmanagedType.ByValTStr, SizeConst=256)] public string strAppName;',
    '    [MarshalAs(UnmanagedType.ByValTStr, SizeConst=64)] public string strServiceShortName;',
    '    public int ApplicationType; public uint AppStatus; public uint TSSessionId; [MarshalAs(UnmanagedType.Bool)] public bool bRestartable;',
    '  }',
    '  [DllImport("rstrtmgr.dll", CharSet=CharSet.Unicode)] static extern int RmStartSession(out uint h, int flags, StringBuilder key);',
    '  [DllImport("rstrtmgr.dll")] static extern int RmEndSession(uint h);',
    '  [DllImport("rstrtmgr.dll", CharSet=CharSet.Unicode)] static extern int RmRegisterResources(uint h, uint nFiles, string[] files, uint nApps, RM_UNIQUE_PROCESS[] apps, uint nServices, string[] services);',
    '  [DllImport("rstrtmgr.dll", CharSet=CharSet.Unicode)] static extern int RmGetList(uint h, out uint needed, ref uint count, [In,Out] RM_PROCESS_INFO[] infos, ref uint reasons);',
    '  public static string Who(string path) {',
    '    uint h; var key = new StringBuilder(64);',
    '    if (RmStartSession(out h, 0, key) != 0) return "[]";',
    '    try {',
    '      if (RmRegisterResources(h, 1, new string[] { path }, 0, null, 0, null) != 0) return "[]";',
    '      uint needed = 0, count = 0, reasons = 0;',
    '      int r = RmGetList(h, out needed, ref count, null, ref reasons);',
    '      if (r == 234 && needed > 0) {',
    '        var infos = new RM_PROCESS_INFO[needed]; count = needed;',
    '        r = RmGetList(h, out needed, ref count, infos, ref reasons);',
    '        if (r == 0) {',
    '          var sb = new StringBuilder(); sb.Append("[");',
    '          for (int i = 0; i < count; i++) {',
    '            if (i > 0) sb.Append(",");',
    '            string name = (infos[i].strAppName ?? "").Replace("\\"", "");',
    '            sb.Append("{\\"pid\\":" + infos[i].Process.dwProcessId + ",\\"name\\":\\"" + name + "\\"}");',
    '          }',
    '          sb.Append("]"); return sb.ToString();',
    '        }',
    '      }',
    '      return "[]";',
    '    } finally { RmEndSession(h); }',
    '  }',
    '}',
  ].join('\n');
  return [
    "$ErrorActionPreference = 'Stop'",
    '[Console]::OutputEncoding = [System.Text.Encoding]::UTF8',
    'try {',
    "  $code = @'",
    csharp,
    "'@",
    '  Add-Type -TypeDefinition $code',
    `  Write-Output ([FudaoLock]::Who(${psQuote(file)}))`,
    '} catch { Write-Output "[]" }',
  ].join('\n');
}

export async function fileLockInfo(file: string): Promise<FileLockResult> {
  if (typeof file !== 'string' || !file || !fs.existsSync(file)) return { ok: false, processes: [], message: '找不到文件' };
  const stdout = await runPowerShellScript(lockScript(path.resolve(file)), 15000);
  if (!stdout) return { ok: false, processes: [], message: '文件占用查询失败（Restart Manager 不可用）' };
  const line = stdout.split(/\r?\n/).map((s) => s.trim()).filter(Boolean).pop() ?? '[]';
  try {
    const list = JSON.parse(line) as Array<{ pid?: unknown; name?: unknown }>;
    const processes = Array.isArray(list)
      ? list.map((item) => ({ pid: Number(item.pid) || 0, name: String(item.name ?? '') })).filter((item) => item.pid > 0)
      : [];
    return { ok: true, processes };
  } catch {
    return { ok: false, processes: [], message: '文件占用查询失败' };
  }
}

export function searchFiles(query: string): FileScanItem[] {
  const q = String(query ?? '').trim().toLowerCase();
  if (q.length < 2) return [];
  const roots = [app.getPath('desktop'), app.getPath('documents'), app.getPath('downloads')];
  const out: FileScanItem[] = [];
  const walk = (dir: string, depth: number) => {
    if (depth > 4 || out.length >= 30) return;
    let entries: fs.Dirent[] = [];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (out.length >= 30) break;
      if (entry.name.startsWith('.') || entry.name === 'node_modules') continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full, depth + 1);
        continue;
      }
      if (!entry.name.toLowerCase().includes(q)) continue;
      try {
        out.push({ path: full, name: entry.name, size: fs.statSync(full).size });
      } catch {
        /* ignore */
      }
    }
  };
  for (const root of roots) walk(root, 0);
  return out;
}

export async function aiComplete(raw: AiCompleteRequest): Promise<{ ok: boolean; text: string; error?: string }> {
  const baseUrl = String(raw?.baseUrl ?? '').trim().replace(/\/+$/, '');
  const model = String(raw?.model ?? '').trim();
  const apiKey = String(raw?.apiKey ?? '').trim();
  const messages = Array.isArray(raw?.messages) ? raw.messages.slice(-20) : [];
  if (!apiKey) return { ok: false, text: '', error: '还没有配置 AI API Key，请先到设置里填写' };
  if (!model) return { ok: false, text: '', error: '还没有填写 AI 模型名' };
  if (!/^https?:\/\//i.test(baseUrl)) return { ok: false, text: '', error: 'AI Base URL 应该是 http(s):// 开头的地址' };
  if (!messages.length) return { ok: false, text: '', error: '没有要发送的内容' };
  // 视觉输入：把最后一条用户文字改成多模态 content（仅接受 data:image 截图）
  const imageDataUrl = typeof raw?.imageDataUrl === 'string' && /^data:image\/(png|jpe?g|webp);base64,/i.test(raw.imageDataUrl) ? raw.imageDataUrl : '';
  const outgoing = imageDataUrl
    ? messages.map((m, i) =>
        i === messages.length - 1 && m.role === 'user'
          ? { role: m.role, content: [{ type: 'text', text: m.content }, { type: 'image_url', image_url: { url: imageDataUrl } }] }
          : m,
      )
    : messages;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 60000);
    const res = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({ model, messages: outgoing, temperature: 0.6 }),
      signal: controller.signal,
    });
    clearTimeout(timer);
    const text = await res.text();
    if (!res.ok) {
      let detail = '';
      try {
        const json = JSON.parse(text) as { error?: { message?: string } };
        detail = json.error?.message ?? '';
      } catch {
        detail = text.slice(0, 180);
      }
      if (res.status === 401) return { ok: false, text: '', error: 'API Key 无效或已过期（401）' };
      if (res.status === 429) return { ok: false, text: '', error: '请求太频繁或额度用完了（429）' };
      return { ok: false, text: '', error: `AI 接口返回 ${res.status}${detail ? '：' + detail : ''}` };
    }
    const json = JSON.parse(text) as { choices?: Array<{ message?: { content?: unknown } }> };
    const out = json.choices?.[0]?.message?.content;
    const content = typeof out === 'string' ? out : Array.isArray(out) ? out.map((part) => (part as { text?: string })?.text ?? '').join('') : '';
    if (!content.trim()) return { ok: false, text: '', error: '接口返回了空内容' };
    return { ok: true, text: content.trim() };
  } catch (error) {
    const message = error instanceof Error && /abort/i.test(error.name) ? '请求超时（60 秒）' : '网络连接失败或接口不可用';
    return { ok: false, text: '', error: message };
  }
}

/** 流式 AI 对话：OpenAI 兼容 SSE，边收边通过 AI_STREAM_EVENT 发给发起窗口 */
async function streamAi(sender: WebContents, raw: AiStreamRequest): Promise<{ ok: boolean; text: string; error?: string }> {
  const requestId = String(raw?.requestId ?? '');
  const baseUrl = String(raw?.baseUrl ?? '').trim().replace(/\/+$/, '');
  const model = String(raw?.model ?? '').trim();
  const apiKey = String(raw?.apiKey ?? '').trim();
  const messages = Array.isArray(raw?.messages) ? raw.messages.slice(-24) : [];
  const finish = (result: { ok: boolean; text: string; error?: string }) => {
    try {
      sender.send(AI_STREAM_EVENT, { requestId, done: true, ...(result.error ? { error: result.error } : {}) });
    } catch {
      /* window closed */
    }
    return result;
  };
  if (!apiKey) return finish({ ok: false, text: '', error: '还没有配置 API Key，请到 设置 → 翻译接口 填写' });
  if (!model) return finish({ ok: false, text: '', error: '还没有填写 AI 模型名' });
  if (!/^https?:\/\//i.test(baseUrl)) return finish({ ok: false, text: '', error: 'AI Base URL 应该是 http(s):// 开头的地址' });
  if (!messages.length) return finish({ ok: false, text: '', error: '没有要发送的内容' });
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 120000);
    const res = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({ model, messages, temperature: 0.6, stream: true }),
      signal: controller.signal,
    });
    if (!res.ok) {
      clearTimeout(timer);
      const text = await res.text();
      let detail = '';
      try {
        detail = (JSON.parse(text) as { error?: { message?: string } }).error?.message ?? '';
      } catch {
        detail = text.slice(0, 180);
      }
      if (res.status === 401) return finish({ ok: false, text: '', error: 'API Key 无效或已过期（401）' });
      if (res.status === 429) return finish({ ok: false, text: '', error: '请求太频繁或额度用完了（429）' });
      return finish({ ok: false, text: '', error: `AI 接口返回 ${res.status}${detail ? '：' + detail : ''}` });
    }
    const contentType = res.headers.get('content-type') ?? '';
    let full = '';
    if (!contentType.includes('text/event-stream') || !res.body) {
      const text = await res.text();
      let content = '';
      try {
        const json = JSON.parse(text) as { choices?: Array<{ message?: { content?: unknown } }> };
        const out = json.choices?.[0]?.message?.content;
        content = typeof out === 'string' ? out : '';
      } catch {
        content = '';
      }
      clearTimeout(timer);
      if (!content.trim()) return finish({ ok: false, text: '', error: '接口返回了空内容' });
      sender.send(AI_STREAM_EVENT, { requestId, delta: content });
      return finish({ ok: true, text: content.trim() });
    }
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let finished = false;
    while (!finished) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true }).replace(/\r/g, '');
      let newline = buffer.indexOf('\n');
      while (newline >= 0) {
        const line = buffer.slice(0, newline).trim();
        buffer = buffer.slice(newline + 1);
        newline = buffer.indexOf('\n');
        if (!line.startsWith('data:')) continue;
        const payload = line.slice(5).trim();
        if (payload === '[DONE]') {
          finished = true;
          break;
        }
        try {
          const json = JSON.parse(payload) as {
            choices?: Array<{ delta?: { content?: unknown }; message?: { content?: unknown } }>;
          };
          const out = json.choices?.[0]?.delta?.content ?? json.choices?.[0]?.message?.content;
          if (typeof out === 'string' && out) {
            full += out;
            sender.send(AI_STREAM_EVENT, { requestId, delta: out });
          }
        } catch {
          /* 忽略无法解析的心跳片段 */
        }
      }
    }
    clearTimeout(timer);
    if (!full.trim()) return finish({ ok: false, text: '', error: '接口返回了空内容' });
    return finish({ ok: true, text: full.trim() });
  } catch (error) {
    const message = error instanceof Error && /abort/i.test(error.name) ? '请求超时（120 秒）' : '网络连接失败或接口不可用';
    return finish({ ok: false, text: '', error: message });
  }
}

function secretFile(): string {
  return path.join(app.getPath('userData'), 'ai-key.bin');
}

/** 用系统 safeStorage 加密 API Key 后落盘；系统不支持时退回仅 base64 混淆并明确标记 */
function setApiKey(raw: unknown): boolean {
  if (typeof raw !== 'string') return false;
  try {
    if (!raw) {
      if (fs.existsSync(secretFile())) fs.unlinkSync(secretFile());
      return true;
    }
    const encrypted = safeStorage.isEncryptionAvailable();
    const payload = encrypted ? `enc:${safeStorage.encryptString(raw).toString('base64')}` : `plain:${Buffer.from(raw, 'utf8').toString('base64')}`;
    fs.writeFileSync(secretFile(), payload, 'utf8');
    return encrypted;
  } catch {
    return false;
  }
}

function getApiKey(): string {
  try {
    if (!fs.existsSync(secretFile())) return '';
    const raw = fs.readFileSync(secretFile(), 'utf8');
    if (raw.startsWith('enc:')) return safeStorage.decryptString(Buffer.from(raw.slice(4), 'base64'));
    if (raw.startsWith('plain:')) return Buffer.from(raw.slice(6), 'base64').toString('utf8');
    return '';
  } catch {
    return '';
  }
}

/** 通用加密/解密：给多套 API 配置的 Key 生成可安全落盘的 token */
function encryptText(raw: unknown): string {
  if (typeof raw !== 'string' || !raw) return '';
  try {
    if (safeStorage.isEncryptionAvailable()) return `enc:${safeStorage.encryptString(raw).toString('base64')}`;
    return `plain:${Buffer.from(raw, 'utf8').toString('base64')}`;
  } catch {
    return '';
  }
}

function decryptText(raw: unknown): string {
  if (typeof raw !== 'string' || !raw) return '';
  try {
    if (raw.startsWith('enc:')) return safeStorage.decryptString(Buffer.from(raw.slice(4), 'base64'));
    if (raw.startsWith('plain:')) return Buffer.from(raw.slice(6), 'base64').toString('utf8');
    return '';
  } catch {
    return '';
  }
}

export function registerExtraPluginIpc(): void {
  ipcMain.handle('secret:encrypt', (_event, raw: unknown) => encryptText(raw));
  ipcMain.handle('secret:decrypt', (_event, raw: unknown) => decryptText(raw));
  ipcMain.handle('files:read', (_event, raw: unknown) => (typeof raw === 'string' ? readFileBase64(raw) : null));
  ipcMain.handle('files:lock-info', (_event, raw: unknown) => fileLockInfo(typeof raw === 'string' ? raw : ''));
  ipcMain.handle('media:transcode', (_event, raw: unknown) => transcode(raw as TranscodeRequest));
  ipcMain.handle('files:search', (_event, raw: unknown) => searchFiles(typeof raw === 'string' ? raw : ''));
  ipcMain.handle('ai:complete', (_event, raw: unknown) => aiComplete(raw as AiCompleteRequest));
  ipcMain.handle('ai:stream', (event, raw: unknown) => streamAi(event.sender, raw as AiStreamRequest));
  ipcMain.handle('secret:set', (_event, raw: unknown) => setApiKey(raw));
  ipcMain.handle('secret:get', () => getApiKey());
}
