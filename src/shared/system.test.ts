import { describe, expect, it } from 'vitest';
import {
  MEDIA_VK,
  allowedExternalUrl,
  audioScript,
  brightnessScript,
  mediaInfoScript,
  mediaKeyScript,
  themeScript,
  validateAudioRequest,
  validateBrightnessRequest,
  validateNotifyRequest,
  validateSystemAction,
  validateThemeRequest,
} from './system';

describe('validateSystemAction', () => {
  it('接受白名单内的系统动作', () => {
    expect(validateSystemAction({ action: 'lock' })).toEqual({ action: 'lock' });
    expect(validateSystemAction({ action: 'sleep' })).toEqual({ action: 'sleep' });
    expect(validateSystemAction({ action: 'shutdown' })).toEqual({ action: 'shutdown' });
    expect(validateSystemAction({ action: 'restart' })).toEqual({ action: 'restart' });
    expect(validateSystemAction({ action: 'recycle' })).toEqual({ action: 'recycle' });
    expect(validateSystemAction({ action: 'taskmgr' })).toEqual({ action: 'taskmgr' });
    expect(validateSystemAction({ action: 'settings' })).toEqual({ action: 'settings' });
    expect(validateSystemAction({ action: 'media', key: 'playpause' })).toEqual({
      action: 'media',
      key: 'playpause',
    });
  });

  it('拒绝未知动作、缺失参数和非法媒体键', () => {
    expect(validateSystemAction(null)).toBeNull();
    expect(validateSystemAction('lock')).toBeNull();
    expect(validateSystemAction({ action: 'nope' })).toBeNull();
    expect(validateSystemAction({ action: 'media' })).toBeNull();
    expect(validateSystemAction({ action: 'media', key: 'lock' })).toBeNull();
    expect(validateSystemAction({ action: 'lock', extra: 'x' })).toEqual({ action: 'lock' });
  });

  it('媒体键仅包含 6 个白名单键并带正确虚拟键码', () => {
    expect(Object.keys(MEDIA_VK).sort()).toEqual(
      ['mute', 'next', 'playpause', 'prev', 'voldown', 'volup'].sort(),
    );
    expect(MEDIA_VK.mute).toBe(0xad);
    expect(MEDIA_VK.playpause).toBe(0xb3);
  });
});

describe('mediaKeyScript', () => {
  it('脚本包含按下与抬起两次 keybd_event，虚拟键码正确', () => {
    const script = mediaKeyScript('next');
    expect(script).toContain('Add-Type -TypeDefinition $sig');
    expect(script).toContain('keybd_event(176, 0, 0, [UIntPtr]::Zero)');
    expect(script).toContain('keybd_event(176, 0, 2, [UIntPtr]::Zero)');
  });
});

describe('validateAudioRequest', () => {
  it('接受白名单内的音量请求', () => {
    expect(validateAudioRequest({ op: 'get' })).toEqual({ op: 'get' });
    expect(validateAudioRequest({ op: 'toggle-mute' })).toEqual({ op: 'toggle-mute' });
    expect(validateAudioRequest({ op: 'mute', muted: true })).toEqual({ op: 'mute', muted: true });
    expect(validateAudioRequest({ op: 'set', volume: 55 })).toEqual({ op: 'set', volume: 55 });
  });

  it('音量会夹取到 0–100 并取整', () => {
    expect(validateAudioRequest({ op: 'set', volume: 150 })).toEqual({ op: 'set', volume: 100 });
    expect(validateAudioRequest({ op: 'set', volume: -5 })).toEqual({ op: 'set', volume: 0 });
    expect(validateAudioRequest({ op: 'set', volume: 42.6 })).toEqual({ op: 'set', volume: 43 });
  });

  it('拒绝非法请求', () => {
    expect(validateAudioRequest(null)).toBeNull();
    expect(validateAudioRequest('get')).toBeNull();
    expect(validateAudioRequest({ op: 'nope' })).toBeNull();
    expect(validateAudioRequest({ op: 'set' })).toBeNull();
    expect(validateAudioRequest({ op: 'set', volume: '50' })).toBeNull();
    expect(validateAudioRequest({ op: 'set', volume: Number.NaN })).toBeNull();
    expect(validateAudioRequest({ op: 'mute', muted: 'yes' })).toBeNull();
  });
});

describe('audioScript', () => {
  it('读取脚本包含 CoreAudio 接口与输出格式', () => {
    const script = audioScript({ op: 'get' });
    expect(script).toContain('using System.Runtime.InteropServices;');
    expect(script).toContain('IAudioEndpointVolume');
    expect(script).toContain('[FudaoAudio.Api]::GetVolume()');
    expect(script).toContain('[FudaoAudio.Api]::GetMute()');
    expect(script).not.toContain('[FudaoAudio.Api]::SetVolume');
  });

  it('设置音量 / 静音 / 翻转静音生成对应调用', () => {
    expect(audioScript({ op: 'set', volume: 80 })).toContain('[FudaoAudio.Api]::SetVolume(0.8000)');
    expect(audioScript({ op: 'mute', muted: true })).toContain('[FudaoAudio.Api]::SetMute($true)');
    expect(audioScript({ op: 'mute', muted: false })).toContain('[FudaoAudio.Api]::SetMute($false)');
    expect(audioScript({ op: 'toggle-mute' })).toContain('[FudaoAudio.Api]::SetMute(-not $cur)');
  });

  it('输出格式不包含括号与点号之间的空格（否则 PowerShell parse error）', () => {
    // 曾经写成 `([math]::Round($v * 100)) .ToString()`，`)` 和 `.` 之间的空格会让脚本语法错误，
    // 导致音量永远读不到 / 设不进去。这里断言生成脚本里不会出现这种断裂写法。
    const get = audioScript({ op: 'get' });
    const set = audioScript({ op: 'set', volume: 42 });
    for (const script of [get, set]) {
      // 只禁止「右括号 + 空格 + .ToString()」的坏写法（`) .`），合法的 `).` 不受影响
      expect(script).not.toMatch(/\)\s+\.ToString\(\)/);
      expect(script).toContain('([math]::Round($v * 100)).ToString()');
    }
  });
});

