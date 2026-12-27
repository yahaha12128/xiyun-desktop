import { app, clipboard, dialog, ipcMain, nativeImage, Notification, screen, type BrowserWindow, type NativeImage } from 'electron';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  DATA_EVENT,
  type DataSnapshot,
  type PanelEdge,
  type PanelInfo,
  type PanelWidth,
  type TraySync,
  type FileEntry,
  type ClipboardImage,
} from '../../src/shared/ipc';
import { parseBackup } from '../../src/shared/backup';
import { validateNotifyRequest } from '../../src/shared/system';
import { getMediaArt, getMediaInfo, seekMedia } from '../media';
import { setFullscreenGuard } from '../fullscreen';
import { getAutoStart, setAutoStart } from '../autostart';
import {
  appsFromPaths,
  getApps,
  iconsForPaths,
  launchApp,
  pickManualApps,
  revealApp,
  scanApps,
  startMenuApps,
  watchDesktop,
} from '../providers/apps';
import { collectSystem } from '../providers/system';
import { fetchWeather, getWeather, locateCity, setWeatherCity, WEATHER_REFRESH_MS } from '../providers/weather';
import { getPrefs, updatePrefs } from '../prefs';
import { backupCorruptLayout, loadLayout, saveLayout } from '../store/layout';
import { handleAudioRequest } from '../audio';
import { handleBrightnessRequest } from '../brightness';
import { handleThemeRequest } from '../theme';
import { openExternal, runSystemAction } from '../systemActions';
import { updateTrayState } from '../tray';
import { registerPluginIpc } from '../plugins';

const SYSTEM_REFRESH_MS = 3000;
/** 测试模式：不真正启动应用；配合 FUDAO_TEST_LAYOUT_FILE 可绕过系统文件对话框测导出/导入 */
const TEST_MODE = process.env.FUDAO_TEST_MODE === '1';
const TEST_LAYOUT_FILE = process.env.FUDAO_TEST_LAYOUT_FILE ?? '';
const TEST_WALLPAPER_FILE = process.env.FUDAO_TEST_WALLPAPER_FILE ?? '';

interface ClipImage {
  hash: string;
  image: NativeImage;
  width: number;
  height: number;
}

const IMAGE_MIME: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.bmp': 'image/bmp',
};

function imageDataUrl(file: string): string | null {
  try {
    const ext = path.extname(file).toLowerCase();
    const mime = IMAGE_MIME[ext];
    if (!mime) return null;
    const stat = fs.statSync(file);
    if (!stat.isFile() || stat.size <= 0 || stat.size > 20 * 1024 * 1024) return null;
    const base64 = fs.readFileSync(file).toString('base64');
    return `data:${mime};base64,${base64}`;
  } catch {
    return null;
  }
}

export interface PanelControl {
  info: () => PanelInfo;
  setCollapsed: (collapsed: boolean) => PanelInfo;
  setWidth: (mode: PanelWidth) => PanelInfo;
  setEdge: (edge: PanelEdge) => PanelInfo;
  setDisplay: (displayId: string) => PanelInfo;
}

let started = false;
let system: DataSnapshot['system'] = null;

function snapshot(): DataSnapshot {
  return { system, weather: getWeather(), apps: getApps() };
}

