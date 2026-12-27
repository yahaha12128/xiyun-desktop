import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { runPowerShellScript } from './powerShell';

let originalHideIcons: number | null = null;

function iconScript(hidden: boolean): string {
  const value = hidden ? 1 : 0;
  return String.raw`
$ErrorActionPreference = 'SilentlyContinue'
$reg = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Explorer\Advanced'
Set-ItemProperty -Path $reg -Name HideIcons -Value ${value} -Type DWord
Add-Type @"
using System; using System.Runtime.InteropServices;
public static class FudaoDesktopIcons {
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern IntPtr FindWindow(string cls, string title);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern IntPtr FindWindowEx(IntPtr parent, IntPtr after, string cls, string title);
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr hWnd, int cmd);
  public delegate bool EnumProc(IntPtr h, IntPtr l);
  [DllImport("user32.dll")] public static extern bool EnumWindows(EnumProc p, IntPtr l);
  public static IntPtr FindListView() {
    IntPtr def = FindWindowEx(FindWindow("Progman", null), IntPtr.Zero, "SHELLDLL_DefView", null);
    if (def == IntPtr.Zero) {
      EnumWindows((h, l) => {
        if (def == IntPtr.Zero) {
          IntPtr d = FindWindowEx(h, IntPtr.Zero, "SHELLDLL_DefView", null);
          if (d != IntPtr.Zero) def = d;
        }
        return true;
      }, IntPtr.Zero);
    }
    if (def == IntPtr.Zero) return IntPtr.Zero;
    return FindWindowEx(def, IntPtr.Zero, "SysListView32", null);
  }
  public static bool Apply(int hide) {
    IntPtr lv = FindListView();
    if (lv == IntPtr.Zero) return false;
    ShowWindow(lv, hide == 1 ? 0 : 5);
    return true;
  }
}
"@
$ok = [FudaoDesktopIcons]::Apply(${value})
Write-Output $ok
`;
}

async function readOriginal(): Promise<number> {
  const out = await runPowerShellScript(
    String.raw`try { (Get-ItemProperty -Path 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Explorer\Advanced' -Name HideIcons -ErrorAction Stop).HideIcons } catch { 0 }`,
    5000,
  );
  return String(out || '').trim() === '1' ? 1 : 0;
}

/** 隐藏 / 恢复 Windows 桌面图标；只在应用运行期间接管，退出时恢复启动前状态 */
export async function setDesktopIconsHidden(hidden: boolean): Promise<boolean> {
  if (process.platform !== 'win32' || process.env.FUDAO_TEST_MODE === '1') return true;
  if (originalHideIcons === null) originalHideIcons = await readOriginal();
  // 用户手动关闭隐藏后，退出时也应保持桌面图标可见
  if (!hidden) originalHideIcons = 0;
  const out = await runPowerShellScript(iconScript(hidden), 7000);
  return out !== null && /true/i.test(out);
}

/** 同步恢复（应用退出时调用，避免图标被留在隐藏状态） */
export function restoreDesktopIcons(): void {
  if (process.platform !== 'win32' || process.env.FUDAO_TEST_MODE === '1' || originalHideIcons === null) return;
  const want = originalHideIcons;
  originalHideIcons = null;
  let tmp = '';
  try {
    tmp = path.join(os.tmpdir(), `fudao-icons-${process.pid}.ps1`);
    fs.writeFileSync(tmp, '\ufeff' + iconScript(want === 1), 'utf8');
    execFileSync(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', tmp],
      { windowsHide: true, timeout: 7000, stdio: 'ignore' },
    );
  } catch {
    /* 退出阶段尽力恢复 */
  } finally {
    try {
      if (tmp) fs.unlinkSync(tmp);
    } catch {
      /* ignore */
    }
  }
}
