import { execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

/**
 * 从 Windows Shell 的 jumbo 图像列表（256px）批量提取文件图标。
 * 之前用 Electron app.getFileIcon 在这台机器上大量返回 32×32 的通用白纸图标
 * （notepad / Chrome / 微信 / WorkBuddy 都中招），所以统一改为走 Shell 的
 * SHGetFileInfo + SHGetImageList(SHIL_JUMBO) 批量提取；一次 PowerShell 进程处理整批。
 */
const PS_SCRIPT = [
  'param([string]$InFile, [string]$OutFile)',
  "$ErrorActionPreference = 'Stop'",
  'Add-Type -AssemblyName System.Drawing',
  "$code = @'",
  'using System;',
  'using System.Drawing;',
  'using System.Drawing.Imaging;',
  'using System.Runtime.InteropServices;',
  'public static class FudaoIcon {',
  '  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Auto)]',
  '  public struct SHFILEINFO {',
  '    public IntPtr hIcon;',
  '    public int iIcon;',
  '    public uint dwAttributes;',
  '    [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 260)] public string szDisplayName;',
  '    [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 80)] public string szTypeName;',
  '  }',
  '  [ComImport, Guid("46EB5926-582E-4017-9FDF-E8998DAA0950"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]',
  '  interface IImageList {',
  '    [PreserveSig] int Add(IntPtr hbmImage, IntPtr hbmMask, out int pi);',
  '    [PreserveSig] int ReplaceIcon(int i, IntPtr hicon, out int pi);',
  '    [PreserveSig] int SetOverlayImage(int iImage, int iOverlay);',
  '    [PreserveSig] int Replace(int i, IntPtr hbmImage, IntPtr hbmMask);',
  '    [PreserveSig] int AddMasked(IntPtr hbmImage, int crMask, out int pi);',
  '    [PreserveSig] int Draw(IntPtr pimldp);',
  '    [PreserveSig] int Remove(int i);',
  '    [PreserveSig] int GetIcon(int i, int flags, out IntPtr picon);',
  '  }',
  '  [DllImport("shell32.dll", CharSet = CharSet.Auto)]',
  '  static extern IntPtr SHGetFileInfo(string pszPath, uint dwFileAttributes, ref SHFILEINFO psfi, uint cbFileInfo, uint uFlags);',
  '  [DllImport("shell32.dll")]',
  '  static extern int SHGetImageList(int iImageList, ref Guid riid, out IImageList ppv);',
  '  [DllImport("user32.dll")]',
  '  static extern bool DestroyIcon(IntPtr hIcon);',
  '  public static string ToPngBase64(string path, int listType) {',
  '    SHFILEINFO info = new SHFILEINFO();',
  '    SHGetFileInfo(path, 0, ref info, (uint)Marshal.SizeOf(typeof(SHFILEINFO)), 0x000000100);',
  '    Guid iid = new Guid("46EB5926-582E-4017-9FDF-E8998DAA0950");',
  '    IImageList list = null;',
  '    int hr = SHGetImageList(listType, ref iid, out list);',
  '    if (hr != 0 || list == null) return "";',
  '    IntPtr hIcon = IntPtr.Zero;',
  '    list.GetIcon(info.iIcon, 1, out hIcon);',
  '    if (hIcon == IntPtr.Zero) return "";',
  '    try {',
  '      using (Icon icon = Icon.FromHandle(hIcon)) {',
  '        using (Bitmap bmp = (Bitmap)icon.ToBitmap().Clone()) {',
  '          using (var ms = new System.IO.MemoryStream()) {',
  '            bmp.Save(ms, ImageFormat.Png);',
  '            return Convert.ToBase64String(ms.ToArray());',
  '          }',
  '        }',
  '      }',
  '    } finally { DestroyIcon(hIcon); }',
  '  }',
  '}',
  "'@",
  'Add-Type -TypeDefinition $code -ReferencedAssemblies System.Drawing',
  '$items = Get-Content -LiteralPath $InFile -Raw -Encoding UTF8 | ConvertFrom-Json',
  '$out = @{}',
  'foreach ($it in $items) {',
  '  $key = [string]$it.key',
  '  $p = [string]$it.path',
  "  try {",
  "    if ([string]::IsNullOrEmpty($p)) { $out[$key] = ''; continue }",
  '    $b64 = [FudaoIcon]::ToPngBase64($p, 4)',
  "    if ($b64) { $out[$key] = 'data:image/png;base64,' + $b64 } else { $out[$key] = '' }",
  "  } catch { $out[$key] = '' }",
  '}',
  '$json = $out | ConvertTo-Json -Compress',
  '[IO.File]::WriteAllText($OutFile, $json, (New-Object System.Text.UTF8Encoding($false)))',
].join('\n');

export const GENERIC_ICON_KEY = '__fudao_generic__';

function runExtraction(input: Array<{ key: string; path: string }>): Promise<Record<string, string>> {
  return new Promise((resolve) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fudao-icons-'));
    const scriptFile = path.join(dir, 'icons.ps1');
    const inFile = path.join(dir, 'in.json');
    const outFile = path.join(dir, 'out.json');
    const cleanup = () => {
      try {
        fs.rmSync(dir, { recursive: true, force: true });
      } catch {
        /* ignore */
      }
    };
    try {
      fs.writeFileSync(scriptFile, '\ufeff' + PS_SCRIPT, 'utf8');
      fs.writeFileSync(inFile, JSON.stringify(input), 'utf8');
    } catch {
      cleanup();
      resolve({});
      return;
    }
    execFile(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', scriptFile, inFile, outFile],
      { windowsHide: true, timeout: 45000, maxBuffer: 1024 * 1024 },
      () => {
        let result: Record<string, string> = {};
        try {
          result = JSON.parse(fs.readFileSync(outFile, 'utf8')) as Record<string, string>;
        } catch {
          result = {};
        }
        cleanup();
        resolve(result);
      },
    );
  });
}

/**
 * 批量提取图标：返回 key → data URL 或 null。
 * 与「未知文件类型的通用白纸图标」完全一致的结果会被当成 null，
 * 让界面回退到带主题色的自绘字形，而不是显示一张没有辨识度的白纸。
 */
export async function extractIcons(
  items: Array<{ key: string; path: string }>,
): Promise<Map<string, string | null>> {
  const out = new Map<string, string | null>();
  if (!items.length) return out;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fudao-generic-'));
  const dummy = path.join(dir, 'fudao-generic.zzz');
  try {
    fs.writeFileSync(dummy, '');
  } catch {
    /* ignore */
  }
  let result: Record<string, string> = {};
  try {
    result = await runExtraction([...items, { key: GENERIC_ICON_KEY, path: dummy }]);
  } finally {
    try {
      fs.rmSync(dir, { recursive: true, force: true });
    } catch {
      /* ignore */
    }
  }
  const generic = result[GENERIC_ICON_KEY] || '';
  for (const item of items) {
    const value = result[item.key] || '';
    out.set(item.key, !value || (generic && value === generic) ? null : value);
  }
  return out;
}
