import { describe, expect, it } from 'vitest';
import { eventTimestamp, upcomingReminders } from './reminders';
import type { CalendarEvent } from '@/widgets/calendar/model';

const event = (overrides: Partial<CalendarEvent> = {}): CalendarEvent => ({
  id: 'ev_1',
  date: '2026-12-22',
  time: '20:00',
  title: '产品评审',
  ...overrides,
});

describe('日程提醒调度', () => {
  it('解析本地日期 + 时间', () => {
    const at = eventTimestamp('2026-12-22', '20:00');
    expect(at).toBe(new Date(2026, 11, 22, 20, 0, 0, 0).getTime());
    expect(eventTimestamp('2026-12-22')).toBeNull();
    expect(eventTimestamp('2026-12-22', '25:00')).toBeNull();
    expect(eventTimestamp('2026-12-22', '12:60')).toBeNull();
    expect(eventTimestamp('bad', '10:00')).toBeNull();
  });

  it('带时间日程提前 10 分钟与到点各一条，并按时间排序', () => {
    const now = new Date(2026, 11, 22, 19, 30, 0, 0).getTime();
    const list = upcomingReminders([event()], now);
    expect(list.map((item) => item.leadMinutes)).toEqual([10, 0]);
    expect(list.map((item) => item.key)).toEqual(['ev_1:2026-12-22:10', 'ev_1:2026-12-22:0']);
    expect(list[0].fireAt).toBe(new Date(2026, 11, 22, 19, 50, 0, 0).getTime());
    expect(list[0].body).toContain('产品评审');
    expect(list[0].body).toContain('还有 10 分钟');
    expect(list[1].fireAt).toBe(new Date(2026, 11, 22, 20, 0, 0, 0).getTime());
  });

  it('全天日程在当天 09:00 只提醒一次', () => {
    const now = new Date(2026, 11, 22, 8, 30, 0, 0).getTime();
    const list = upcomingReminders([event({ time: undefined })], now);
    expect(list).toHaveLength(1);
    expect(list[0].fireAt).toBe(new Date(2026, 11, 22, 9, 0, 0, 0).getTime());
    expect(list[0].body).toContain('全天');
    const late = new Date(2026, 11, 22, 9, 1, 0, 0).getTime();
    expect(upcomingReminders([event({ time: undefined })], late)).toEqual([]);
  });

  it('每日 / 每周重复日程在未来 24 小时内展开', () => {
    const now = new Date(2026, 11, 22, 8, 0, 0, 0).getTime();
    const daily = upcomingReminders([event({ time: '10:00', repeat: 'daily' })], now, {
      horizonMs: 30 * 60 * 60 * 1000,
    });
    expect(daily.map((item) => item.key)).toContain('ev_1:2026-12-22:0');
    expect(daily.map((item) => item.key)).toContain('ev_1:2026-12-23:10');
    const weekly = upcomingReminders(
      [event({ id: 'ev_w', date: '2026-12-15', time: '10:00', repeat: 'weekly' })],
      now,
    );
    expect(weekly.map((item) => item.key)).toEqual(['ev_w:2026-12-22:10', 'ev_w:2026-12-22:0']);
  });

  it('已过去的提醒不生成；没有时间也不是重复日程时不再往后展开', () => {
    const now = new Date(2026, 11, 22, 19, 55, 0, 0).getTime();
    const list = upcomingReminders([event(), event({ id: 'ev_3', date: '2026-12-25' })], now);
    expect(list.map((item) => item.key)).toEqual(['ev_1:2026-12-22:0']);
    expect(upcomingReminders([], now)).toEqual([]);
  });
});
