import type {
  AudioRequest,
  BrightnessRequest,
  MediaKey,
  NotifyRequest,
  SystemAction,
  ThemeRequest,
} from './ipc';

/** Windows 虚拟键码（keybd_event） */
export const MEDIA_VK: Record<MediaKey, number> = {
  next: 0xb0,
  prev: 0xb1,
  playpause: 0xb3,
  mute: 0xad,
  voldown: 0xae,
  volup: 0xaf,
};

const MEDIA_KEYS = new Set<string>(Object.keys(MEDIA_VK));

const SIMPLE_ACTIONS = new Set([
  'lock',
  'sleep',
  'shutdown',
  'restart',
  'recycle',
  'taskmgr',
  'settings',
]);

/**
 * 校验系统动作参数：只接受白名单内的动作，媒体键还必须在合法键名内。
 * 渲染进程传进来的任何东西都先过这一关。
 */
export function validateSystemAction(payload: unknown): SystemAction | null {
  if (!payload || typeof payload !== 'object') return null;
  const { action } = payload as { action?: unknown };
  if (typeof action !== 'string') return null;
  if (action === 'media') {
    const key = (payload as { key?: unknown }).key;
    if (typeof key !== 'string' || !MEDIA_KEYS.has(key)) return null;
    return { action: 'media', key: key as MediaKey };
  }
  if (!SIMPLE_ACTIONS.has(action)) return null;
  return { action } as SystemAction;
}

/** 生成发送系统媒体键的 PowerShell 脚本（按下 + 抬起） */
export function mediaKeyScript(key: MediaKey): string {
  const vk = MEDIA_VK[key];
  return [
    '$sig = @"',
    'using System;',
    'using System.Runtime.InteropServices;',
    'public static class FudaoKeys {',
    '  [DllImport("user32.dll")] public static extern void keybd_event(byte bVk, byte bScan, uint dwFlags, UIntPtr dwExtraInfo);',
    '}',
    '"@',
    'Add-Type -TypeDefinition $sig',
    `[FudaoKeys]::keybd_event(${vk}, 0, 0, [UIntPtr]::Zero)`,
    `[FudaoKeys]::keybd_event(${vk}, 0, 2, [UIntPtr]::Zero)`,
  ].join('\n');
}

/** 只允许 http/https 外部链接，长度上限 2048；返回规范化 URL 或 null */
export function allowedExternalUrl(url: unknown): string | null {
  if (typeof url !== 'string' || url.length === 0 || url.length > 2048) return null;
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
  return parsed.toString();
}

/** 校验系统主音量请求：op 白名单，音量必须是 0–100 的有限数值（夹取并取整） */
export function validateAudioRequest(payload: unknown): AudioRequest | null {
  if (!payload || typeof payload !== 'object') return null;
  const { op } = payload as { op?: unknown };
  if (op === 'get') return { op: 'get' };
  if (op === 'toggle-mute') return { op: 'toggle-mute' };
  if (op === 'mute') {
    const muted = (payload as { muted?: unknown }).muted;
    if (typeof muted !== 'boolean') return null;
    return { op: 'mute', muted };
  }
  if (op === 'set') {
    const volume = (payload as { volume?: unknown }).volume;
    if (typeof volume !== 'number' || !Number.isFinite(volume)) return null;
    const muted = (payload as { muted?: unknown }).muted;
    return {
      op: 'set',
      volume: Math.max(0, Math.min(100, Math.round(volume))),
      ...(typeof muted === 'boolean' ? { muted } : {}),
    };
  }
  return null;
}

