import { app } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import { parseLayout } from '../../src/shared/schema';

function layoutFile(): string {
  return path.join(app.getPath('userData'), 'layout.json');
}

export function loadLayout(): unknown {
  try {
    return JSON.parse(fs.readFileSync(layoutFile(), 'utf8'));
  } catch {
    return null;
  }
}

/** 把当前 layout.json 另存为 layout.corrupt-<时间>.json，返回备份路径；文件不存在或失败返回 null */
export function backupCorruptLayout(): string | null {
  try {
    const src = layoutFile();
    if (!fs.existsSync(src)) return null;
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const dest = path.join(app.getPath('userData'), `layout.corrupt-${stamp}.json`);
    fs.copyFileSync(src, dest);
    return dest;
  } catch {
    return null;
  }
}

export function saveLayout(raw: unknown): boolean {
  const parsed = parseLayout(raw);
  if (!parsed) return false;
  try {
    const file = layoutFile();
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify(parsed, null, 2), 'utf8');
    return true;
  } catch {
    return false;
  }
}
