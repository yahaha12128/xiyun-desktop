/** 模糊匹配得分：完全匹配 > 前缀 > 包含 > 子序列；不匹配返回 0 */
export function fuzzyScore(query: string, text: string): number {
  const q = query.trim().toLowerCase();
  const t = text.toLowerCase();
  if (!q) return 0;
  if (t === q) return 100;
  if (t.startsWith(q)) return 86 - Math.min(10, t.length - q.length);
  const index = t.indexOf(q);
  if (index >= 0) return 64 - Math.min(20, index);
  const qc = q.replace(/\s+/g, '');
  const tc = t.replace(/\s+/g, '');
  if (!qc) return 0;
  let pos = 0;
  let last = -1;
  let gaps = 0;
  for (const ch of qc) {
    const found = tc.indexOf(ch, pos);
    if (found < 0) return 0;
    if (last >= 0) gaps += found - last - 1;
    last = found;
    pos = found + 1;
  }
  return Math.max(8, 40 - gaps * 2);
}

function formatNumber(value: number): string {
  const rounded = Math.round(value * 1e10) / 1e10;
  if (Object.is(rounded, -0)) return '0';
  if (Number.isInteger(rounded) && Math.abs(rounded) < 1e12) return String(rounded);
  return String(Number(rounded.toPrecision(12)));
}

/**
 * 计算器：仅接受数字、四则运算、括号与乘方（^），不含任何标识符，
 * 用受限字符集 + Function 求值，避免执行任意代码。
 */
export function evaluateExpression(input: string): string | null {
  const raw = input
    .trim()
    .replace(/[×✕]/g, '*')
    .replace(/[÷]/g, '/')
    .replace(/[（]/g, '(')
    .replace(/[）]/g, ')')
    .replace(/[－−]/g, '-')
    .replace(/＋/g, '+');
  if (!raw) return null;
  if (!/^[\d\s+\-*/().^]+$/.test(raw)) return null;
  if (!/\d/.test(raw) || !/[+\-*/^]/.test(raw)) return null;
  const normalized = raw.replace(/\^/g, '**');
  try {
    const value: unknown = Function(`"use strict"; return (${normalized});`)();
    if (typeof value !== 'number' || !Number.isFinite(value)) return null;
    return formatNumber(value);
  } catch {
    return null;
  }
}