export function registerIpc(getWindow: () => BrowserWindow | null, panel: PanelControl): void {
  registerPluginIpc(getWindow);
  const broadcast = () => {
    const win = getWindow();
    if (win && !win.isDestroyed()) win.webContents.send(DATA_EVENT, snapshot());
  };

  const rescan = async (): Promise<void> => {
    await scanApps();
    broadcast();
  };

  ipcMain.handle('layout:load', () => loadLayout());
  ipcMain.handle('layout:save', (_event, raw: unknown) => saveLayout(raw));
  ipcMain.handle('layout:backup-corrupt', () => backupCorruptLayout());
  ipcMain.handle('layout:export', async (_event, raw: unknown) => {
    if (!raw || typeof raw !== 'object') return null;
    if (TEST_LAYOUT_FILE) {
      try {
        fs.mkdirSync(path.dirname(TEST_LAYOUT_FILE), { recursive: true });
        fs.writeFileSync(TEST_LAYOUT_FILE, JSON.stringify(raw, null, 2), 'utf8');
        return TEST_LAYOUT_FILE;
      } catch {
        return null;
      }
    }
    const win = getWindow();
    const options = {
      title: '导出备份',
      defaultPath: `fudao-backup-${new Date().toISOString().slice(0, 10)}.json`,
      filters: [{ name: '汐云备份（JSON）', extensions: ['json'] }],
    };
    const result = win ? await dialog.showSaveDialog(win, options) : await dialog.showSaveDialog(options);
    if (result.canceled || !result.filePath) return null;
    try {
      fs.writeFileSync(result.filePath, JSON.stringify(raw, null, 2), 'utf8');
      return result.filePath;
    } catch {
      return null;
    }
  });
  ipcMain.handle('layout:import', async () => {
    if (TEST_LAYOUT_FILE) {
      try {
        return JSON.parse(fs.readFileSync(TEST_LAYOUT_FILE, 'utf8')) as unknown;
      } catch {
        return null;
      }
    }
    const win = getWindow();
    const options = {
      title: '导入备份',
      properties: ['openFile' as const],
      filters: [{ name: '汐云备份（JSON）', extensions: ['json'] }],
    };
    const result = win ? await dialog.showOpenDialog(win, options) : await dialog.showOpenDialog(options);
    const file = result.filePaths[0];
    if (result.canceled || !file) return null;
    try {
      return JSON.parse(fs.readFileSync(file, 'utf8')) as unknown;
    } catch {
      return null;
    }
  });
  ipcMain.handle('apps:launch', async (_event, target: unknown) => {
    if (typeof target !== 'string' || target.length === 0) return false;
    if (TEST_MODE) return true;
    return launchApp(target);
  });
  ipcMain.handle('apps:rescan', async () => {
    await rescan();
    return true;
  });
  ipcMain.handle('apps:reveal', (_event, target: unknown) => {
    if (typeof target !== 'string' || target.length === 0) return false;
    if (TEST_MODE) return true;
    return revealApp(target);
  });
  ipcMain.handle('apps:pick', () => pickManualApps(getWindow()));
  ipcMain.handle('apps:icons', (_event, raw: unknown) =>
    iconsForPaths(Array.isArray(raw) ? raw.filter((item): item is string => typeof item === 'string') : []),
  );
  ipcMain.handle('apps:start-menu', () => startMenuApps());
  ipcMain.handle('apps:resolve-paths', (_event, raw: unknown) =>
    appsFromPaths(Array.isArray(raw) ? raw.filter((item): item is string => typeof item === 'string') : []),
  );
  const fileEntries = (paths: string[]): FileEntry[] => {
    const out: FileEntry[] = [];
    for (const file of [...new Set(paths)].slice(0, 200)) {
      try {
        const stat = fs.statSync(file);
        out.push({ path: file, name: path.basename(file), isDir: stat.isDirectory() });
      } catch {
        /* 不存在的路径跳过 */
      }
    }
    return out;
  };
  ipcMain.handle('files:pick', async () => {
    if (TEST_MODE) {
      return fileEntries((process.env.FUDAO_TEST_PICK ?? '').split(';').map((p) => p.trim()).filter(Boolean));
    }
    const win = getWindow();
    const options = {
      title: '选择要暂存的文件',
      properties: ['openFile' as const, 'multiSelections' as const],
    };
    const result = win ? await dialog.showOpenDialog(win, options) : await dialog.showOpenDialog(options);
    if (result.canceled) return [];
    return fileEntries(result.filePaths);
  });
  ipcMain.handle('files:info', (_event, raw: unknown) =>
    fileEntries(Array.isArray(raw) ? raw.filter((item): item is string => typeof item === 'string') : []),
  );
  ipcMain.handle('clipboard:read', () => clipboard.readText());
  ipcMain.handle('clipboard:write', (_event, raw: unknown) => {
    if (typeof raw !== 'string') return false;
    clipboard.writeText(raw.slice(0, 50_000));
    return true;
  });
  const clipboardImage = (): ClipImage | null => {
    const image = clipboard.readImage();
    if (image.isEmpty()) return null;
    const size = image.getSize();
    if (size.width <= 0 || size.height <= 0) return null;
    // 16×16 缩放后的位图做内容指纹，比每次都对整张截图 PNG 编码便宜得多
    const tiny = image.resize({ width: 16, height: 16, quality: 'good' });
    const hash = crypto.createHash('sha1').update(tiny.toBitmap()).digest('hex').slice(0, 16);
    return { hash, image, width: size.width, height: size.height };
  };
  const clipboardImageCache = { hash: '', item: null as ClipboardImage | null };
  ipcMain.handle('clipboard:image-hash', () => clipboardImage()?.hash ?? null);
  ipcMain.handle('clipboard:read-image', () => {
    const current = clipboardImage();
    if (!current) return null;
    if (clipboardImageCache.hash === current.hash && clipboardImageCache.item) {
      return clipboardImageCache.item;
    }
    // 预览图只用于历史列表显示（原图另存 clipboard-cache），压小一点避免把布局与备份撑大
    const maxSide = 360;
    const scale = Math.min(1, maxSide / Math.max(current.width, current.height));
    const preview =
      scale < 1
        ? current.image.resize({
            width: Math.max(1, Math.round(current.width * scale)),
            height: Math.max(1, Math.round(current.height * scale)),
            quality: 'good',
          })
        : current.image;
    const jpeg = preview.toJPEG(80);
    if (!jpeg || jpeg.length === 0 || jpeg.length > 2_500_000) return null;
    const item: ClipboardImage = {
      hash: current.hash,
      dataUrl: `data:image/jpeg;base64,${jpeg.toString('base64')}`,
      width: current.width,
      height: current.height,
    };
    clipboardImageCache.hash = current.hash;
    clipboardImageCache.item = item;
    // 原始分辨率 PNG 落到 userData/clipboard-cache，回填时用它与原图一致；布局里只存 720px 预览
    const cacheDir = path.join(app.getPath('userData'), 'clipboard-cache');
    try {
      fs.mkdirSync(cacheDir, { recursive: true });
      const original = current.image.toPNG();
      if (original.length > 0 && original.length <= 12_000_000) {
        fs.writeFileSync(path.join(cacheDir, `${current.hash}.png`), original);
      }
      const kept = fs
        .readdirSync(cacheDir)
        .filter((name) => /^[a-f0-9]{16}\.png$/.test(name))
        .map((name) => ({ name, at: fs.statSync(path.join(cacheDir, name)).mtimeMs }))
        .sort((a, b) => b.at - a.at);
      for (const stale of kept.slice(12)) {
        try {
          fs.unlinkSync(path.join(cacheDir, stale.name));
        } catch {
          /* ignore */
        }
      }
    } catch {
      /* 原图缓存失败不影响缩略图历史 */
    }
    return item;
  });
  ipcMain.handle('clipboard:write-image', (_event, raw: unknown) => {
    if (typeof raw !== 'string' || !raw.startsWith('data:image/') || raw.length > 4_000_000) return false;
    try {
      const image = nativeImage.createFromDataURL(raw);
      if (image.isEmpty()) return false;
      clipboard.writeImage(image);
      clipboardImageCache.hash = '';
      clipboardImageCache.item = null;
      return true;
    } catch {
      return false;
    }
  });
  ipcMain.handle('clipboard:restore-image', (_event, raw: unknown) => {
    if (typeof raw !== 'string' || !/^[a-f0-9]{16}$/.test(raw)) return false;
    try {
      const file = path.join(app.getPath('userData'), 'clipboard-cache', `${raw}.png`);
      if (!fs.existsSync(file)) return false;
      const image = nativeImage.createFromPath(file);
      if (image.isEmpty()) return false;
      clipboard.writeImage(image);
      clipboardImageCache.hash = '';
      clipboardImageCache.item = null;
      return true;
    } catch {
      return false;
    }
  });
  ipcMain.handle('files:start-drag', (event, raw: unknown) => {
    if (typeof raw !== 'string' || raw.length > 1024 || !fs.existsSync(raw)) return false;
    try {
      const trayIcon = nativeImage.createFromPath(path.join(__dirname, '../../../assets/tray.png'));
      const icon = (trayIcon.isEmpty() ? nativeImage.createEmpty() : trayIcon.resize({ width: 32, height: 32 }));
      if (icon.isEmpty()) return false;
      event.sender.startDrag({ file: raw, icon });
      return true;
    } catch {
      return false;
    }
  });
  ipcMain.handle('data:snapshot', () => snapshot());
  ipcMain.handle('panel:info', () => panel.info());
  ipcMain.handle('panel:set-collapsed', (_event, value: unknown) => panel.setCollapsed(Boolean(value)));
  ipcMain.handle('panel:set-width', (_event, value: unknown) => {
    const mode: PanelWidth = value === 'compact' || value === 'wide' ? value : 'standard';
    return panel.setWidth(mode);
  });
  ipcMain.handle('panel:set-edge', (_event, value: unknown) => {
    const edge: PanelEdge = value === 'left' ? 'left' : 'right';
    return panel.setEdge(edge);
  });
  ipcMain.handle('panel:set-display', (_event, value: unknown) =>
    panel.setDisplay(typeof value === 'string' ? value.slice(0, 32) : ''),
  );
  ipcMain.handle('displays:list', () => {
    const primary = screen.getPrimaryDisplay();
    const all = screen.getAllDisplays();
    return all.map((display, index) => ({
      id: String(display.id),
      label:
        display.id === primary.id
          ? `主屏（${display.bounds.width}×${display.bounds.height}）`
          : `屏幕 ${index + 1}（${display.bounds.width}×${display.bounds.height}）`,
      primary: display.id === primary.id,
      width: display.bounds.width,
      height: display.bounds.height,
    }));
  });
  ipcMain.handle('app:prefs', () => getPrefs());
  ipcMain.handle('weather:set-city', async (_event, value: unknown) => {
    const city = typeof value === 'string' ? value.trim().slice(0, 24) : '';
    const data = await fetchWeather(city);
    // 指定了城市但解析不到：不改偏好与缓存，让界面提示换个城市名
    if (city && !data) {
      broadcast();
      return null;
    }
    updatePrefs({ weatherCity: city });
    setWeatherCity(city);
    broadcast();
    return data;
  });
  ipcMain.handle('weather:refresh', async () => {
    const data = await fetchWeather();
    broadcast();
    return data;
  });
  ipcMain.handle('weather:locate', async () => {
    const city = await locateCity();
    if (!city) return null;
    const data = await fetchWeather(city);
    if (!data) return null;
    updatePrefs({ weatherCity: city });
    setWeatherCity(city);
    broadcast();
    return data;
  });
  ipcMain.handle('backup:auto', (_event, raw: unknown) => {
    if (!parseBackup(raw)) return null;
    try {
      const dir = path.join(app.getPath('userData'), 'backups');
      fs.mkdirSync(dir, { recursive: true });
      const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 23);
      const file = path.join(dir, `fudao-backup-${stamp}.json`);
      fs.writeFileSync(file, JSON.stringify(raw, null, 2), 'utf8');
      // 只保留最近 7 份自动备份
      const kept = fs
        .readdirSync(dir)
        .filter((name) => name.startsWith('fudao-backup-') && name.endsWith('.json'))
        .map((name) => ({ name, at: fs.statSync(path.join(dir, name)).mtimeMs }))
        .sort((a, b) => b.at - a.at);
      for (const item of kept.slice(7)) {
        try {
          fs.unlinkSync(path.join(dir, item.name));
        } catch {
          /* ignore */
        }
      }
      return file;
    } catch {
      return null;
    }
  });
  ipcMain.handle('wallpaper:pick', async () => {
    if (TEST_WALLPAPER_FILE) return imageDataUrl(TEST_WALLPAPER_FILE);
    const win = getWindow();
    const options = {
      title: '选择壁纸图片',
      properties: ['openFile' as const],
      filters: [{ name: '图片', extensions: ['png', 'jpg', 'jpeg', 'webp', 'bmp'] }],
    };
    const result = win ? await dialog.showOpenDialog(win, options) : await dialog.showOpenDialog(options);
    const file = result.filePaths[0];
    if (result.canceled || !file) return null;
    return imageDataUrl(file);
  });
  ipcMain.handle('app:status', () => ({ version: app.getVersion(), autoStart: getAutoStart(), testMode: TEST_MODE }));
  ipcMain.handle('app:set-auto-start', (_event, value: unknown) => {
    if (typeof value !== 'boolean') return getAutoStart();
    const next = setAutoStart(value);
    updateTrayState();
    return next;
  });
  ipcMain.handle('tray:sync', (_event, raw: unknown) => {
    if (!raw || typeof raw !== 'object') return;
    const { editMode } = raw as Partial<TraySync>;
    updateTrayState({
      ...(typeof editMode === 'boolean' ? { editMode } : {}),
    });
  });
  ipcMain.handle('system:action', (_event, raw: unknown) => runSystemAction(raw));
  ipcMain.handle('system:audio', (_event, raw: unknown) => handleAudioRequest(raw));
  ipcMain.handle('system:brightness', (_event, raw: unknown) => handleBrightnessRequest(raw));
  ipcMain.handle('system:theme', (_event, raw: unknown) => handleThemeRequest(raw));
  ipcMain.handle('system:media-info', () => getMediaInfo());
  ipcMain.handle('system:media-seek', (_event, raw: unknown) =>
    typeof raw === 'number' && Number.isFinite(raw) ? seekMedia(raw) : false,
  );
  ipcMain.handle('system:media-art', () => getMediaArt());
  ipcMain.handle('app:notify', (_event, raw: unknown) => {
    const request = validateNotifyRequest(raw);
    if (!request) return false;
    if (TEST_MODE) return true;
    try {
      // 静默通知：用户不喜欢提示音，日程提醒只弹窗不发声；点击通知把面板唤到前台
      const notification = new Notification({ title: request.title, body: request.body, silent: true });
      notification.on('click', () => {
        const win = getWindow();
        if (!win || win.isDestroyed()) return;
        if (win.isMinimized()) win.restore();
        win.show();
        win.focus();
      });
      notification.show();
      return true;
    } catch {
      return false;
    }
  });
  ipcMain.handle('app:set-fullscreen-guard', (_event, value: unknown) => setFullscreenGuard(value === true));
  ipcMain.handle('shell:open-external', (_event, url: unknown) => openExternal(url));

  if (started) return;
  started = true;

  void rescan();
  watchDesktop(() => {
    void rescan();
  });
  const initialCity = getPrefs().weatherCity;
  setWeatherCity(initialCity);
  void fetchWeather(initialCity).then(broadcast);
  // 面板收起 / 隐藏 / 不可见时不采集系统状态，避免后台空转耗电；可见时每 3 秒一次
  const panelIsActive = (): boolean => {
    const win = getWindow();
    return !!win && !win.isDestroyed() && win.isVisible() && win.isMinimized() === false && !panel.info().collapsed;
  };
  const pollSystem = async (): Promise<void> => {
    if (panelIsActive()) {
      try {
        system = await collectSystem();
        broadcast();
      } catch {
        /* 单次采集失败忽略，下个周期重试 */
      }
    }
    systemTimer = setTimeout(() => void pollSystem(), SYSTEM_REFRESH_MS);
  };
  let systemTimer: NodeJS.Timeout | null = null;
  void pollSystem();

  setInterval(() => {
    if (!panelIsActive()) return;
    void fetchWeather().then(broadcast);
  }, WEATHER_REFRESH_MS);
}
