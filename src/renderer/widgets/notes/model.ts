export type NoteColor = 'amber' | 'blue' | 'green' | 'rose';

export interface Note {
  id: string;
  text: string;
  color: NoteColor;
  updatedAt: number;
}

/**
 * 便签统一使用同一种纸面材质，这里的颜色只作为「当前便签」的强调色：
 * 顶部细线、当前页签、切换颜色按钮共用同一组低饱和暖色，避免四张便签各自撞色。
 */
export const NOTE_COLORS: Array<{ key: NoteColor; label: string; tint: string; dot: string }> = [
  { key: 'amber', label: '暖沙', tint: 'rgba(214, 160, 92, 0.12)', dot: '#d6a05c' },
  { key: 'blue', label: '雾蓝', tint: 'rgba(109, 155, 230, 0.12)', dot: '#6d9be6' },
  { key: 'green', label: '苔绿', tint: 'rgba(98, 181, 141, 0.12)', dot: '#62b58d' },
  { key: 'rose', label: '藕粉', tint: 'rgba(222, 127, 156, 0.12)', dot: '#de7f9c' },
];

export const NOTE_TINTS: Record<NoteColor, { tint: string; dot: string }> = NOTE_COLORS.reduce(
  (acc, item) => {
    acc[item.key] = { tint: item.tint, dot: item.dot };
    return acc;
  },
  {} as Record<NoteColor, { tint: string; dot: string }>,
);

export function colorOf(color: NoteColor): { tint: string; dot: string } {
  return NOTE_TINTS[color] ?? NOTE_TINTS.amber;
}

export function nextColor(color: NoteColor): NoteColor {
  const index = NOTE_COLORS.findIndex((item) => item.key === color);
  return NOTE_COLORS[(index + 1) % NOTE_COLORS.length].key;
}

export function createNote(id: string, color: NoteColor = 'amber', text = ''): Note {
  return { id, text, color, updatedAt: Date.now() };
}

/** 便签标题（用于悬停提示与色点 aria-label）：取第一行前 8 个字 */
export function noteLabel(note: Note, index: number): string {
  const firstLine = note.text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .find((line) => line.length > 0);
  if (!firstLine) return `便签 ${index + 1}`;
  return firstLine.length > 8 ? `${firstLine.slice(0, 8)}…` : firstLine;
}