/** 生成读取 / 设置系统主音量的 PowerShell 脚本（CoreAudio IAudioEndpointVolume） */
export function audioScript(request: AudioRequest): string {
  const csharp = [
    'using System;',
    'using System.Runtime.InteropServices;',
    'namespace FudaoAudio {',
    '  [ComImport]',
    '  [Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")] public class MMDeviceEnumeratorComObject { }',
    '  [ComImport]',
    '  [Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]',
    '  public interface IMMDeviceEnumerator {',
    '    int NotImpl1();',
    '    int GetDefaultAudioEndpoint(int dataFlow, int role, out IMMDevice ppDevice);',
    '  }',
    '  [ComImport]',
    '  [Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]',
    '  public interface IMMDevice {',
    '    int Activate(ref Guid iid, int clsCtx, IntPtr activationParams, [MarshalAs(UnmanagedType.IUnknown)] out object iface);',
    '  }',
    '  [ComImport]',
    '  [Guid("5CDF2C82-841E-4546-9722-0CF74078229A"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]',
    '  public interface IAudioEndpointVolume {',
    '    int f1(); int f2(); int f3();',
    '    int SetMasterVolumeLevel(float levelDb, ref Guid ctx);',
    '    int SetMasterVolumeLevelScalar(float level, ref Guid ctx);',
    '    int GetMasterVolumeLevel(out float levelDb);',
    '    int GetMasterVolumeLevelScalar(out float level);',
    '    int f4(uint ch, float levelDb, ref Guid ctx);',
    '    int f5(uint ch, float level, ref Guid ctx);',
    '    int f6(uint ch, out float levelDb);',
    '    int f7(uint ch, out float level);',
    '    int SetMute([MarshalAs(UnmanagedType.Bool)] bool mute, ref Guid ctx);',
    '    int GetMute([MarshalAs(UnmanagedType.Bool)] out bool mute);',
    '  }',
    '  public static class Api {',
    '    private static IAudioEndpointVolume Get() {',
    '      var e = (IMMDeviceEnumerator)(new MMDeviceEnumeratorComObject());',
    '      IMMDevice dev = null;',
    '      Marshal.ThrowExceptionForHR(e.GetDefaultAudioEndpoint(0, 1, out dev));',
    '      Guid iid = typeof(IAudioEndpointVolume).GUID;',
    '      object o;',
    '      Marshal.ThrowExceptionForHR(dev.Activate(ref iid, 23, IntPtr.Zero, out o));',
    '      return (IAudioEndpointVolume)o;',
    '    }',
    '    public static float GetVolume() { float v; Marshal.ThrowExceptionForHR(Get().GetMasterVolumeLevelScalar(out v)); return v; }',
    '    public static bool GetMute() { bool m; Marshal.ThrowExceptionForHR(Get().GetMute(out m)); return m; }',
    '    public static void SetVolume(float v) { Guid g = Guid.Empty; Marshal.ThrowExceptionForHR(Get().SetMasterVolumeLevelScalar(v, ref g)); }',
    '    public static void SetMute(bool m) { Guid g = Guid.Empty; Marshal.ThrowExceptionForHR(Get().SetMute(m, ref g)); }',
    '  }',
    '}',
  ].join('\n');

  const tail: string[] = ["if (-not ('FudaoAudio.Api' -as [type])) { Add-Type -TypeDefinition $code }"];
  if (request.op === 'get') {
    tail.push('$v = [FudaoAudio.Api]::GetVolume(); $m = [FudaoAudio.Api]::GetMute()');
    tail.push('Write-Output (([math]::Round($v * 100)).ToString() + "," + $m.ToString().ToLower())');
  } else {
    if (request.op === 'set') {
      tail.push(`[FudaoAudio.Api]::SetVolume(${(request.volume / 100).toFixed(4)})`);
      if (request.muted === false) tail.push('[FudaoAudio.Api]::SetMute($false)');
    } else if (request.op === 'mute') {
      tail.push(`[FudaoAudio.Api]::SetMute($${request.muted ? 'true' : 'false'})`);
    } else if (request.op === 'toggle-mute') {
      tail.push('$cur = [FudaoAudio.Api]::GetMute(); [FudaoAudio.Api]::SetMute(-not $cur)');
    }
    tail.push('$v = [FudaoAudio.Api]::GetVolume(); $m = [FudaoAudio.Api]::GetMute()');
    tail.push('Write-Output (([math]::Round($v * 100)).ToString() + "," + $m.ToString().ToLower())');
  }

  return [
    "$code = @'",
    csharp,
    "'@",
    ...tail,
  ].join('\n');
}

/** 校验屏幕亮度请求：op 白名单，level 为 0–100 的有限数值（夹取取整） */
export function validateBrightnessRequest(payload: unknown): BrightnessRequest | null {
  if (!payload || typeof payload !== 'object') return null;
  const { op } = payload as { op?: unknown };
  if (op === 'get') return { op: 'get' };
  if (op === 'set') {
    const level = (payload as { level?: unknown }).level;
    if (typeof level !== 'number' || !Number.isFinite(level)) return null;
    return { op: 'set', level: Math.max(0, Math.min(100, Math.round(level))) };
  }
  return null;
}

/**
 * 生成读取 / 设置屏幕亮度的 PowerShell 脚本。
 * 走 WMI 的 WmiMonitorBrightness / WmiMonitorBrightnessMethods（root\wmi 命名空间），
 * 只作用于内置显示器；桌面机 / 无亮度设备的机器读不到时脚本以非零退出。
 */
