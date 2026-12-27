export interface TodoItem {
  id: string;
  text: string;
  done: boolean;
  important?: boolean;
  /** 截止时间，datetime-local 字符串（YYYY-MM-DDTHH:mm） */
  due?: string;
  /** 优先级 */
  priority?: 'low' | 'normal' | 'high';
  createdAt: number;
}

/** 「今日三件事」：最多同时标记 3 件重点 */
export const MAX_IMPORTANT = 3;
export const MAX_TEXT = 120;

/** 清洗输入：压缩空白并截断超长文本 */
export function normalizeText(raw: string): string {
  return raw.replace(/\s+/g, ' ').trim().slice(0, MAX_TEXT);
}

/** 未完成在前；重要在前；同组内保持添加顺序 */
export function sortTodos(items: TodoItem[]): TodoItem[] {
  return items
    .map((item, index) => ({ item, index }))
    .sort((a, b) => {
      if (a.item.done !== b.item.done) return a.item.done ? 1 : -1;
      const ai = a.item.important ? 0 : 1;
      const bi = b.item.important ? 0 : 1;
      if (ai !== bi) return ai - bi;
      const rank = (item: TodoItem) => (item.priority === 'high' ? 0 : item.priority === 'low' ? 2 : 1);
      const pr = rank(a.item) - rank(b.item);
      if (pr !== 0) return pr;
      return a.index - b.index;
    })
    .map((entry) => entry.item);
}

/**
 * 切换「今日重点」标记。
 * 已有 3 件重点时再标记第 4 件会被拒绝，返回 full=true 且列表不变。
 */
export function toggleImportant(
  items: TodoItem[],
  id: string,
): { items: TodoItem[]; full: boolean } {
  const target = items.find((item) => item.id === id);
  if (!target) return { items, full: false };
  if (target.important) {
    return {
      items: items.map((item) => (item.id === id ? { ...item, important: false } : item)),
      full: false,
    };
  }
  const count = items.filter((item) => item.important).length;
  if (count >= MAX_IMPORTANT) return { items, full: true };
  return {
    items: items.map((item) => (item.id === id ? { ...item, important: true } : item)),
    full: false,
  };
}

export function stats(items: TodoItem[]): { total: number; done: number; important: number } {
  let done = 0;
  let important = 0;
  for (const item of items) {
    if (item.done) done += 1;
    if (item.important) important += 1;
  }
  return { total: items.length, done, important };
}
