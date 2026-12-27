import fs from 'node:fs';
import path from 'node:path';

/**
 * 解析 Windows 快捷方式（.lnk）的目标与图标位置。
 * 只读文件内的 LinkInfo 与本机路径；不依赖 COM，不启动外部进程。
 * 说明：app.getFileIcon 对 .lnk 只会返回通用的「白纸+箭头」图标，
 * 所以桌面快捷方式需要先解析出目标 exe / 图标文件，再取原应用图标。
 */
export interface LnkInfo {
  target: string | null;
  icon: string | null;
}

const HEADER_SIZE = 0x4c;
const LINK_CLSID = 0x4c;
const FLAG_ID_LIST = 0x01;
const FLAG_LINK_INFO = 0x02;
const FLAG_NAME = 0x04;
const FLAG_RELATIVE_PATH = 0x08;
const FLAG_WORKING_DIR = 0x10;
const FLAG_ARGUMENTS = 0x20;
const FLAG_ICON_LOCATION = 0x40;

function expandEnv(value: string): string {
  return value.replace(/%([^%]+)%/g, (whole, name: string) => {
    const direct = process.env[name];
    if (direct) return direct;
    const key = Object.keys(process.env).find((k) => k.toLowerCase() === name.toLowerCase());
    const hit = key ? process.env[key] : undefined;
    return hit && hit.length > 0 ? hit : whole;
  });
}

function stripIconIndex(value: string): string {
  return value.replace(/,\s*-?\d+\s*$/, '').trim();
}

export function parseLnkBuffer(buf: Buffer, baseDir?: string): LnkInfo | null {
  if (buf.length < HEADER_SIZE || buf.readUInt32LE(0) !== LINK_CLSID) return null;
  const flags = buf.readUInt32LE(0x14);
  let off = HEADER_SIZE;

  if (flags & FLAG_ID_LIST) {
    if (off + 2 > buf.length) return null;
    const size = buf.readUInt16LE(off);
    off += 2 + size;
  }

  let target: string | null = null;
  if (flags & FLAG_LINK_INFO && off + 28 <= buf.length) {
    const start = off;
    const infoSize = buf.readUInt32LE(start);
    const localBaseOff = buf.readUInt32LE(start + 16);
    const commonSuffixOff = buf.readUInt32LE(start + 24);
    const limit = Math.min(buf.length, start + Math.max(infoSize, 28));
    const readZ = (relOff: number): string => {
      if (!relOff) return '';
      const from = start + relOff;
      if (from >= limit) return '';
      let end = from;
      while (end < limit && buf[end] !== 0) end++;
      return buf.toString('latin1', from, end);
    };
    const base = readZ(localBaseOff);
    const suffix = readZ(commonSuffixOff);
    if (base) target = base + suffix;
    if (infoSize >= 28 && start + infoSize <= buf.length) off = start + infoSize;
  }

  const readString = (): string => {
    if (off + 2 > buf.length) return '';
    const count = buf.readUInt16LE(off);
    off += 2;
    const end = Math.min(buf.length, off + count * 2);
    let value = buf.toString('utf16le', off, end);
    off = end;
    // CountCharacters 不含结尾的 UTF-16 空字符，需要跳过这 2 字节；个别写入器把它算进长度则已包含
    if (value.endsWith('\0')) {
      value = value.replace(/\0+$/, '');
    } else if (off + 2 <= buf.length && buf.readUInt16LE(off) === 0) {
      off += 2;
    }
    return value;
  };

  let relative = '';
  let icon = '';
  if (flags & FLAG_NAME) readString();
  if (flags & FLAG_RELATIVE_PATH) relative = readString();
  if (flags & FLAG_WORKING_DIR) readString();
  if (flags & FLAG_ARGUMENTS) readString();
  if (flags & FLAG_ICON_LOCATION) icon = readString();

  if (!target && relative && baseDir) {
    const resolved = path.resolve(baseDir, relative);
    if (resolved) target = resolved;
  }
  if (target) target = expandEnv(target);
  if (icon) icon = expandEnv(stripIconIndex(icon));

  return {
    target: target && target.trim().length > 0 ? target : null,
    icon: icon && icon.trim().length > 0 ? icon : null,
  };
}

/** 读取 .url（Internet 快捷方式，INI 文本）里的 URL 与 IconFile */
function readUrlText(file: string): string {
  const buf = fs.readFileSync(file);
  if (buf.length >= 2 && buf[0] === 0xff && buf[1] === 0xfe) return buf.toString('utf16le', 2);
  if (buf.length >= 3 && buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf) {
    return buf.toString('utf8', 3);
  }
  return buf.toString('utf8');
}

export function parseUrlFile(file: string): { url: string | null; icon: string | null } | null {
  try {
    const text = readUrlText(file);
    const map = new Map<string, string>();
    for (const line of text.split(/\r?\n/)) {
      const idx = line.indexOf('=');
      if (idx <= 0) continue;
      const key = line.slice(0, idx).trim().toLowerCase();
      const value = line.slice(idx + 1).trim().replace(/^"(.*)"$/, '$1').trim();
      if (key && value) map.set(key, value);
    }
    if (!map.size) return null;
    const url = map.get('url') ?? null;
    const iconRaw = map.get('iconfile') ?? null;
    const icon = iconRaw ? expandEnv(stripIconIndex(iconRaw)) : null;
    return {
      url: url && url.length > 0 ? url : null,
      icon: icon && icon.length > 0 ? icon : null,
    };
  } catch {
    return null;
  }
}

/** 本地 file:///C:/… 转成本机路径，方便直接取图标 */
function fileUrlToPath(value: string): string | null {
  if (!/^file:\/\//i.test(value)) return null;
  try {
    const raw = decodeURIComponent(value.replace(/^file:\/+/i, ''));
    const normalized = raw.replace(/^\/([a-zA-Z]:)/, '$1').replace(/\//g, '\\');
    return normalized.length > 0 ? normalized : null;
  } catch {
    return null;
  }
}

/** 读取 .lnk 文件；解析失败返回 null（调用方会退回使用快捷方式自身取图标） */
export function parseLnkFile(file: string): LnkInfo | null {
  try {
    const buf = fs.readFileSync(file);
    return parseLnkBuffer(buf, path.dirname(file));
  } catch {
    return null;
  }
}

/** 挑选一个真实存在、能取到原图标的来源：目标程序优先，其次图标文件 */
export function shortcutIconSource(file: string): string {
  let candidates: Array<string | null | undefined> = [];
  if (/\.lnk$/i.test(file)) {
    const info = parseLnkFile(file);
    if (!info) return file;
    // 快捷方式明确指定了图标位置时优先用它（例如 WorkBuddy 国内版用 cmd.exe 启动但自定义了图标）
    candidates = [info.icon, info.target];
  } else if (/\.url$/i.test(file)) {
    const info = parseUrlFile(file);
    if (!info) return file;
    candidates = [info.icon, info.url ? fileUrlToPath(info.url) : null];
  } else {
    return file;
  }
  for (const candidate of candidates) {
    if (!candidate) continue;
    try {
      if (fs.existsSync(candidate)) return candidate;
    } catch {
      /* ignore */
    }
  }
  return file;
}
