import { describe, expect, it } from 'vitest';
import { MAX_IMPORTANT, normalizeText, sortTodos, stats, toggleImportant, type TodoItem } from './model';

function todo(id: string, extra: Partial<TodoItem> = {}): TodoItem {
  return { id, text: id, done: false, createdAt: 0, ...extra };
}

describe('normalizeText', () => {
  it('压缩空白并去掉首尾空格', () => {
    expect(normalizeText('  写   周报  ')).toBe('写 周报');
  });
  it('截断超长文本', () => {
    expect(normalizeText('a'.repeat(200)).length).toBe(120);
  });
});

describe('sortTodos', () => {
  it('未完成在前，重要在前，同组保持原顺序', () => {
    const items = [
      todo('a', { done: true }),
      todo('b'),
      todo('c', { important: true }),
      todo('d'),
      todo('e', { done: true, important: true }),
    ];
    // 已完成的组里同样是重要在前：e（已完成且重要）排在 a（已完成）之前
    expect(sortTodos(items).map((i) => i.id)).toEqual(['c', 'b', 'd', 'e', 'a']);
  });
});

describe('toggleImportant', () => {
  it('标记与取消标记', () => {
    const items = [todo('a'), todo('b')];
    const on = toggleImportant(items, 'a');
    expect(on.full).toBe(false);
    expect(on.items.find((i) => i.id === 'a')?.important).toBe(true);
    const off = toggleImportant(on.items, 'a');
    expect(off.items.find((i) => i.id === 'a')?.important).toBe(false);
  });

  it('超过 3 件时拒绝并保持列表不变', () => {
    const items = [todo('a', { important: true }), todo('b', { important: true }), todo('c', { important: true }), todo('d')];
    const result = toggleImportant(items, 'd');
    expect(result.full).toBe(true);
    expect(result.items).toBe(items);
    expect(items.filter((i) => i.important)).toHaveLength(MAX_IMPORTANT);
  });

  it('不存在的 id 不报错', () => {
    const items = [todo('a')];
    expect(toggleImportant(items, 'missing')).toEqual({ items, full: false });
  });
});

describe('stats', () => {
  it('统计总数、完成数与重点数', () => {
    const items = [todo('a', { done: true }), todo('b', { important: true }), todo('c')];
    expect(stats(items)).toEqual({ total: 3, done: 1, important: 1 });
  });
});
