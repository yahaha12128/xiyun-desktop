import { app } from 'electron';

/**
 * 开机自启：写入系统登录项（Windows 即 HKCU\Software\Microsoft\Windows\CurrentVersion\Run）。
 * 打包后直接指向应用本体；开发模式下 electron 可执行文件需要带上应用目录参数。
 */
function loginOptions(): { path: string; args: string[] } {
  if (app.isPackaged) return { path: process.execPath, args: [] };
  return { path: process.execPath, args: [app.getAppPath()] };
}

export function getAutoStart(): boolean {
  if (process.env.FUDAO_NO_AUTOSTART === '1') return false;
  try {
    return app.getLoginItemSettings(loginOptions()).openAtLogin;
  } catch {
    return false;
  }
}

export function setAutoStart(value: boolean): boolean {
  if (process.env.FUDAO_NO_AUTOSTART === '1') return false;
  try {
    app.setLoginItemSettings({ openAtLogin: value, ...loginOptions() });
  } catch {
    /* 写入失败时返回真实读取结果 */
  }
  return getAutoStart();
}