export function brightnessScript(request: BrightnessRequest): string {
  if (request.op === 'get') {
    return [
      '$b = Get-CimInstance -Namespace root/wmi -ClassName WmiMonitorBrightness',
      'if (-not $b) { exit 1 }',
      '$m = Get-CimInstance -Namespace root/wmi -ClassName WmiMonitorBrightnessMethods',
      'Write-Output ([math]::Round($b.CurrentBrightness * 100 / $m.MaxBrightness))',
    ].join('\n');
  }
  return [
    '$b = Get-CimInstance -Namespace root/wmi -ClassName WmiMonitorBrightness',
    'if (-not $b) { exit 1 }',
    '$m = Get-CimInstance -Namespace root/wmi -ClassName WmiMonitorBrightnessMethods',
    `$target = [math]::Round(${request.level} * $m.MaxBrightness / 100)`,
    '$m.WmiSetBrightness(1, $target) | Out-Null',
    '$b = Get-CimInstance -Namespace root/wmi -ClassName WmiMonitorBrightness',
    'Write-Output ([math]::Round($b.CurrentBrightness * 100 / $m.MaxBrightness))',
  ].join('\n');
}

/** 校验通知请求：标题必填且限长，正文可空；去掉控制字符，避免系统通知出现换行注入 */
export function validateNotifyRequest(payload: unknown): NotifyRequest | null {
  if (!payload || typeof payload !== 'object') return null;
  const title = (payload as { title?: unknown }).title;
  const body = (payload as { body?: unknown }).body;
  if (typeof title !== 'string') return null;
  const clean = (value: string) => value.replace(/[\u0000-\u001f\u007f]/g, ' ').trim();
  const safeTitle = clean(title).slice(0, 80);
  const safeBody = (typeof body === 'string' ? clean(body) : '').slice(0, 400);
  if (!safeTitle) return null;
  return { title: safeTitle, body: safeBody };
}

/**
 * 读取 Windows 正在播放媒体信息的 PowerShell 脚本（WinRT SMTC）。
 * 输出一行 JSON：{ok, hasSession, title, artist, album, app, status}。
 * 没有会话 / WinRT 不可用时也输出合法 JSON，方便主进程统一解析。
 */
export function mediaInfoScript(): string {
  return [
    "$ErrorActionPreference = 'Stop'",
    // PowerShell 5.1 默认按系统 ANSI 代码页写 stdout，中文歌名会被 Node 按 UTF-8 解码成乱码
    '[Console]::OutputEncoding = [System.Text.Encoding]::UTF8',
    'try {',
    '  Add-Type -AssemblyName System.Runtime.WindowsRuntime',
    '  [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager, Windows.Media.Control, ContentType=WindowsRuntime] | Out-Null',
    "  $ext = [System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' } | Select-Object -First 1",
    '  $op = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager]::RequestAsync()',
    '  $task = $ext.MakeGenericMethod([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager]).Invoke($null, @($op))',
    '  $task.Wait(-1) | Out-Null',
    '  $session = $task.Result.GetCurrentSession()',
    "  if (-not $session) { Write-Output '{\"ok\":true,\"hasSession\":false}'; exit 0 }",
    '  $op2 = $session.TryGetMediaPropertiesAsync()',
    '  $task2 = $ext.MakeGenericMethod([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties]).Invoke($null, @($op2))',
    '  $task2.Wait(-1) | Out-Null',
    '  $p = $task2.Result',
    '  $info = $session.GetPlaybackInfo()',
    '  $tl = $session.GetTimelineProperties()',
    '  $out = @{ ok = $true; hasSession = $true; title = [string]$p.Title; artist = [string]$p.Artist; album = [string]$p.AlbumTitle; app = [string]$session.SourceAppUserModelId; status = [string]$info.PlaybackStatus; positionSec = [int]$tl.Position.TotalSeconds; durationSec = [int]$tl.EndTime.TotalSeconds }',
    '  $out | ConvertTo-Json -Compress',
    '} catch {',
    "  Write-Output '{\"ok\":false}'",
    '}',
  ].join('\n');
}

/**
 * 读取当前媒体会话的专辑封面（SMTC Thumbnail，Base64 JPEG/PNG data URL）。
 * PowerShell 5.1 不能直接把 ComObject 传给 WinRT 接口参数，这里用反射调用
 * AsStreamForRead(IInputStream) 把流接成 .NET Stream，避开 PowerShell 的重载解析。
 */
