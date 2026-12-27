import { app, Menu, nativeImage, shell, Tray, type BrowserWindow, type NativeImage } from 'electron';
import path from 'node:path';
import type { ShellCommand } from '../src/shared/ipc';
import { getAutoStart, setAutoStart } from './autostart';

interface TrayState {
  editMode: boolean;
}

let tray: Tray | null = null;
let state: TrayState = { editMode: false };
let getWindow: () => BrowserWindow | null = () => null;
let send: (command: ShellCommand) => void = () => undefined;

function windowVisible(): boolean {
  const win = getWindow();
  return !!win && !win.isDestroyed() && win.isVisible();
}

function toggleVisible(force?: boolean): void {
  const win = getWindow();
  if (!win || win.isDestroyed()) return;
  const next = force ?? !win.isVisible();
  if (next) win.showInactive();
  else win.hide();
  rebuild();
}

function loadIcon(): NativeImage {
  const file = path.join(__dirname, '../../assets/tray.png');
  const image = nativeImage.createFromPath(file);
  return image.isEmpty() ? nativeImage.createEmpty() : image;
}

function rebuild(): void {
  if (!tray) return;
  const visible = windowVisible();
  const autoStart = getAutoStart();
  const menu = Menu.buildFromTemplate([
    { label: visible ? '隐藏汐云' : '显示汐云', click: () => toggleVisible() },
    { type: 'separator' },
    { label: '搜索…', click: () => send({ type: 'toggle-search' }) },
    { label: '同步桌面与文件', click: () => send({ type: 'sync-desktop' }) },
    { label: '设置…', click: () => send({ type: 'open-settings' }) },
    { type: 'separator' },
    {
      label: '整理桌面',
      type: 'checkbox',
      checked: state.editMode,
      click: () => send({ type: 'set-edit', value: !state.editMode }),
    },
    {
      label: '开机自启',
      type: 'checkbox',
      checked: autoStart,
      click: () => {
        const next = setAutoStart(!autoStart);
        rebuild();
        send({ type: 'set-auto-start', value: next });
      },
    },
    { type: 'separator' },
    { label: '打开数据目录', click: () => void shell.openPath(app.getPath('userData')) },
    { label: '退出汐云', click: () => app.quit() },
  ]);
  tray.setContextMenu(menu);
  tray.setToolTip(visible ? '汐云' : '汐云 · 已隐藏');
}

export function initTray(options: {
  getWindow: () => BrowserWindow | null;
  send: (command: ShellCommand) => void;
}): void {
  getWindow = options.getWindow;
  send = options.send;
  if (tray) return;
  try {
    tray = new Tray(loadIcon());
  } catch (error) {
    console.error('[tray] 创建托盘图标失败', error);
    tray = null;
    return;
  }
  tray.on('click', () => toggleVisible());
  rebuild();
  console.log('[tray] ready');
}

/** 渲染进程同步编辑状态，或窗口显隐变化时刷新托盘菜单 */
export function updateTrayState(patch: Partial<TrayState> = {}): void {
  state = { ...state, ...patch };
  rebuild();
}

export function destroyTray(): void {
  if (!tray) return;
  tray.destroy();
  tray = null;
}
