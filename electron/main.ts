import { app, BrowserWindow, globalShortcut, ipcMain, nativeTheme, protocol, screen, session } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import {
  PANEL_EVENT,
  SHELL_EVENT,
  type PanelEdge,
  type PanelInfo,
  type PanelWidth,
  type ShellCommand,
} from '../src/shared/ipc';
import { registerIpc } from './ipc';
import { panelMetrics } from './panel';
import { getPrefs, updatePrefs } from './prefs';
import { initTray, updateTrayState } from './tray';
import { disposeFullscreenGuard, markWindowShownByUser, setFullscreenHooks } from './fullscreen';
import { checkUpdate, initUpdater, installUpdate } from './updater';
import { openShotOverlay } from './plugins';
import { restoreDesktopIcons, setDesktopIconsHidden } from './desktopIcons';

// 开发 / 测试时可以把数据目录指到别处，避免污染真实布局
if (process.env.FUDAO_USER_DATA) {
  app.setPath('userData', process.env.FUDAO_USER_DATA);
} else if (app.isPackaged) {
  // 安装版沿用 fudao-desktop 数据目录：开发版里的布局、图标缓存、偏好与备份无缝带过去
  app.setPath('userData', path.join(app.getPath('appData'), 'fudao-desktop'));
}

// 内存优化：同站点的窗口尽量复用渲染进程
app.commandLine.appendSwitch('process-per-site');

// Windows 应用用户模型 id：系统通知与任务栏分组用，安装版与 appId 保持一致
if (process.platform === 'win32') {
  app.setAppUserModelId('com.fudao.desktop');
}

let win: BrowserWindow | null = null;
/** 是否处于贴边隐藏（收成屏幕右缘的细条） */
let collapsed = false;

const DEV_URL = process.env.VITE_DEV_SERVER_URL;

// 录屏回放使用自定义协议（只读当前录屏目录里的文件）
try {
  protocol.registerSchemesAsPrivileged([
    { scheme: 'fudao-rec', privileges: { standard: true, secure: true, stream: true, supportFetchAPI: true, bypassCSP: true } },
  ]);
} catch {
  /* ignore */
}

// 远程桌面 / 虚拟机等没有可用 GPU 的环境可以设置 DISABLE_GPU=1 走软件渲染
if (process.env.DISABLE_GPU === '1' || process.env.SCREENSHOT_PATH) {
  app.disableHardwareAcceleration();
  app.commandLine.appendSwitch('disable-gpu');
}

function currentInfo(): PanelInfo {
  const prefs = getPrefs();
  return { ...panelMetrics(prefs.panelWidth, prefs.panelEdge, prefs.displayId).info, collapsed };
}

function applyPanelBounds(force = false): void {
  if (!win || win.isDestroyed()) return;
  const prefs = getPrefs();
  const metrics = panelMetrics(prefs.panelWidth, prefs.panelEdge, prefs.displayId);
  const target = collapsed ? metrics.collapsed : metrics.expanded;
  const b = win.getBounds();
  if (
    force ||
    b.x !== target.x ||
    b.y !== target.y ||
    b.width !== target.width ||
    b.height !== target.height
  ) {
    win.setBounds(target);
  }
}

function sendPanel(): void {
  if (win && !win.isDestroyed()) win.webContents.send(PANEL_EVENT, currentInfo());
}

function setPanelCollapsed(value: boolean): PanelInfo {
  const previous = collapsed;
  collapsed = value;
  applyPanelBounds();
  if (value && win && !win.isDestroyed() && !win.isVisible()) win.showInactive();
  sendPanel();
  return currentInfo();
}

/** 切换面板宽度档位：写入偏好 → 重新贴边 → 通知渲染层 */
function profileKey(displayId: string, width: PanelWidth = 'standard', edge: PanelEdge = 'right'): string {
  return String(panelMetrics(width, edge, displayId).info.displayId ?? 'primary');
}

function setPanelWidth(mode: PanelWidth): PanelInfo {
  const prefs = getPrefs();
  const key = profileKey(prefs.displayId, prefs.panelWidth, prefs.panelEdge);
  updatePrefs({
    panelWidth: mode,
    displayProfiles: {
      ...(prefs.displayProfiles ?? {}),
      [key]: { panelWidth: mode, panelEdge: prefs.panelEdge },
    },
  });
  applyPanelBounds(true);
  sendPanel();
  return currentInfo();
}

