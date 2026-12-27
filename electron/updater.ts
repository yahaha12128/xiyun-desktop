import { app } from 'electron';
import { autoUpdater } from 'electron-updater';
import type { ShellCommand } from '../src/shared/ipc';

let notify: (command: ShellCommand) => void = () => undefined;
let configuredFeed = '';

export function initUpdater(send: (command: ShellCommand) => void): void {
  notify = send;
  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.on('update-available', (info) => {
    notify({ type: 'update-status', status: 'available', version: info.version, message: `发现新版本 ${info.version}，正在后台下载…` });
  });
  autoUpdater.on('update-downloaded', (info) => {
    notify({
      type: 'update-status',
      status: 'downloaded',
      version: info.version,
      message: `新版本 ${info.version} 已下载，重启后自动安装`,
    });
  });
  autoUpdater.on('error', (error) => {
    notify({ type: 'update-status', status: 'error', message: `更新失败：${error?.message ?? '未知错误'}` });
  });
}

export async function checkUpdate(rawUrl: unknown): Promise<{ ok: boolean; version?: string; error?: string }> {
  if (!app.isPackaged) return { ok: false, error: '开发模式不检查更新，请使用安装版' };
  const url = (typeof rawUrl === 'string' && rawUrl.trim()) || process.env.FUDAO_UPDATE_URL || '';
  if (!/^https?:\/\//i.test(url)) {
    return { ok: false, error: '还没有配置更新源地址：设置 → 帮助里的「更新源」，或环境变量 FUDAO_UPDATE_URL' };
  }
  try {
    if (configuredFeed !== url) {
      autoUpdater.setFeedURL({ provider: 'generic', url });
      configuredFeed = url;
    }
    const result = await autoUpdater.checkForUpdates();
    return { ok: true, version: result?.updateInfo?.version ?? '' };
  } catch (error) {
    const message = error instanceof Error ? error.message : '检查更新失败';
    return { ok: false, error: `检查更新失败：${message}` };
  }
}

export function installUpdate(): boolean {
  try {
    autoUpdater.quitAndInstall();
    return true;
  } catch {
    return false;
  }
}
