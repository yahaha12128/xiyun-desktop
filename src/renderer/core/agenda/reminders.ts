import { occursOn, type CalendarEvent } from '@/widgets/calendar/model';

export interface ReminderCandidate {
  /** 同一日程、同一日期、同一提前量只提醒一次 */
  key: string;
  eventId: string;
  title: string;
  body: string;
  fireAt: number;
  leadMinutes: number;
}

export interface ReminderOptions {
  /** 带时间日程提前提醒的分钟数；0 表示到点提醒 */
  leadMinutes?: number[];
  /** 只看未来多久以内的（默认 24 小时） */
  horizonMs?: number;
}

const DAY_MS = 24 * 60 * 60 * 1000;
/** 全天日程没有具体时间，统一在当天 09:00 静默提醒 */
export const ALL_DAY_REMINDER_TIME = '09:00';

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

function dateKeyOf(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** 把本地日期 + HH:MM 解析为时间戳；格式不合法返回 null */
export function eventTimestamp(date: string, time?: string): number | null {
  if (!time) return null;
  const dm = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  const tm = /^(\d{2}):(\d{2})$/.exec(time);
  if (!dm || !tm) return null;
  const hour = Number(tm[1]);
  const minute = Number(tm[2]);
  if (hour > 23 || minute > 59) return null;
  const parsed = new Date(Number(dm[1]), Number(dm[2]) - 1, Number(dm[3]), hour, minute, 0, 0);
  return parsed.getTime();
}

/**
 * 计算接下来应该触发的日程提醒。
 * - 带时间的日程：默认提前 10 分钟 + 到点，各提醒一次；
 * - 全天日程（没有 time）：当天 09:00 提醒一次；
 * - 支持每天 / 每周重复，按日期展开；纯函数，方便单测。
 */
export function upcomingReminders(
  events: CalendarEvent[],
  now: number,
  options: ReminderOptions = {},
): ReminderCandidate[] {
  const leadMinutes = options.leadMinutes ?? [10, 0];
  const horizonMs = options.horizonMs ?? DAY_MS;
  const out: ReminderCandidate[] = [];
  const today = new Date(now);
  const startOfToday = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
  const dayCount = Math.ceil(horizonMs / DAY_MS) + 2;

  for (const event of events) {
    const timed = Boolean(event.time);
    const time = event.time ?? ALL_DAY_REMINDER_TIME;
    const leads = timed ? leadMinutes : [0];
    for (let offset = 0; offset < dayCount; offset += 1) {
      const day = new Date(startOfToday + offset * DAY_MS);
      const key = dateKeyOf(day);
      if (!occursOn(event, key)) continue;
      const at = eventTimestamp(key, time);
      if (at === null) continue;
      const when = `${key.slice(5)} ${time}`;
      for (const lead of leads) {
        const fireAt = at - lead * 60_000;
        if (fireAt <= now || fireAt - now > horizonMs) continue;
        out.push({
          key: `${event.id}:${key}:${lead}`,
          eventId: event.id,
          title: '汐云 · 日程提醒',
          body: timed
            ? lead > 0
              ? `${event.title} · ${when}（还有 ${lead} 分钟）`
              : `${event.title} · ${when}`
            : `${event.title} · 全天 · ${key.slice(5)}`,
          fireAt,
          leadMinutes: lead,
        });
      }
    }
  }
  return out.sort((a, b) => a.fireAt - b.fireAt);
}
