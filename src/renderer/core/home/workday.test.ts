import { describe, expect, it } from 'vitest';
import { DEFAULT_WORK_SCHEDULE, normalizeSchedule, parseHm, workdayState } from './workday';

function at(year: number, month: number, day: number, hour: number, minute: number): Date {
  return new Date(year, month - 1, day, hour, minute, 0, 0);
}

describe('workdayState 工作时段', () => {
  it('工作日上班前：距上班倒计时，进度 0', () => {
    const state = workdayState(at(2026, 12, 22, 8, 20));
    expect(state.phase).toBe('before');
    expect(state.label).toBe('距上班 40 分钟');
    expect(state.pct).toBe(0);
    expect(state.bar).toBe(true);
    expect(state.rangeLabel).toBe('09:00–12:00 · 13:30–18:00');
  });

  it('上午工作段：距午休倒计时，进度按上午+下午总工时算', () => {
    const state = workdayState(at(2026, 12, 22, 11, 0));
    expect(state.phase).toBe('working');
    expect(state.label).toBe('距午休还有 1 小时');
    // 上午已工作 120 / 全天 450 分钟 = 27%
    expect(state.pct).toBe(27);
    expect(state.segments[0]).toMatchObject({ key: 'am', fill: 1 / 3 * 2 });
    expect(state.segments[1].fill).toBe(0);
  });

  it('午休中：显示午休倒计时，进度停在上午完成处', () => {
    const state = workdayState(at(2026, 12, 22, 12, 30));
    expect(state.phase).toBe('lunch');
    expect(state.label).toBe('午休中 · 距下午上班 1 小时');
    // 上午 180 / 450 = 40%
    expect(state.pct).toBe(40);
    expect(state.segments[0].fill).toBe(1);
    expect(state.segments[1].fill).toBe(0);
  });

  it('下午工作段：距下班倒计时', () => {
    const state = workdayState(at(2026, 12, 22, 16, 20));
    expect(state.phase).toBe('working');
    expect(state.label).toBe('距下班还有 1 小时 40 分');
    // (180 + 170) / 450 = 77.78% → 78
    expect(state.pct).toBe(78);
    expect(state.bar).toBe(true);
  });

  it('刚到上班 / 下午上班与接近下班边界', () => {
    const start = workdayState(at(2026, 12, 22, 9, 0));
    expect(start.phase).toBe('working');
    expect(start.pct).toBe(0);
    expect(start.label).toBe('距午休还有 3 小时');

    const afternoon = workdayState(at(2026, 12, 22, 13, 30));
    expect(afternoon.phase).toBe('working');
    expect(afternoon.pct).toBe(40);
    expect(afternoon.label).toBe('距下班还有 4 小时 30 分');

    const almost = workdayState(at(2026, 12, 22, 17, 59));
    expect(almost.phase).toBe('working');
    expect(almost.pct).toBe(100);
    expect(almost.label).toBe('距下班还有 1 分钟');
  });

  it('下班后：完成态 100%，不再显示倒计时', () => {
    const state = workdayState(at(2026, 12, 22, 18, 30));
    expect(state.phase).toBe('off');
    expect(state.label).toBe('已下班 · 好好休息');
    expect(state.pct).toBe(100);
    expect(state.bar).toBe(true);
  });

  it('周末：休息日，不显示进度条', () => {
    const sat = workdayState(at(2026, 12, 19, 14, 0));
    const sun = workdayState(at(2026, 12, 20, 10, 0));
    expect(sat.phase).toBe('rest');
    expect(sat.label).toBe('周末 · 好好休息');
    expect(sat.bar).toBe(false);
    expect(sun.phase).toBe('rest');
  });

  it('自定义工作时段生效，非法时段回退默认', () => {
    const schedule = { start: '10:00', lunchStart: '12:30', lunchEnd: '14:00', end: '19:00' };
    const lunch = workdayState(at(2026, 12, 22, 13, 0), schedule);
    expect(lunch.phase).toBe('lunch');
    expect(lunch.label).toBe('午休中 · 距下午上班 1 小时');
    expect(lunch.rangeLabel).toBe('10:00–12:30 · 14:00–19:00');

    const bad = normalizeSchedule({ start: '18:00', lunchStart: '12:00' });
    expect(bad).toEqual(DEFAULT_WORK_SCHEDULE);
    expect(parseHm('25:00')).toBeNull();
    expect(parseHm('9:05')).toBe(545);
  });
});
