import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { parseLnkBuffer, parseLnkFile, parseUrlFile, shortcutIconSource } from './lnk';

const FLAG_LINK_INFO = 0x02;
const FLAG_RELATIVE_PATH = 0x08;
const FLAG_ICON_LOCATION = 0x40;

function ansiZ(value: string): Buffer {
  return Buffer.from(value + '\0', 'latin1');
}

/** StringData 条目：CountCharacters（不含结尾空字符）+ UTF-16 文本 + 2 字节空字符 */
function utf16Z(value: string): Buffer {
  const count = Buffer.alloc(2);
  count.writeUInt16LE(value.length, 0);
  return Buffer.concat([count, Buffer.from(value + '\0', 'utf16le')]);
}

interface LnkParts {
  flags: number;
  base?: string;
  suffix?: string;
  relative?: string;
  icon?: string;
}

/** 组装一个最小可解析的 ShellLink：头 + LinkInfo + StringData */
function buildLnk(parts: LnkParts): Buffer {
  const header = Buffer.alloc(0x4c);
  header.writeUInt32LE(0x4c, 0);
  header.writeUInt32LE(parts.flags, 0x14);

  const chunks: Buffer[] = [header];
  if (parts.flags & FLAG_LINK_INFO) {
    const base = ansiZ(parts.base ?? '');
    const suffix = ansiZ(parts.suffix ?? '');
    const headerSize = 28;
    const localBaseOff = headerSize;
    const suffixOff = headerSize + base.length;
    const info = Buffer.alloc(headerSize);
    info.writeUInt32LE(headerSize + base.length + suffix.length, 0);
    info.writeUInt32LE(headerSize, 4);
    info.writeUInt32LE(0x1c, 8);
    info.writeUInt32LE(0, 12);
    info.writeUInt32LE(localBaseOff, 16);
    info.writeUInt32LE(0, 20);
    info.writeUInt32LE(suffixOff, 24);
    chunks.push(info, base, suffix);
  }
  if (parts.flags & FLAG_RELATIVE_PATH) chunks.push(utf16Z(parts.relative ?? ''));
  if (parts.flags & FLAG_ICON_LOCATION) chunks.push(utf16Z(parts.icon ?? ''));
  return Buffer.concat(chunks);
}

describe('lnk 解析', () => {
  it('从 LinkInfo 读出本地目标路径', () => {
    const buf = buildLnk({ flags: FLAG_LINK_INFO, base: 'C:\\Tools\\app.exe' });
    expect(parseLnkBuffer(buf)).toEqual({ target: 'C:\\Tools\\app.exe', icon: null });
  });

  it('拼接 CommonPathSuffix 并去掉 IconLocation 的图标序号', () => {
    const buf = buildLnk({
      flags: FLAG_LINK_INFO | FLAG_ICON_LOCATION,
      base: 'D:\\apps\\',
      suffix: 'player\\player.exe',
      icon: 'D:\\apps\\player\\icons.exe,0',
    });
    expect(parseLnkBuffer(buf)).toEqual({
      target: 'D:\\apps\\player\\player.exe',
      icon: 'D:\\apps\\player\\icons.exe',
    });
  });

  it('展开目标与图标里的环境变量', () => {
    process.env.FUDAO_LNK_TEST_ROOT = 'E:\\EnvRoot';
    try {
      const buf = buildLnk({
        flags: FLAG_LINK_INFO | FLAG_ICON_LOCATION,
        base: '%FUDAO_LNK_TEST_ROOT%\\bin\\tool.exe',
        icon: '%FUDAO_LNK_TEST_ROOT%\\bin\\tool.exe,-101',
      });
      expect(parseLnkBuffer(buf)).toEqual({
        target: 'E:\\EnvRoot\\bin\\tool.exe',
        icon: 'E:\\EnvRoot\\bin\\tool.exe',
      });
    } finally {
      delete process.env.FUDAO_LNK_TEST_ROOT;
    }
  });

  it('没有 LinkInfo 时按快捷方式所在目录解析相对路径', () => {
    const buf = buildLnk({ flags: FLAG_RELATIVE_PATH, relative: '..\\tools\\run.exe' });
    const baseDir = path.join(os.tmpdir(), 'desk');
    expect(parseLnkBuffer(buf, baseDir)?.target).toBe(path.resolve(baseDir, '..\\tools\\run.exe'));
    expect(parseLnkBuffer(buf)?.target).toBeNull();
  });

  it('非 .lnk 内容或截断数据返回 null', () => {
    expect(parseLnkBuffer(Buffer.from('not a shortcut'))).toBeNull();
    const full = buildLnk({ flags: FLAG_LINK_INFO, base: 'C:\\Tools\\app.exe' });
    expect(parseLnkBuffer(full.subarray(0, 0x30))).toBeNull();
  });
});

describe('快捷方式图标来源', () => {
  it('自定义图标存在时优先用它，缺失时退回目标程序，都不存在则用快捷方式自身', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fudao-lnk-'));
    try {
      const target = path.join(dir, 'target.exe');
      const iconFile = path.join(dir, 'icons.exe');
      const lnk = path.join(dir, 'demo.lnk');
      fs.writeFileSync(target, '');
      fs.writeFileSync(iconFile, '');
      fs.writeFileSync(lnk, buildLnk({ flags: FLAG_LINK_INFO | FLAG_ICON_LOCATION, base: target, icon: iconFile }));
      expect(parseLnkFile(lnk)?.target).toBe(target);
      expect(shortcutIconSource(lnk)).toBe(iconFile);

      fs.rmSync(iconFile);
      expect(shortcutIconSource(lnk)).toBe(target);

      fs.rmSync(target);
      expect(shortcutIconSource(lnk)).toBe(lnk);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('普通文件原样返回', () => {
    expect(shortcutIconSource('C:\\Windows\\System32\\notepad.exe')).toBe('C:\\Windows\\System32\\notepad.exe');
  });

  it('.url 快捷方式解析 IconFile 并优先用它取图标', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fudao-url-'));
    try {
      const icon = path.join(dir, 'site.ico');
      const url = path.join(dir, '官网.url');
      fs.writeFileSync(icon, '');
      fs.writeFileSync(
        url,
        `[InternetShortcut]\r\nURL=https://example.com/\r\nIconFile="${icon}"\r\nIconIndex=0\r\n`,
        'utf8',
      );
      const info = parseUrlFile(url);
      expect(info?.url).toBe('https://example.com/');
      expect(info?.icon).toBe(icon);
      expect(shortcutIconSource(url)).toBe(icon);

      // 图标缺失时退回 .url 自身
      fs.rmSync(icon);
      expect(shortcutIconSource(url)).toBe(url);

      // UTF-16 LE（带 BOM）写法的 .url 也能读
      const url16 = path.join(dir, 'wide.url');
      const text = `[InternetShortcut]\r\nURL=https://example.org/\r\nIconFile=${icon}\r\n`;
      fs.writeFileSync(url16, Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(text, 'utf16le')]));
      expect(parseUrlFile(url16)?.url).toBe('https://example.org/');
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
