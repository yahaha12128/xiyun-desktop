import { app, ipcMain } from 'electron';
import fs from 'node:fs';
import path from 'node:path';

const DEFAULT_PYTHON = 'D:/Comfy-Desktop/ComfyUI-Installs/ComfyUI (1)/ComfyUI/.venv/Scripts/python.exe';

interface PythonEnvInfo {
  path: string;
  exists: boolean;
  defaultPath: string;
  error?: string;
}

function configFile(): string {
  return path.join(app.getPath('userData'), 'python-config.json');
}

export function resolvePythonPath(): string {
  try {
    const raw = JSON.parse(fs.readFileSync(configFile(), 'utf8')) as { path?: string };
    if (typeof raw.path === 'string' && raw.path.trim() && fs.existsSync(raw.path.trim())) return raw.path.trim();
  } catch {
    /* fall through */
  }
  return DEFAULT_PYTHON;
}

function info(): PythonEnvInfo {
  const p = resolvePythonPath();
  return { path: p, exists: fs.existsSync(p), defaultPath: DEFAULT_PYTHON };
}

function setPath(input: string): PythonEnvInfo {
  const value = String(input || '').trim().replace(/^"|"$/g, '');
  if (!value) return { ...info(), error: '路径不能为空' };
  if (!fs.existsSync(value)) return { ...info(), error: `文件不存在：${value}` };
  try {
    fs.mkdirSync(path.dirname(configFile()), { recursive: true });
    fs.writeFileSync(configFile(), JSON.stringify({ path: value }, null, 2), 'utf8');
    return { path: value, exists: true, defaultPath: DEFAULT_PYTHON };
  } catch (err) {
    return { ...info(), error: err instanceof Error ? err.message : '保存失败' };
  }
}

export function registerPythonEnvIpc(): void {
  ipcMain.handle('python:get', () => info());
  ipcMain.handle('python:set', (_event, raw: unknown) => {
    const data = (raw && typeof raw === 'object' ? raw : {}) as { path?: unknown };
    return setPath(typeof data.path === 'string' ? data.path : '');
  });
}