/** 切换贴边方向（左缘 / 右缘） */
function setPanelEdge(edge: PanelEdge): PanelInfo {
  const prefs = getPrefs();
  const key = profileKey(prefs.displayId, prefs.panelWidth, prefs.panelEdge);
  updatePrefs({
    panelEdge: edge,
    displayProfiles: {
      ...(prefs.displayProfiles ?? {}),
      [key]: { panelWidth: prefs.panelWidth, panelEdge: edge },
    },
  });
  applyPanelBounds(true);
  sendPanel();
  return currentInfo();
}

/** 切换目标显示器（空 = 主屏）：先记住旧屏的面板配置，再恢复目标屏的配置；没记录则沿用当前值 */
function setPanelDisplay(displayId: string): PanelInfo {
  const prefs = getPrefs();
  const oldKey = profileKey(prefs.displayId, prefs.panelWidth, prefs.panelEdge);
  const profiles = {
    ...(prefs.displayProfiles ?? {}),
    [oldKey]: { panelWidth: prefs.panelWidth, panelEdge: prefs.panelEdge },
  };
  const nextId = displayId.slice(0, 32);
  const nextKey = profileKey(nextId, prefs.panelWidth, prefs.panelEdge);
  const target = profiles[nextKey];
  updatePrefs({
    displayId: nextId,
    displayProfiles: profiles,
    ...(target ? { panelWidth: target.panelWidth, panelEdge: target.panelEdge } : {}),
  });
  applyPanelBounds(true);
  sendPanel();
  return currentInfo();
}

const SHORTCUT_ACTIONS = ['toggle', 'screenshot', 'record', 'mute'] as const;

function sendShell(command: ShellCommand): void {
  if (win && !win.isDestroyed()) win.webContents.send(SHELL_EVENT, command);
}

/** 应用全局快捷键表；返回每个动作是否注册成功（空字符串视为不绑定） */
function applyShortcuts(raw: unknown): Record<string, boolean> {
  const map = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  try {
    globalShortcut.unregisterAll();
  } catch {
    /* ignore */
  }
  const status: Record<string, boolean> = {};
  const commands: Record<(typeof SHORTCUT_ACTIONS)[number], () => void> = {
    toggle: () => {
      if (!win || win.isDestroyed()) return;
      revealWindow();
      sendShell({ type: 'toggle-search' });
    },
    screenshot: () => {
      // 直接打开实时透明框选层（不依赖工具箱视图；面板不隐藏）
      void openShotOverlay(() => win).catch(() => undefined);
    },
    record: () => {
      if (!win || win.isDestroyed()) return;
      revealWindow();
      sendShell({ type: 'run-plugin', pluginId: 'record' });
    },
    mute: () => sendShell({ type: 'toggle-mute' }),
  };
  for (const action of SHORTCUT_ACTIONS) {
    const accelerator = typeof map[action] === 'string' ? (map[action] as string).trim().slice(0, 48) : '';
    if (!accelerator) {
      status[action] = false;
      continue;
    }
    try {
      const ok = globalShortcut.register(accelerator, commands[action]);
      status[action] = ok;
      if (!ok) console.warn(`[shortcut] ${action} 注册失败：${accelerator} 可能被占用`);
    } catch {
      status[action] = false;
    }
  }
  return status;
}

function revealWindow(): void {
  if (!win || win.isDestroyed()) return;
  if (collapsed) {
    collapsed = false;
    applyPanelBounds();
    sendPanel();
  }
  win.show();
  win.focus();
}

