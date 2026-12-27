import { app, dialog, shell, type BrowserWindow } from 'electron';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { AppInfo, AppKind } from '../../src/shared/ipc';
import { extractIcons } from '../icons';
import { shortcutIconSource } from './lnk';

let cache: AppInfo[] = [];
let watchers: fs.FSWatcher[] = [];
let scanToken = 0;

/**
 * 图标缓存（内存 + userData/icon-cache.json），key 为「路径|修改时间|版本」。
 * 版本号用于在提取方式变化（如快捷方式改为解析目标图标）后让旧缓存失效。
 */
const ICON_CACHE_REV = 4;
const iconMem = new Map<string, string | null>();
let diskIcons: Record<string, string> = {};
let diskLoaded = false;
let persistTimer: ReturnType<typeof setTimeout> | null = null;

function iconCacheFile(): string {
  return path.join(app.getPath('userData'), 'icon-cache.json');
}

function loadDiskIcons(): void {
  if (diskLoaded) return;
  diskLoaded = true;
  try {
    const raw = JSON.parse(fs.readFileSync(iconCacheFile(), 'utf8')) as Record<string, string>;
    if (raw && typeof raw === 'object') diskIcons = raw;
  } catch {
    diskIcons = {};
  }
}

function persistIconsSoon(): void {
  if (persistTimer) clearTimeout(persistTimer);
  persistTimer = setTimeout(() => {
    persistTimer = null;
    try {
      const entries = Object.entries(diskIcons).slice(-400);
      diskIcons = Object.fromEntries(entries);
      fs.mkdirSync(app.getPath('userData'), { recursive: true });
      fs.writeFileSync(iconCacheFile(), JSON.stringify(diskIcons), 'utf8');
    } catch {
      /* 缓存写失败不影响使用 */
    }
  }, 600);
}

function iconKey(file: string, mtimeMs: number): string {
  return `${file}|${Math.round(mtimeMs)}|${ICON_CACHE_REV}`;
}

/**
 * 批量取图标：先用内存 / 磁盘缓存；缺失的统一交给 Shell 256px 提取（一次 PowerShell）。
 * app.getFileIcon 在这类 Windows 环境下经常给所有 exe 都返回同一张 32×32 白纸，不能依赖。
 */
async function iconsForMany(
  entries: Array<{ file: string; mtimeMs: number }>,
): Promise<Map<string, string | null>> {
  loadDiskIcons();
  const results = new Map<string, string | null>();
  const missing: Array<{ file: string; mtimeMs: number; key: string; source: string }> = [];
  for (const entry of entries) {
    const key = iconKey(entry.file, entry.mtimeMs);
    if (iconMem.has(key)) {
      results.set(entry.file, iconMem.get(key) ?? null);
      continue;
    }
    if (typeof diskIcons[key] === 'string') {
      iconMem.set(key, diskIcons[key]);
      results.set(entry.file, diskIcons[key]);
      continue;
    }
    missing.push({ ...entry, key, source: shortcutIconSource(entry.file) });
  }
  if (missing.length > 0) {
    const fetched = await extractIcons(missing.map((item) => ({ key: item.key, path: item.source })));
    let dirty = false;
    for (const item of missing) {
      const value = fetched.get(item.key) ?? null;
      iconMem.set(item.key, value);
      results.set(item.file, value);
      if (value) {
        diskIcons[item.key] = value;
        dirty = true;
      }
    }
    if (dirty) persistIconsSoon();
  }
  return results;
}

function prettyShortcutName(file: string): string {
  return path
    .basename(file)
    .replace(/\.(lnk|url)$/i, '')
    .replace(/\s*-\s*(快捷方式|shortcut)$/i, '')
    .trim();
}

function desktopDirs(): string[] {
  const override = process.env.FUDAO_DESKTOP_DIR;
  if (override) {
    return override
      .split(';')
      .map((item) => item.trim())
      .filter(Boolean);
  }
  const dirs: string[] = [];
  try {
    dirs.push(app.getPath('desktop'));
  } catch {
    /* ignore */
  }
  if (process.env.PUBLIC) dirs.push(path.join(process.env.PUBLIC, 'Desktop'));
  return dirs.filter((dir, index) => dirs.indexOf(dir) === index && fs.existsSync(dir));
}

interface DesktopEntry {
  id: string;
  name: string;
  path: string;
  kind: AppKind;
  mtimeMs: number;
}

const SKIP_NAMES = new Set(['desktop.ini', 'thumbs.db', '.ds_store']);