export function mediaArtScript(): string {
  return [
    "$ErrorActionPreference = 'Stop'",
    '[Console]::OutputEncoding = [System.Text.Encoding]::UTF8',
    'try {',
    '  Add-Type -AssemblyName System.Runtime.WindowsRuntime',
    '  [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager, Windows.Media.Control, ContentType=WindowsRuntime] | Out-Null',
    '  [Windows.Storage.Streams.IInputStream, Windows.Storage.Streams, ContentType=WindowsRuntime] | Out-Null',
    '  [Windows.Storage.Streams.IRandomAccessStream, Windows.Storage.Streams, ContentType=WindowsRuntime] | Out-Null',
    "  $ext = [System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' } | Select-Object -First 1",
    '  function Await($op, $type) { $m = $ext.MakeGenericMethod($type); $t = $m.Invoke($null, @($op)); $t.Wait(4000) | Out-Null; return $t.Result }',
    '  $mgr = Await ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager]::RequestAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager])',
    '  $session = $mgr.GetCurrentSession()',
    "  if (-not $session) { Write-Output '{\"ok\":true,\"art\":null}'; exit 0 }",
    '  $p = Await ($session.TryGetMediaPropertiesAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties])',
    '  $thumb = $p.Thumbnail',
    "  if (-not $thumb) { Write-Output '{\"ok\":true,\"art\":null}'; exit 0 }",
    '  $stream = Await ($thumb.OpenReadAsync()) ([Windows.Storage.Streams.IRandomAccessStreamWithContentType])',
    "  $conv = [System.IO.WindowsRuntimeStreamExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsStreamForRead' -and $_.GetParameters().Count -eq 1 } | Select-Object -First 1",
    '  $net = $conv.Invoke($null, @($stream))',
    '  $ms = New-Object System.IO.MemoryStream',
    '  $net.CopyTo($ms)',
    '  $bytes = $ms.ToArray()',
    "  if ($bytes.Length -le 0 -or $bytes.Length -gt 3000000) { Write-Output '{\"ok\":true,\"art\":null}'; exit 0 }",
    "  $mime = 'image/jpeg'",
    "  if ($bytes.Length -gt 8 -and $bytes[0] -eq 0x89 -and $bytes[1] -eq 0x50) { $mime = 'image/png' }",
    '  $art = "data:$mime;base64," + [Convert]::ToBase64String($bytes)',
    '  $out = @{ ok = $true; art = $art }',
    '  $out | ConvertTo-Json -Compress',
    '} catch {',
    "  Write-Output '{\"ok\":false,\"art\":null}'",
    '}',
  ].join('\n');
}

/** 生成把正在播放的媒体跳到指定秒数的 PowerShell 脚本（SMTC TryChangePlaybackPositionAsync） */
export function mediaSeekScript(seconds: number): string {
  const ticks = Math.round(Math.max(0, seconds) * 10_000_000);
  return [
    "$ErrorActionPreference = 'Stop'",
    'try {',
    '  Add-Type -AssemblyName System.Runtime.WindowsRuntime',
    '  [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager, Windows.Media.Control, ContentType=WindowsRuntime] | Out-Null',
    "  $ext = [System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' } | Select-Object -First 1",
    '  $op = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager]::RequestAsync()',
    '  $task = $ext.MakeGenericMethod([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager]).Invoke($null, @($op))',
    '  $task.Wait(-1) | Out-Null',
    '  $session = $task.Result.GetCurrentSession()',
    "  if (-not $session) { Write-Output 'false'; exit 0 }",
    `  $op2 = $session.TryChangePlaybackPositionAsync([long]${ticks})`,
    '  $task2 = $ext.MakeGenericMethod([bool]).Invoke($null, @($op2))',
    '  $task2.Wait(-1) | Out-Null',
    "  if ($task2.Result) { Write-Output 'true' } else { Write-Output 'false' }",
    '} catch {',
    "  Write-Output 'false'",
    '}',
  ].join('\n');
}

/** 校验系统主题请求：op 白名单，dark 必须是布尔 */
export function validateThemeRequest(payload: unknown): ThemeRequest | null {
  if (!payload || typeof payload !== 'object') return null;
  const { op } = payload as { op?: unknown };
  if (op === 'get') return { op: 'get' };
  if (op === 'set') {
    const dark = (payload as { dark?: unknown }).dark;
    if (typeof dark !== 'boolean') return null;
    return { op: 'set', dark };
  }
  return null;
}

/**
 * 生成读取 / 设置 Windows 应用深浅色主题的 PowerShell 脚本。
 * 通过 HKCU 的 AppsUseLightTheme（应用主题）与 SystemUsesLightTheme（系统主题）实现；
 * 设置后调用 SetThemeAppProperties / 刷新让资源管理器立即生效（尽力而为）。
 */
export function themeScript(request: ThemeRequest): string {
  const read = [
    '$k = Get-ItemProperty -Path "HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Themes\\Personalize" -ErrorAction SilentlyContinue',
    'if (-not $k) { exit 1 }',
    '$dark = ($k.AppsUseLightTheme -eq 0)',
    'Write-Output ($dark.ToString().ToLower())',
  ];
  if (request.op === 'get') return read.join('\n');
  const value = request.dark ? '0' : '1';
  return [
    `$p = "HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Themes\\Personalize"`,
    `Set-ItemProperty -Path $p -Name AppsUseLightTheme -Value ${value} -Type DWord`,
    `Set-ItemProperty -Path $p -Name SystemUsesLightTheme -Value ${value} -Type DWord`,
    ...read,
  ].join('\n');
}