function createWindow(): void {
  const prefs = getPrefs();
  const metrics = panelMetrics(prefs.panelWidth, prefs.panelEdge, prefs.displayId);

  win = new BrowserWindow({
    x: metrics.expanded.x,
    y: metrics.expanded.y,
    width: metrics.expanded.width,
    height: metrics.expanded.height,
    frame: false,
    transparent: true,
    backgroundColor: '#00000000',
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    // 贴在桌面层：不置顶，普通窗口可以自然盖住它（与托盘弹层不同）
    alwaysOnTop: false,
    hasShadow: false,
    show: false,
    roundedCorners: false,
    title: '汐云',
    webPreferences: {
      preload: path.join(__dirname, '../src/preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      // preload 需要 require 编译后的 shared 协议，因此关闭 sandbox；仍保持 contextIsolation
      sandbox: false,
      backgroundThrottling: false,
    },
  });
  win.setAlwaysOnTop(false);

  win.webContents.on('preload-error', (_event, preloadPath, error) => {
    console.error('[preload-error]', preloadPath, error);
  });

  win.once('ready-to-show', () => {
    applyPanelBounds(true);
    win?.show();
    updateTrayState();
  });

  win.on('closed', () => {
    win = null;
  });

  win.on('show', () => {
    if (collapsed) {
      collapsed = false;
      applyPanelBounds();
      sendPanel();
    }
    // 窗口重新出现（用户主动显示或避让恢复）时，避免被全屏避让立即再次隐藏
    markWindowShownByUser();
    updateTrayState();
  });
  win.on('hide', () => updateTrayState());

  const fitToDisplay = () => {
    applyPanelBounds(true);
    sendPanel();
  };
  screen.on('display-metrics-changed', fitToDisplay);
  screen.on('display-added', fitToDisplay);
  screen.on('display-removed', fitToDisplay);

  if (DEV_URL) {
    void win.loadURL(DEV_URL);
    if (process.env.OPEN_DEVTOOLS === '1') win.webContents.openDevTools({ mode: 'detach' });
  } else {
    void win.loadFile(path.join(__dirname, '../../dist/index.html'));
  }

  try {
    session.defaultSession.setPermissionRequestHandler((webContents, permission, callback) => {
      const own = webContents === win?.webContents || webContents.getType() === 'window';
      callback(own && permission === 'media');
    });
  } catch {
    /* ignore */
  }

  win.webContents.on('did-finish-load', () => {
    applyPanelBounds(true);
    sendPanel();
  });

  // 仅用于开发期自动截图验证：SCREENSHOT_PATH=xxx.png 启动后截图并退出
  if (process.env.SCREENSHOT_PATH) {
    win.webContents.once('did-finish-load', () => {
      setTimeout(() => {
        if (!win || win.isDestroyed()) return;
        void win.webContents
          .capturePage()
          .then((image) => {
            fs.writeFileSync(process.env.SCREENSHOT_PATH as string, image.toPNG());
          })
          .catch((err) => console.error('[screenshot]', err))
          .finally(() => app.quit());
      }, 4500);
    });
  }
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    revealWindow();
    updateTrayState();
  });

  void app.whenReady().then(() => {
    app.setAppUserModelId('com.fudao.desktop');
    if (process.env.FORCE_DARK === '1') nativeTheme.themeSource = 'dark';
    if (process.env.FORCE_LIGHT === '1') nativeTheme.themeSource = 'light';
    createWindow();
    // 全屏应用避让：前台出现全屏窗口时隐藏面板，离开全屏后恢复（开关由渲染层同步过来）
    setFullscreenHooks({
      isVisible: () => !!win && !win.isDestroyed() && win.isVisible() && !win.isMinimized() && !collapsed,
      hide: () => {
        if (win && !win.isDestroyed() && win.isVisible()) win.hide();
      },
      show: () => {
        if (win && !win.isDestroyed()) win.showInactive();
      },
    });
    ipcMain.handle('desktop:set-icons-hidden', (_event, raw: unknown) => setDesktopIconsHidden(raw === true));
    registerIpc(() => win, {
      info: currentInfo,
      setCollapsed: setPanelCollapsed,
      setWidth: setPanelWidth,
      setEdge: setPanelEdge,
      setDisplay: setPanelDisplay,
    });
    initTray({
      getWindow: () => win,
      send: (command: ShellCommand) => {
        if (command.type === 'toggle-search' || command.type === 'open-settings') {
          revealWindow();
        }
        if (win && !win.isDestroyed()) win.webContents.send(SHELL_EVENT, command);
      },
    });

    ipcMain.handle('shortcuts:apply', (_event, raw: unknown) => applyShortcuts(raw));
    applyShortcuts({ toggle: 'Control+Alt+Space' });
    initUpdater(sendShell);
    ipcMain.handle('app:update-check', (_event, raw: unknown) => checkUpdate(raw));
    ipcMain.handle('app:update-install', () => installUpdate());
  });

  app.on('will-quit', () => {
    restoreDesktopIcons();
    globalShortcut.unregisterAll();
    disposeFullscreenGuard();
  });

  app.on('window-all-closed', () => {
    app.quit();
  });
}
