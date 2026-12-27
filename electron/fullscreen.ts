import { spawn, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

/**
 * 全屏应用避让：
 * 用一条常驻 PowerShell 小助手（Add-Type P/Invoke user32）每秒检测前台窗口是否覆盖了整块显示器；
 * 只在状态切换时输出 0/1，主进程据此隐藏 / 恢复面板。进程长期驻留但几乎不耗 CPU。
 * 测试模式下不启动。
 */
export interface FullscreenHooks {
  isVisible: () => boolean;
  hide: () => void;
  show: () => void;
}

let hooks: FullscreenHooks | null = null;
let enabled = false;
let child: ChildProcess | null = null;
let retryTimer: NodeJS.Timeout | null = null;
let scriptFile: string | null = null;
let currentFullscreen = false;
/** 是否由全屏避让自动收起（用户手动显示后清除，避免离开全屏时误弹） */
let autoHidden = false;

function watcherScript(ownPid: number): string {
  return [
    'Add-Type -TypeDefinition @\'',
    'using System;',
    'using System.Runtime.InteropServices;',
    'using System.Text;',
    'public static class FudaoFullscreen {',
    '  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int Left; public int Top; public int Right; public int Bottom; }',
    '  [StructLayout(LayoutKind.Sequential)] public struct MONITORINFO { public int cbSize; public RECT rcMonitor; public RECT rcWork; public uint dwFlags; }',
    '  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();',
    '  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr hWnd, out RECT rect);',
    '  [DllImport("user32.dll")] public static extern IntPtr MonitorFromWindow(IntPtr hWnd, uint flags);',
    '  [DllImport("user32.dll")] public static extern bool GetMonitorInfo(IntPtr hMonitor, ref MONITORINFO info);',
    '  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint pid);',
    '  [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern int GetClassName(IntPtr hWnd, StringBuilder name, int max);',
    '  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr hWnd);',
    '  [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr hWnd);',
    '  public static bool IsFullscreen(IntPtr hWnd, int ownPid) {',
    '    if (hWnd == IntPtr.Zero || !IsWindowVisible(hWnd) || IsIconic(hWnd)) return false;',
    '    var cls = new StringBuilder(256); GetClassName(hWnd, cls, 256);',
    '    string c = cls.ToString();',
    '    // 桌面、任务栏、开始菜单等 Shell 窗口即使铺满屏幕也不算全屏应用',
    '    if (c == "Progman" || c == "WorkerW" || c == "Shell_TrayWnd" || c == "Shell_SecondaryTrayWnd" || c == "Windows.UI.Core.CoreWindow" || c == "ApplicationManager_DesktopShellWindow") return false;',
    '    uint pid; GetWindowThreadProcessId(hWnd, out pid);',
    '    if ((int)pid == ownPid) return false;',
    '    try {',
    '      if (System.Diagnostics.Process.GetProcessById((int)pid).ProcessName.ToLowerInvariant() == "explorer") return false;',
    '    } catch { }',
    '    RECT r; if (!GetWindowRect(hWnd, out r)) return false;',
    '    IntPtr mon = MonitorFromWindow(hWnd, 2);',
    '    MONITORINFO mi = new MONITORINFO(); mi.cbSize = Marshal.SizeOf(typeof(MONITORINFO));',
    '    if (!GetMonitorInfo(mon, ref mi)) return false;',
    '    return r.Left <= mi.rcMonitor.Left && r.Top <= mi.rcMonitor.Top && r.Right >= mi.rcMonitor.Right && r.Bottom >= mi.rcMonitor.Bottom;',
    '  }',
    '}',
    "'@",
    `$ownPid = ${ownPid}`,
    "$last = ''",
    'while ($true) {',
    '  try {',
    '    $h = [FudaoFullscreen]::GetForegroundWindow()',
    '    $cur = if ([FudaoFullscreen]::IsFullscreen($h, $ownPid)) { "1" } else { "0" }',
    '    if ($cur -ne $last) {',
    '      [Console]::WriteLine($cur)',
    '      [Console]::Out.Flush()',
    '      $last = $cur',
    '    }',
    '  } catch {}',
    '  Start-Sleep -Milliseconds 900',
    '}',
  ].join('\n');
}

function cleanupScript(): void {
  if (!scriptFile) return;
  try {
    fs.unlinkSync(scriptFile);
  } catch {
    /* 忽略 */
  }
  scriptFile = null;
}

function scheduleRetry(): void {
  if (!enabled || retryTimer) return;
  retryTimer = setTimeout(() => {
    retryTimer = null;
    startWatcher();
  }, 5000);
}

function killWatcher(): void {
  if (retryTimer) {
    clearTimeout(retryTimer);
    retryTimer = null;
  }
  if (child) {
    try {
      child.kill();
    } catch {
      /* 忽略 */
    }
    child = null;
  }
  cleanupScript();
}

function startWatcher(): void {
  if (process.env.FUDAO_TEST_MODE === '1' || !enabled || child) return;
  try {
    scriptFile = path.join(os.tmpdir(), `fudao-fullscreen-${process.pid}.ps1`);
    fs.writeFileSync(scriptFile, '\ufeff' + watcherScript(process.pid), 'utf8');
    const proc = spawn(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', scriptFile],
      { windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] },
    );
    child = proc;
    let buffer = '';
    proc.stdout?.setEncoding('utf8');
    proc.stdout?.on('data', (chunk: string) => {
      buffer += chunk;
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() ?? '';
      for (const line of lines) {
        const value = line.trim();
        if (value === '1' || value === '0') handleState(value === '1');
      }
    });
    proc.on('error', () => {
      if (child === proc) child = null;
      if (enabled) scheduleRetry();
    });
    proc.on('exit', () => {
      if (child === proc) child = null;
      if (enabled) scheduleRetry();
    });
  } catch {
    child = null;
    scheduleRetry();
  }
}

function handleState(fullscreen: boolean): void {
  if (fullscreen === currentFullscreen) return;
  currentFullscreen = fullscreen;
  if (!enabled || !hooks) return;
  if (fullscreen) {
    if (hooks.isVisible()) {
      hooks.hide();
      autoHidden = true;
    }
  } else if (autoHidden) {
    autoHidden = false;
    hooks.show();
  }
}

/** 主进程在创建窗口后注册：如何判断面板可见、隐藏与恢复 */
export function setFullscreenHooks(nextHooks: FullscreenHooks): void {
  hooks = nextHooks;
  if (enabled) startWatcher();
}



/** 由设置开启 / 关闭全屏避让；renderer 启动时会同步一次当前值 */
export function setFullscreenGuard(value: boolean): boolean {
  if (!hooks) return false;
  if (value === enabled) return enabled;
  enabled = value;
  if (enabled) startWatcher();
  else {
    killWatcher();
    autoHidden = false;
  }
  return enabled;
}

/** 用户主动显示窗口后调用：即使还在全屏里，也不要立刻被避让逻辑再隐藏 */
export function markWindowShownByUser(): void {
  autoHidden = false;
}

export function disposeFullscreenGuard(): void {
  enabled = false;
  killWatcher();
  hooks = null;
}