/** 只同步桌面上的快捷方式、文件与文件夹，不再导入开始菜单里的全部应用 */
function readDesktopEntries(): DesktopEntry[] {
  const out: DesktopEntry[] = [];
  const seenIds = new Set<string>();
  for (const dir of desktopDirs()) {
    let names: string[];
    try {
      names = fs.readdirSync(dir);
    } catch {
      continue;
    }
    for (const rawName of names) {
      const lower = rawName.toLowerCase();
      if (SKIP_NAMES.has(lower) || rawName.startsWith('.') || rawName.startsWith('~$')) continue;
      const full = path.join(dir, rawName);
      let stat: fs.Stats;
      try {
        stat = fs.statSync(full);
      } catch {
        continue;
      }
      let kind: AppKind;
      let name: string;
      if (stat.isDirectory()) {
        kind = 'dir';
        name = rawName;
      } else if (/\.(lnk|url)$/i.test(rawName)) {
        kind = 'shortcut';
        name = prettyShortcutName(full);
      } else {
        kind = 'file';
        name = rawName;
      }
      if (!name) continue;
      const id = `desk:${crypto.createHash('sha1').update(full.toLowerCase()).digest('hex').slice(0, 12)}`;
      if (seenIds.has(id)) continue;
      seenIds.add(id);
      out.push({ id, name, path: full, kind, mtimeMs: stat.mtimeMs });
    }
  }
  return out;
}

/** 内置系统应用：默认收进「系统」九宫格 */
function builtinEntries(): Array<{ id: string; name: string; path: string }> {
  const windir = process.env.WINDIR ?? 'C:/Windows';
  const defs: Array<[string, string]> = [
    ['计算器', 'System32/calc.exe'],
    ['记事本', 'System32/notepad.exe'],
    ['画图', 'System32/mspaint.exe'],
    ['文件资源管理器', 'explorer.exe'],
    ['命令提示符', 'System32/cmd.exe'],
    ['任务管理器', 'System32/Taskmgr.exe'],
    ['控制面板', 'System32/control.exe'],
  ];
  return defs
    .map(([name, rel]) => ({ id: `sys:${name}`, name, path: path.join(windir, rel) }))
    .filter((entry) => fs.existsSync(entry.path));
}

/**
 * 重新扫描：桌面（用户桌面 + 公共桌面）的快捷方式 / 文件 / 文件夹 + 内置系统应用，
 * 并为每一项提取原应用图标（文件夹用界面自绘图标，不提取）。
 */
export async function scanApps(): Promise<AppInfo[]> {
  const token = ++scanToken;
  const system = builtinEntries();
  const entries = readDesktopEntries();
  const rank: Record<AppKind, number> = { system: 0, shortcut: 1, dir: 2, file: 3 };
  entries.sort((a, b) => rank[a.kind] - rank[b.kind] || a.name.localeCompare(b.name, 'zh-Hans-CN'));

  const systemWithStat = system.map((item) => {
    let mtimeMs = 0;
    try {
      mtimeMs = fs.statSync(item.path).mtimeMs;
    } catch {
      /* ignore */
    }
    return { ...item, mtimeMs };
  });
  const toExtract = [
    ...systemWithStat.filter((item) => fs.existsSync(item.path)).map((item) => ({ file: item.path, mtimeMs: item.mtimeMs })),
    ...entries.filter((item) => item.kind !== 'dir').map((item) => ({ file: item.path, mtimeMs: item.mtimeMs })),
  ];
  const icons = await iconsForMany(toExtract);
  const systemApps: AppInfo[] = systemWithStat.map((item) => ({
    id: item.id,
    name: item.name,
    path: item.path,
    type: 'system' as const,
    icon: icons.get(item.path) ?? null,
  }));
  const desktopApps: AppInfo[] = entries.map((item) => ({
    id: item.id,
    name: item.name,
    path: item.path,
    type: item.kind,
    icon: item.kind === 'dir' ? null : icons.get(item.path) ?? null,
  }));

  if (token !== scanToken) return cache;
  cache = [...systemApps, ...desktopApps].slice(0, 180);
  return cache;
}

export function getApps(): AppInfo[] {
  return cache;
}

export async function launchApp(target: string): Promise<boolean> {
  if (!target) return false;
  try {
    const err = await shell.openPath(target);
    return err === '';
  } catch {
    return false;
  }
}

/** 在资源管理器中选中该文件 / 快捷方式，让用户知道它对应桌面的哪一项 */
export function revealApp(target: string): boolean {
  if (!target) return false;
  try {
    if (!fs.existsSync(target)) return false;
    shell.showItemInFolder(target);
    return true;
  } catch {
    return false;
  }
}

