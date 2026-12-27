import { describe, expect, it } from 'vitest';
import { colorOf, FOLDER_COLOR, fileExt, glyphOf } from './visual';

describe('图标兜底（visual）', () => {
  it('文件按扩展名给类型标签', () => {
    expect(glyphOf('年度预算.xlsx', 'file')).toBe('XLS');
    expect(glyphOf('会议纪要.txt', 'file')).toBe('TXT');
    expect(glyphOf('季度报告.pdf', 'file')).toBe('PDF');
    expect(glyphOf('无扩展名文件', 'file')).toBe('无');
    expect(glyphOf('archive.unknownext', 'file')).toBe('UNK');
  });

  it('同类型文件统一配色，文件夹固定暖金', () => {
    expect(colorOf('a.pdf', 'file')).toBe(colorOf('b.PDF', 'file'));
    expect(colorOf('a.xlsx', 'file')).not.toBe(colorOf('a.pdf', 'file'));
    expect(colorOf('我的文件夹', 'dir')).toBe(FOLDER_COLOR);
    expect(fileExt('a.b.MP4')).toBe('mp4');
  });

  it('快捷方式取首字母或首字', () => {
    expect(glyphOf('chrome', 'shortcut')).toBe('C');
    expect(glyphOf('微信', 'shortcut')).toBe('微');
  });
});