describe('allowedExternalUrl', () => {
  it('只放行 http/https', () => {
    expect(allowedExternalUrl('https://www.bing.com/search?q=test')).toBe(
      'https://www.bing.com/search?q=test',
    );
    expect(allowedExternalUrl('http://example.com/a')).toBe('http://example.com/a');
    expect(allowedExternalUrl('javascript:alert(1)')).toBeNull();
    expect(allowedExternalUrl('file:///C:/Windows/system32')).toBeNull();
    expect(allowedExternalUrl('ms-settings:')).toBeNull();
    expect(allowedExternalUrl('not a url')).toBeNull();
    expect(allowedExternalUrl('https://example.com/' + 'a'.repeat(2100))).toBeNull();
    expect(allowedExternalUrl(123)).toBeNull();
  });
});

describe('validateBrightnessRequest', () => {
  it('接受白名单内的亮度请求并夹取到 0–100', () => {
    expect(validateBrightnessRequest({ op: 'get' })).toEqual({ op: 'get' });
    expect(validateBrightnessRequest({ op: 'set', level: 55 })).toEqual({ op: 'set', level: 55 });
    expect(validateBrightnessRequest({ op: 'set', level: 150 })).toEqual({ op: 'set', level: 100 });
    expect(validateBrightnessRequest({ op: 'set', level: -5 })).toEqual({ op: 'set', level: 0 });
  });

  it('拒绝非法请求', () => {
    expect(validateBrightnessRequest(null)).toBeNull();
    expect(validateBrightnessRequest({ op: 'nope' })).toBeNull();
    expect(validateBrightnessRequest({ op: 'set' })).toBeNull();
    expect(validateBrightnessRequest({ op: 'set', level: '50' })).toBeNull();
    expect(validateBrightnessRequest({ op: 'set', level: Number.NaN })).toBeNull();
  });
});

describe('brightnessScript', () => {
  it('读取与设置脚本走 WmiMonitorBrightness', () => {
    const get = brightnessScript({ op: 'get' });
    expect(get).toContain('WmiMonitorBrightness');
    expect(get).toContain('CurrentBrightness');
    const set = brightnessScript({ op: 'set', level: 42 });
    expect(set).toContain('WmiSetBrightness');
    expect(set).toContain('42');
  });
});

describe('validateThemeRequest', () => {
  it('接受白名单内的主题请求', () => {
    expect(validateThemeRequest({ op: 'get' })).toEqual({ op: 'get' });
    expect(validateThemeRequest({ op: 'set', dark: true })).toEqual({ op: 'set', dark: true });
    expect(validateThemeRequest({ op: 'set', dark: false })).toEqual({ op: 'set', dark: false });
  });

  it('拒绝非法请求', () => {
    expect(validateThemeRequest(null)).toBeNull();
    expect(validateThemeRequest({ op: 'nope' })).toBeNull();
    expect(validateThemeRequest({ op: 'set' })).toBeNull();
    expect(validateThemeRequest({ op: 'set', dark: 'yes' })).toBeNull();
  });
});

describe('themeScript', () => {
  it('读取脚本读取 AppsUseLightTheme 并输出 dark', () => {
    const get = themeScript({ op: 'get' });
    expect(get).toContain('AppsUseLightTheme');
    expect(get).toContain('$dark');
  });

  it('设置脚本写入 AppsUseLightTheme 与 SystemUsesLightTheme', () => {
    const setDark = themeScript({ op: 'set', dark: true });
    expect(setDark).toContain('AppsUseLightTheme');
    expect(setDark).toContain('SystemUsesLightTheme');
    expect(setDark).toContain('Value 0');
    const setLight = themeScript({ op: 'set', dark: false });
    expect(setLight).toContain('Value 1');
  });
});

describe('通知与媒体信息', () => {
  it('校验通知：标题必填、去控制字符并按长度截断，正文可空', () => {
    expect(validateNotifyRequest({ title: ' 日程提醒 ', body: '评审\n20:00' })).toEqual({
      title: '日程提醒',
      body: '评审 20:00',
    });
    expect(validateNotifyRequest({ title: 'x', body: 123 })).toEqual({ title: 'x', body: '' });
    expect(validateNotifyRequest({ title: '   ' })).toBeNull();
    expect(validateNotifyRequest({ title: 1 })).toBeNull();
    expect(validateNotifyRequest(null)).toBeNull();
    const long = validateNotifyRequest({ title: 'a'.repeat(120), body: 'b'.repeat(500) });
    expect(long?.title).toHaveLength(80);
    expect(long?.body).toHaveLength(400);
  });

  it('媒体信息脚本走 WinRT SMTC，输出 JSON 且包含无会话兜底', () => {
    const script = mediaInfoScript();
    expect(script).toContain('GlobalSystemMediaTransportControlsSessionManager');
    expect(script).toContain('TryGetMediaPropertiesAsync');
    expect(script).toContain('hasSession');
    expect(script).toContain('ConvertTo-Json');
    expect(script).toContain('System.Runtime.WindowsRuntime');
  });
});
