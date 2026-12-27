import { execFile, spawn } from 'node:child_process';
import { shell } from 'electron';
import { allowedExternalUrl, mediaKeyScript, validateSystemAction } from '../src/shared/system';
import type { MediaKey } from '../src/shared/ipc';

/** 测试模式：只校验参数与调用链，不真正锁屏 / 发媒体键 / 打开应用 */
const TEST_MODE = process.env.FUDAO_TEST_MODE === '1';
function run(file: string, args: string[]): Promise<boolean> {
  return new Promise((resolve) => {
    try {
      execFile(file, args, { windowsHide: true, timeout: 5000 }, (error) => resolve(!error));
    } catch {
      resolve(false);
    }
  });
}

/** 通过 Win32 keybd_event 发送系统媒体键（播放/暂停、下一首、静音、音量） */
function sendMediaKey(key: MediaKey): Promise<boolean> {
  const script = mediaKeyScript(key);
  return new Promise((resolve) => {
    try {
      execFile(
        'powershell.exe',
        ['-NoProfile', '-NonInteractive', '-Command', script],
        { windowsHide: true, timeout: 6000 },
        (error) => resolve(!error),
      );
    } catch {
      resolve(false);
    }
  });
}

function launchDetached(file: string, args: string[] = []): boolean {
  try {
    const child = spawn(file, args, { detached: true, stdio: 'ignore', windowsHide: true });
    child.on('error', () => undefined);
    child.unref();
    return true;
  } catch {
    return false;
  }
}

/** 执行白名单内的系统动作；任何未知动作直接返回 false */
export async function runSystemAction(payload: unknown): Promise<boolean> {
  const action = validateSystemAction(payload);
  if (!action) return false;
  if (TEST_MODE) return true;
  switch (action.action) {
    case 'lock':
      return run('rundll32.exe', ['user32.dll,LockWorkStation']);
    case 'sleep':
      // SetSuspendState(0,1,0)：睡眠；若系统关闭了休眠则进入睡眠
      return run('rundll32.exe', ['powrprof.dll,SetSuspendState', '0,1,0']);
    case 'shutdown':
      return run('shutdown.exe', ['/s', '/t', '0']);
    case 'restart':
      return run('shutdown.exe', ['/r', '/t', '0']);
    case 'recycle':
      return run('explorer.exe', ['shell:RecycleBinFolder']);
    case 'taskmgr':
      return launchDetached('taskmgr.exe');
    case 'settings':
      try {
        await shell.openExternal('ms-settings:');
        return true;
      } catch {
        return false;
      }
    case 'media':
      return sendMediaKey(action.key);
    default:
      return false;
  }
}

/** 只允许 http/https 外部链接 */
export async function openExternal(url: unknown): Promise<boolean> {
  const safe = allowedExternalUrl(url);
  if (!safe) return false;
  if (TEST_MODE) return true;
  try {
    await shell.openExternal(safe);
    return true;
  } catch {
    return false;
  }
}
