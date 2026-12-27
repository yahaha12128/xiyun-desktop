import { describe, expect, it } from 'vitest';
import { evaluateExpression, fuzzyScore } from './search';

describe('fuzzyScore', () => {
  it('完全匹配得分最高，其次前缀、包含、子序列', () => {
    const exact = fuzzyScore('code', 'code');
    const prefix = fuzzyScore('co', 'code');
    const contains = fuzzyScore('od', 'code');
    const subseq = fuzzyScore('cd', 'code');
    expect(exact).toBeGreaterThan(prefix);
    expect(prefix).toBeGreaterThan(contains);
    expect(contains).toBeGreaterThan(subseq);
    expect(subseq).toBeGreaterThan(0);
  });

  it('忽略大小写与空格，不匹配返回 0', () => {
    expect(fuzzyScore('VS CODE', 'Visual Studio Code')).toBeGreaterThan(0);
    expect(fuzzyScore('vscode', 'VS Code')).toBeGreaterThan(0);
    expect(fuzzyScore('zzz', 'Code')).toBe(0);
    expect(fuzzyScore('', 'Code')).toBe(0);
  });
});

describe('evaluateExpression', () => {
  it('四则运算、括号、乘方与中文符号', () => {
    expect(evaluateExpression('1 + 2')).toBe('3');
    expect(evaluateExpression('(3 + 5) * 2')).toBe('16');
    expect(evaluateExpression('2^10')).toBe('1024');
    expect(evaluateExpression('12×12')).toBe('144');
    expect(evaluateExpression('7÷2')).toBe('3.5');
  });

  it('处理浮点误差', () => {
    expect(evaluateExpression('0.1 + 0.2')).toBe('0.3');
  });

  it('非法输入与除零返回 null', () => {
    expect(evaluateExpression('1 / 0')).toBeNull();
    expect(evaluateExpression('sqrt(4)')).toBeNull();
    expect(evaluateExpression('alert(1)')).toBeNull();
    expect(evaluateExpression('1; 2')).toBeNull();
    expect(evaluateExpression('2026')).toBeNull();
    expect(evaluateExpression('abc')).toBeNull();
    expect(evaluateExpression('1 +')).toBeNull();
  });
});