/** 监听桌面目录变化（新增 / 删除 / 重命名后自动重新同步），返回取消函数 */
export function watchDesktop(onChange: () => void): () => void {
  stopWatching();
  let timer: ReturnType<typeof setTimeout> | null = null;
  const trigger = () => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = null;
      onChange();
    }, 700);
  };
  for (const dir of desktopDirs()) {
    try {
      const watcher = fs.watch(dir, { persistent: false }, trigger);
      watcher.on('error', () => undefined);
      watchers.push(watcher);
    } catch {
      /* 某些受保护目录可能无法监听，忽略 */
    }
  }
  return () => {
    if (timer) clearTimeout(timer);
    stopWatching();
  };
}

function stopWatching(): void {
  for (const watcher of watchers) {
    try {
      watcher.close();
    } catch {
      /* ignore */
    }
  }
  watchers = [];
}

/** 给渲染层补手动添加项的图标（路径 → data URL / null） */
export async function iconsForPaths(paths: string[]): Promise<Record<string, string | null>> {
  const unique = [...new Set(paths.filter((p) => typeof p === 'string' && p.length > 0))].slice(0, 200);
  const out: Record<string, string | null> = {};
  if (!unique.length) return out;
  const fetched = await extractIcons(unique.map((file) => ({ key: file, path: shortcutIconSource(file) })));
  for (const file of unique) out[file] = fetched.get(file) ?? null;
  return out;
}

const SHORTCUT_EXT = /\.(exe|lnk|url|bat|cmd|appref-ms|msc|cpl)$/i;

/** 把一组文件路径解析成可固定到面板的应用条目（带图标） */
export async function appsFromPaths(files: string[]): Promise<AppInfo[]> {
  const unique = [...new Set(files.filter((p) => typeof p === 'string' && p.length > 0))].slice(0, 200);
  const out: AppInfo[] = [];
  const icons = await iconsForPaths(unique);
  for (const file of unique) {
    try {
      const stat = fs.statSync(file);
      if (!stat.isFile()) continue;
      const base = path.basename(file);
      const type: AppKind = SHORTCUT_EXT.test(base) ? 'shortcut' : 'file';
      const name =
        type === 'shortcut'
          ? base.replace(/\s*-\s*(快捷方式|shortcut)$/i, '').replace(/\.(lnk|url)$/i, '').trim() || base
          : base;
      out.push({
        id: `manual:${crypto.createHash('sha1').update(file.toLowerCase()).digest('hex').slice(0, 12)}`,
        name,
        path: file,
        type,
        icon: icons[file] ?? null,
        manual: true,
      });
    } catch {
      /* 跳过无法读取的项 */
    }
  }
  return out;
}

/** 扫描开始菜单（用户 + 公共）里的快捷方式，返回可搜索的应用列表（不含图标） */
export function startMenuApps(): Array<{ name: string; path: string }> {
  const dirs = [
    path.join(app.getPath('appData'), 'Microsoft', 'Windows', 'Start Menu', 'Programs'),
    path.join(process.env.ProgramData ?? 'C:/ProgramData', 'Microsoft', 'Windows', 'Start Menu', 'Programs'),
  ];
  const seen = new Set<string>();
  const out: Array<{ name: string; path: string }> = [];
  const walk = (dir: string, depth: number) => {
    if (depth > 5 || out.length >= 300) return;
    let entries: fs.Dirent[] = [];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (out.length >= 300) break;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full, depth + 1);
      } else if (/\.(lnk|url|appref-ms)$/i.test(entry.name)) {
        const key = full.toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);
        out.push({ name: prettyShortcutName(full), path: full });
      }
    }
  };
  for (const dir of dirs) walk(dir, 0);
  return out.sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'));
}

/**
 * 手动添加应用 / 文件：打开系统文件选择框（默认定位到开始菜单程序目录）。
 * 测试模式下不弹框，可用 FUDAO_TEST_PICK（; 分隔的路径）驱动。
 */
export async function pickManualApps(win: BrowserWindow | null): Promise<AppInfo[]> {
  let files: string[] = [];
  if (process.env.FUDAO_TEST_MODE === '1') {
    files = (process.env.FUDAO_TEST_PICK ?? '').split(';').map((p) => p.trim()).filter(Boolean);
  } else {
    const startMenu = path.join(
      process.env.ProgramData ?? 'C:/ProgramData',
      'Microsoft/Windows/Start Menu/Programs',
    );
    const options = {
      title: '添加到汐云',
      defaultPath: fs.existsSync(startMenu) ? startMenu : undefined,
      properties: ['openFile' as const, 'multiSelections' as const],
      filters: [
        { name: '应用与快捷方式', extensions: ['exe', 'lnk', 'url', 'bat', 'cmd', 'appref-ms', 'msc', 'cpl'] },
        { name: '所有文件', extensions: ['*'] },
      ],
    };
    const result = win ? await dialog.showOpenDialog(win, options) : await dialog.showOpenDialog(options);
    if (result.canceled) return [];
    files = result.filePaths;
  }
  return appsFromPaths(files);
}
