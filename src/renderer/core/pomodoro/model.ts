export type PomodoroMode = 'focus' | 'short' | 'long';

export interface Durations {
  /** 单位：分钟 */
  focus: number;
  short: number;
  long: number;
}

export const MODE_LABEL: Record<PomodoroMode, string> = {
  focus: '专注',
  short: '短休',
  long: '长休',
};

export const DEFAULT_DURATIONS: Durations = { focus: 25, short: 5, long: 15 };

export const DURATION_LIMITS: Record<keyof Durations, { min: number; max: number; step: number }> = {
  focus: { min: 5, max: 90, step: 5 },
  short: { min: 1, max: 30, step: 1 },
  long: { min: 5, max: 60, step: 5 },
};

export function clampMinutes(
  key: keyof Durations,
  value: number,
): number {
  const { min, max } = DURATION_LIMITS[key];
  if (!Number.isFinite(value)) return DEFAULT_DURATIONS[key];
  return Math.max(min, Math.min(max, Math.round(value)));
}

/** 秒数格式化为 mm:ss（超过 99 分钟时保持原样） */
export function formatClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

/** 剩余占比（用于进度环），始终落在 0–1 */
export function progressOf(remaining: number, total: number): number {
  if (!Number.isFinite(total) || total <= 0) return 0;
  return Math.max(0, Math.min(1, remaining / total));
}

/** 每完成 4 个专注进入一次长休 */
export const CYCLE_LENGTH = 4;

/**
 * 一个阶段结束后应切换到哪个阶段。
 * cycleFocus 是包含本次在内的本轮已完成专注数（1..4）：满 4 次进长休，否则短休；休息结束回到专注。
 */
export function nextMode(mode: PomodoroMode, cycleFocus = 1): PomodoroMode {
  if (mode === 'focus') return cycleFocus >= CYCLE_LENGTH ? 'long' : 'short';
  return 'focus';
}
