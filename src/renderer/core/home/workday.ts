/**
 * 工作时段计算（「此刻」的上班 / 午休 / 下班进度）：
 * 默认 09:00–12:00、13:30–18:00，可在设置里修改；
 * 进度条把上午段与下午段分开显示，中间午休留空。纯函数，便于单测与复用。
 */
export interface WorkSchedule {
  /** 上午上班 HH:MM */
  start: string;
  /** 中午下班 HH:MM */
  lunchStart: string;
  /** 下午上班 HH:MM */
  lunchEnd: string;
  /** 晚上下班 HH:MM */
  end: string;
}

export const DEFAULT_WORK_SCHEDULE: WorkSchedule = {
  start: '09:00',
  lunchStart: '12:00',
  lunchEnd: '13:30',
  end: '18:00',
};

export type WorkdayPhase = 'before' | 'working' | 'lunch' | 'off' | 'rest';

export interface WorkSegment {
  key: 'am' | 'pm';
  /** 该段占全天跨度（上班到下班）的比例 0–1 */
  width: number;
  /** 该段已完成比例 0–1 */
  fill: number;
}

export interface WorkdayState {
  phase: WorkdayPhase;
  label: string;
  /** 全天工作进度 0–100（只算上午 + 下午，不含午休） */
  pct: number;
  /** 是否显示进度条（周末不显示） */
  bar: boolean;
  /** 上一行右下的起止时间文案，如 09:00–12:00 · 13:30–18:00 */
  rangeLabel: string;
  segments: WorkSegment[];
  /** 午休占全天跨度的比例 0–1 */
  lunchWidth: number;
  schedule: WorkSchedule;
}

/** 解析 HH:MM 为分钟数；非法返回 null */
export function parseHm(value: string): number | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (h > 23 || m > 59) return null;
  return h * 60 + m;
}

export function formatHm(minutes: number): string {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, Math.round(minutes)));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/** 校验并补全 4 个时间；任何一段顺序不合法就整套回退默认，避免出现负数进度 */
export function normalizeSchedule(input?: Partial<WorkSchedule>): WorkSchedule {
  const merged: WorkSchedule = { ...DEFAULT_WORK_SCHEDULE, ...(input ?? {}) };
  const start = parseHm(merged.start);
  const lunchStart = parseHm(merged.lunchStart);
  const lunchEnd = parseHm(merged.lunchEnd);
  const end = parseHm(merged.end);
  if (start === null || lunchStart === null || lunchEnd === null || end === null) {
    return { ...DEFAULT_WORK_SCHEDULE };
  }
  if (!(start < lunchStart && lunchStart <= lunchEnd && lunchEnd < end)) {
    return { ...DEFAULT_WORK_SCHEDULE };
  }
  return {
    start: formatHm(start),
    lunchStart: formatHm(lunchStart),
    lunchEnd: formatHm(lunchEnd),
    end: formatHm(end),
  };
}

function duration(minutes: number): string {
  const total = Math.max(0, Math.round(minutes));
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (h > 0 && m > 0) return `${h} 小时 ${m} 分`;
  if (h > 0) return `${h} 小时`;
  return `${m} 分钟`;
}

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

export function workdayState(now: Date, scheduleInput?: Partial<WorkSchedule>): WorkdayState {
  const schedule = normalizeSchedule(scheduleInput);
  const start = parseHm(schedule.start) as number;
  const lunchStart = parseHm(schedule.lunchStart) as number;
  const lunchEnd = parseHm(schedule.lunchEnd) as number;
  const end = parseHm(schedule.end) as number;
  const totalSpan = Math.max(1, end - start);
  const amDur = Math.max(1, lunchStart - start);
  const pmDur = Math.max(1, end - lunchEnd);
  const lunchDur = Math.max(0, lunchEnd - lunchStart);
  const workDur = amDur + pmDur;

  const rangeLabel = `${schedule.start}–${schedule.lunchStart} · ${schedule.lunchEnd}–${schedule.end}`;

  const day = now.getDay();
  const minutes = now.getHours() * 60 + now.getMinutes();

  const amFill = clamp01((Math.min(minutes, lunchStart) - start) / amDur);
  const pmFill = clamp01((Math.min(minutes, end) - lunchEnd) / pmDur);
  const pct = Math.round(((amFill * amDur + pmFill * pmDur) / workDur) * 100);
  const segments: WorkSegment[] = [
    { key: 'am', width: amDur / totalSpan, fill: amFill },
    { key: 'pm', width: pmDur / totalSpan, fill: pmFill },
  ];
  const lunchWidth = lunchDur / totalSpan;
  const base = { rangeLabel, segments, lunchWidth, schedule };

  if (day === 0 || day === 6) {
    return { ...base, phase: 'rest', label: '周末 · 好好休息', pct: 0, bar: false };
  }
  if (minutes < start) {
    return { ...base, phase: 'before', label: `距上班 ${duration(start - minutes)}`, pct: 0, bar: true };
  }
  if (minutes < lunchStart) {
    return {
      ...base,
      phase: 'working',
      label: `距午休还有 ${duration(lunchStart - minutes)}`,
      pct,
      bar: true,
    };
  }
  if (minutes < lunchEnd) {
    return {
      ...base,
      phase: 'lunch',
      label: `午休中 · 距下午上班 ${duration(lunchEnd - minutes)}`,
      pct,
      bar: true,
    };
  }
  if (minutes < end) {
    return {
      ...base,
      phase: 'working',
      label: `距下班还有 ${duration(end - minutes)}`,
      pct,
      bar: true,
    };
  }
  return { ...base, phase: 'off', label: '已下班 · 好好休息', pct: 100, bar: true };
}
