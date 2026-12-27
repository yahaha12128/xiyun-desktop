import { describe, expect, it } from 'vitest';
import {
  dateKey,
  eventsOn,
  formatDayLabel,
  lunarInfo,
  monthCells,
  parseTimeInput,
  shiftMonth,
  weekdaysFrom,
  type CalendarEvent,
} from './model';

describe('monthCells', () => {
  it('2026 年 12 月从周一开始，首格为 11 月 30 日，共 42 格', () => {
    const weeks = monthCells(2026, 11, '2026-12-22');
    expect(weeks).toHaveLength(6);
    expect(weeks.every((w) => w.length === 7)).toBe(true);
    expect(weeks[0][0]).toMatchObject({ key: '2026-11-30', inMonth: false, isToday: false });
    expect(weeks[0][1]).toMatchObject({ key: '2026-12-01', inMonth: true, day: 1 });
    const flat = weeks.flat();
    expect(flat.filter((c) => c.inMonth)).toHaveLength(31);
    expect(flat.find((c) => c.isToday)?.key).toBe('2026-12-22');
  });

  it('跨年的 1 月能正确回退到上一年', () => {
    const weeks = monthCells(2026, 0, '2026-01-01');
    expect(weeks[0][0].key).toBe('2025-12-29');
    expect(weeks.flat().find((c) => c.isToday)?.day).toBe(1);
  });

  it('周日开始时首格与表头一起前移', () => {
    const weeks = monthCells(2026, 11, '2026-12-22', 0);
    expect(weeks[0][0]).toMatchObject({ key: '2026-11-29', inMonth: false });
    expect(weeks[0][2]).toMatchObject({ key: '2026-12-01', inMonth: true });
    expect(weeks.flat().find((c) => c.isToday)?.key).toBe('2026-12-22');
    expect(weekdaysFrom(0)).toEqual(['日', '一', '二', '三', '四', '五', '六']);
    expect(weekdaysFrom(1)).toEqual(['一', '二', '三', '四', '五', '六', '日']);
  });
});

describe('shiftMonth', () => {
  it('跨年增减月份', () => {
    expect(shiftMonth(2026, 11, 1)).toEqual({ year: 2027, month: 0 });
    expect(shiftMonth(2026, 0, -1)).toEqual({ year: 2025, month: 11 });
  });
});

describe('parseTimeInput', () => {
  it('接受宽松格式并规范化', () => {
    expect(parseTimeInput('')).toEqual({ ok: true });
    expect(parseTimeInput('9:00')).toEqual({ ok: true, time: '09:00' });
    expect(parseTimeInput('0930')).toEqual({ ok: true, time: '09:30' });
    expect(parseTimeInput('9：05')).toEqual({ ok: true, time: '09:05' });
  });
  it('拒绝非法时间', () => {
    expect(parseTimeInput('24:00').ok).toBe(false);
    expect(parseTimeInput('12:60').ok).toBe(false);
    expect(parseTimeInput('abc').ok).toBe(false);
  });
});

describe('eventsOn', () => {
  const events: CalendarEvent[] = [
    { id: '1', date: '2026-12-22', title: '无时间' },
    { id: '2', date: '2026-12-22', time: '14:00', title: '下午' },
    { id: '3', date: '2026-12-22', time: '09:00', title: '上午' },
    { id: '4', date: '2026-12-23', time: '10:00', title: '别的日子' },
    { id: '5', date: '2026-12-22', time: '09:00', title: '同时间后者' },
  ];
  it('按时间排序，无时间排最后，同时间保持顺序', () => {
    expect(eventsOn(events, '2026-12-22').map((e) => e.id)).toEqual(['3', '5', '2', '1']);
  });
});

describe('格式化', () => {
  it('日期键与中文标签', () => {
    expect(dateKey(new Date(2026, 11, 22))).toBe('2026-12-22');
    expect(formatDayLabel('2026-12-22')).toBe('12 月 22 日 · 周二');
  });
});

describe('农历 / 节气 / 节假日', () => {
  it('春节与调休上班日', () => {
    const spring = lunarInfo('2026-02-17');
    expect(spring.festival).toBe('春节');
    expect(spring.text).toBe('正月');
    expect(spring.short).toBe('春节');
    expect(spring.holiday).toBe('rest');
    expect(spring.holidayName).toBe('春节');
    expect(spring.yearGanZhi).toContain('丙午');

    const workday = lunarInfo('2026-02-14');
    expect(workday.holiday).toBe('work');
  });

  it('节气与国庆假期', () => {
    const winter = lunarInfo('2026-12-22');
    expect(winter.jieqi).toBe('冬至');
    expect(winter.short).toBe('冬至');
    expect(winter.text).toBe('冬月十四');

    const national = lunarInfo('2026-10-01');
    expect(national.festival).toBe('国庆节');
    expect(national.holiday).toBe('rest');
  });

  it('重复日程按每天 / 每周规则出现在对应日期，全天日程照常排序', () => {
    const daily = { id: 'd1', date: '2026-12-22', time: '09:00', title: '站会', repeat: 'daily' as const };
    const weekly = { id: 'w1', date: '2026-12-15', time: '10:00', title: '周会', repeat: 'weekly' as const };
    const allDay = { id: 'a1', date: '2026-12-23', title: '休假' };
    expect(eventsOn([daily, weekly, allDay], '2026-12-22').map((e) => e.id)).toEqual(['d1', 'w1']);
    expect(eventsOn([daily, weekly, allDay], '2026-12-23').map((e) => e.id)).toEqual(['d1', 'a1']);
    expect(eventsOn([daily, weekly, allDay], '2026-12-24').map((e) => e.id)).toEqual(['d1']);
    expect(eventsOn([daily, weekly, allDay], '2026-12-29').map((e) => e.id)).toEqual(['d1', 'w1']);
    expect(eventsOn([daily], '2026-12-01')).toEqual([]);
  });

  it('月历每一格都带农历信息', () => {
    const weeks = monthCells(2026, 1, '2026-02-17');
    const flat = weeks.flat();
    const spring = flat.find((cell) => cell.key === '2026-02-17');
    expect(spring?.lunar.festival).toBe('春节');
    expect(flat.every((cell) => typeof cell.lunar.short === 'string')).toBe(true);
  });
});
