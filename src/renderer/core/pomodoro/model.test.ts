import { describe, expect, it } from 'vitest';
import {
  DEFAULT_DURATIONS,
  clampMinutes,
  formatClock,
  nextMode,
  progressOf,
} from './model';

describe('formatClock', () => {
  it('补零并处理负数', () => {
    expect(formatClock(1500)).toBe('25:00');
    expect(formatClock(59)).toBe('00:59');
    expect(formatClock(0)).toBe('00:00');
    expect(formatClock(-5)).toBe('00:00');
  });
});

describe('progressOf', () => {
  it('限制在 0 到 1', () => {
    expect(progressOf(1500, 1500)).toBe(1);
    expect(progressOf(750, 1500)).toBe(0.5);
    expect(progressOf(0, 1500)).toBe(0);
    expect(progressOf(10, 0)).toBe(0);
    expect(progressOf(2000, 1500)).toBe(1);
  });
});

describe('nextMode', () => {
  it('专注后短休，休息后回到专注', () => {
    expect(nextMode('focus')).toBe('short');
    expect(nextMode('focus', 1)).toBe('short');
    expect(nextMode('short', 1)).toBe('focus');
    expect(nextMode('long', 4)).toBe('focus');
  });

  it('每完成 4 个专注后进入长休', () => {
    expect(nextMode('focus', 3)).toBe('short');
    expect(nextMode('focus', 4)).toBe('long');
  });
});

describe('clampMinutes', () => {
  it('按范围取整，非法值回退默认', () => {
    expect(clampMinutes('focus', 100)).toBe(90);
    expect(clampMinutes('focus', 1)).toBe(5);
    expect(clampMinutes('short', 3.4)).toBe(3);
    expect(clampMinutes('long', Number.NaN)).toBe(DEFAULT_DURATIONS.long);
  });
});
