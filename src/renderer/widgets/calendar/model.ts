import { HolidayUtil, Solar } from 'lunar-javascript';

export type RepeatRule = 'daily' | 'weekly';

export interface CalendarEvent {
  id: string;
  /** 本地日期 YYYY-MM-DD */
  date: string;
  /** 可选时间 HH:MM；不填表示全天日程 */
  time?: string;
  title: string;
  /** 可选重复规则：每天 / 每周（从 date 当天开始） */
  repeat?: RepeatRule;
  /** 重复日程里被单独删除的日期（YYYY-MM-DD） */
  skipDates?: string[];
}

/** 农历 / 节气 / 节日 / 法定休班信息 */
export interface LunarInfo {
  /** 农历月日：如「冬月十四」，初一显示为「正月」 */
  text: string;
  /** 日期格里显示的极简标签：节气 > 节日 > 初一「腊月」> 农历日 */
  short: string;
  festival: string;
  jieqi: string;
  /** 法定假期：rest = 放假，work = 调休上班 */
  holiday: 'rest' | 'work' | null;
  holidayName: string;
  /** 农历年干支与生肖，如「丙午年（马）」 */
  yearGanZhi: string;
  zodiac: string;
}

export interface DayCell {
  key: string;
  day: number;
  inMonth: boolean;
  isToday: boolean;
  lunar: LunarInfo;
}

const lunarCache = new Map<string, LunarInfo>();

/** 某一天的农历 / 节气 / 节日 / 法定休班（带缓存，一次月历只算 42 天） */
export function lunarInfo(key: string): LunarInfo {
  const hit = lunarCache.get(key);
  if (hit) return hit;
  const [y, m, d] = key.split('-').map(Number);
  let info: LunarInfo;
  try {
    const solar = Solar.fromYmd(y, m, d);
    const lunar = solar.getLunar();
    const day = lunar.getDay();
    const jieqi = lunar.getJieQi() || '';
    const solarFest = solar.getFestivals();
    const lunarFest = lunar.getFestivals();
    const festival = solarFest[0] ?? lunarFest[0] ?? '';
    const holidayRaw = HolidayUtil.getHoliday(y, m, d);
    const holiday: 'rest' | 'work' | null = holidayRaw ? (holidayRaw.isWork() ? 'work' : 'rest') : null;
    const monthCn = lunar.getMonthInChinese();
    const dayCn = lunar.getDayInChinese();
    const text = day === 1 ? `${monthCn}月` : `${monthCn}月${dayCn}`;
    const short = jieqi || festival || (day === 1 ? `${monthCn}月` : dayCn);
    info = {
      text,
      short,
      festival,
      jieqi,
      holiday,
      holidayName: holidayRaw?.getName() ?? '',
      yearGanZhi: `${lunar.getYearInGanZhi()}年（${lunar.getYearShengXiao()}）`,
      zodiac: lunar.getYearShengXiao(),
    };
  } catch {
    info = {
      text: '',
      short: '',
      festival: '',
      jieqi: '',
      holiday: null,
      holidayName: '',
      yearGanZhi: '',
      zodiac: '',
    };
  }
  lunarCache.set(key, info);
  return info;
}

/** 周一为一周的第一天（中文日历习惯） */
export const WEEKDAYS = ['一', '二', '三', '四', '五', '六', '日'];

/** 一周起始日：1 = 周一，0 = 周日 */
export type WeekStart = 0 | 1;

/** 按起始日排好的星期表头 */
export function weekdaysFrom(weekStart: WeekStart): string[] {
  return weekStart === 0 ? ['日', ...WEEKDAYS.slice(0, 6)] : WEEKDAYS;
}

export function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function dateKey(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

export function parseDateKey(key: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, (m ?? 1) - 1, d ?? 1);
}

/** 生成 6 周 × 7 天的月历矩阵，month 为 0–11；weekStart 默认周一 */
export function monthCells(
  year: number,
  month: number,
  todayKey: string,
  weekStart: WeekStart = 1,
): DayCell[][] {
  const first = new Date(year, month, 1);
  const offset = (first.getDay() - weekStart + 7) % 7;
  const start = new Date(year, month, 1 - offset);
  const weeks: DayCell[][] = [];
  for (let w = 0; w < 6; w += 1) {
    const row: DayCell[] = [];
    for (let d = 0; d < 7; d += 1) {
      const date = new Date(start.getFullYear(), start.getMonth(), start.getDate() + w * 7 + d);
      const key = dateKey(date);
      row.push({
        key,
        day: date.getDate(),
        inMonth: date.getMonth() === month && date.getFullYear() === year,
        isToday: key === todayKey,
        lunar: lunarInfo(key),
      });
    }
    weeks.push(row);
  }
  return weeks;
}

export function shiftMonth(
  year: number,
  month: number,
  delta: number,
): { year: number; month: number } {
  const date = new Date(year, month + delta, 1);
  return { year: date.getFullYear(), month: date.getMonth() };
}

export function formatMonthTitle(year: number, month: number): string {
  return `${year} 年 ${month + 1} 月`;
}

export function formatDayLabel(key: string): string {
  const date = parseDateKey(key);
  const weekday = WEEKDAYS[(date.getDay() + 6) % 7];
  return `${date.getMonth() + 1} 月 ${date.getDate()} 日 · 周${weekday}`;
}

/** 宽松解析时间输入：空、9:00、09:00、0900、9：00 均可 */
export function parseTimeInput(raw: string): { ok: boolean; time?: string } {
  const text = raw.trim().replace(/：/g, ':');
  if (!text) return { ok: true };
  const match = /^(\d{1,2}):?(\d{2})$/.exec(text);
  if (!match) return { ok: false };
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (hour > 23 || minute > 59) return { ok: false };
  return { ok: true, time: `${pad2(hour)}:${pad2(minute)}` };
}

/** 某条日程（含重复规则）是否落在指定日期；date 字符串按 YYYY-MM-DD 可直接比较 */
export function occursOn(event: CalendarEvent, key: string): boolean {
  if (key < event.date) return false;
  if (event.skipDates?.includes(key)) return false;
  if (!event.repeat) return key === event.date;
  if (event.repeat === 'daily') return true;
  return parseDateKey(event.date).getDay() === parseDateKey(key).getDay();
}

/** 某天的日程：按时间排序，无时间的排在最后，同时间保持添加顺序；重复日程按规则展开 */
export function eventsOn(events: CalendarEvent[], key: string): CalendarEvent[] {
  return events
    .map((event, index) => ({ event, index }))
    .filter(({ event }) => occursOn(event, key))
    .sort((a, b) => {
      const ta = a.event.time ?? '99:99';
      const tb = b.event.time ?? '99:99';
      if (ta !== tb) return ta < tb ? -1 : 1;
      return a.index - b.index;
    })
    .map(({ event }) => event);
}
