import { describe, expect, it } from 'vitest';
import { NOTE_COLORS, colorOf, createNote, nextColor, noteLabel } from './model';

describe('notes model', () => {
  it('颜色按顺序循环', () => {
    expect(nextColor('amber')).toBe('blue');
    expect(nextColor('rose')).toBe('amber');
  });

  it('未知颜色回退到琥珀', () => {
    expect(colorOf('nope' as never)).toEqual(colorOf('amber'));
    expect(NOTE_COLORS.every((c) => colorOf(c.key).dot === c.dot)).toBe(true);
  });

  it('标题取第一行前 8 个字，空便签用序号', () => {
    expect(noteLabel(createNote('a', 'amber', '\n  买牛奶\n第二行'), 0)).toBe('买牛奶');
    expect(noteLabel(createNote('b', 'amber', '这是一行很长很长的便签内容'), 1)).toBe('这是一行很长很长…');
    expect(noteLabel(createNote('c', 'amber', '   '), 2)).toBe('便签 3');
  });
});
