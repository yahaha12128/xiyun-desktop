import { useEffect, useRef, useState } from 'react';
import type { WidgetProps } from '@/core/registry/types';
import { useAgendaStore } from '@/core/agenda/store';
import { MiniPanel } from '@/ui/MiniPanel';
import { isImeComposing } from '@/ui/keyboard';
import { toast } from '@/ui/toast';
import { useOutsideDismiss } from '@/ui/useOutsideDismiss';
import {
  dateKey,
  eventsOn,
  formatDayLabel,
  formatMonthTitle,
  lunarInfo,
  monthCells,
  parseDateKey,
  parseTimeInput,
  shiftMonth,
  weekdaysFrom,
  type CalendarEvent,
  type DayCell,
  type RepeatRule,
  type WeekStart,
} from './model';
import { poemFor } from './poems';
import './calendar.css';

export interface CalendarSettings {
  events?: CalendarEvent[];
  /** 一周起始日：1 = 周一（默认），0 = 周日 */
  weekStart?: WeekStart;
}

let seq = 0;
function nextEventId(): string {
  seq += 1;
  return `ev_${Date.now().toString(36)}_${seq.toString(36)}`;
}

export function Calendar({ instance, updateSettings }: WidgetProps<CalendarSettings>) {
  // 日程放在全局 agenda store，「今天」卡片的「下一个日程」与月历共用同一份数据
  const events = useAgendaStore((s) => s.events);
  const addAgenda = useAgendaStore((s) => s.add);
  const removeAgenda = useAgendaStore((s) => s.remove);
  const updateAgenda = useAgendaStore((s) => s.update);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [repeatDraft, setRepeatDraft] = useState<RepeatRule | ''>('');
  const [deleteChoice, setDeleteChoice] = useState<{ id: string; title: string } | null>(null);
  const weekStart: WeekStart = (instance.settings as CalendarSettings).weekStart === 0 ? 0 : 1;
  const legacyEvents = (instance.settings as CalendarSettings).events;
  const rootRef = useRef<HTMLDivElement>(null);

  // M4 及更早布局把日程存在组件 settings 里：首次挂载时迁移进全局 store
  useEffect(() => {
    if (legacyEvents && legacyEvents.length) {
      useAgendaStore.getState().merge(legacyEvents);
      updateSettings({ events: [] });
    }
  }, [legacyEvents, updateSettings]);
  const [cfgOpen, setCfgOpen] = useState(false);
  useOutsideDismiss(cfgOpen, rootRef, () => setCfgOpen(false));
  const today = new Date();
  const todayKey = dateKey(today);

  const [view, setView] = useState(() => ({ year: today.getFullYear(), month: today.getMonth() }));
  const [selected, setSelected] = useState(todayKey);
  const [title, setTitle] = useState('');
  const [timeText, setTimeText] = useState('');
  const [poemTurn, setPoemTurn] = useState<{ key: string; offset: number }>({ key: todayKey, offset: 0 });

  const weeks = monthCells(view.year, view.month, todayKey, weekStart);
  const weekdays = weekdaysFrom(weekStart);
  const dayEvents = eventsOn(events, selected);
  const selectedLunar = lunarInfo(selected);
  const selectedWeekday = parseDateKey(selected).getDay();
  const selectedWeekend = selectedWeekday === 0 || selectedWeekday === 6;
  const poemOffset = poemTurn.key === selected ? poemTurn.offset : 0;
  const poem = poemFor(selected, poemOffset);

  const moveMonth = (delta: number) => {
    const next = shiftMonth(view.year, view.month, delta);
    setView(next);
    const sel = parseDateKey(selected);
    if (sel.getFullYear() !== next.year || sel.getMonth() !== next.month) {
      setSelected(dateKey(new Date(next.year, next.month, 1)));
    }
  };

  const goToday = () => {
    const now = new Date();
    setView({ year: now.getFullYear(), month: now.getMonth() });
    setSelected(dateKey(now));
  };

  const resetEditor = () => {
    setEditingId(null);
    setRepeatDraft('');
    setTitle('');
    setTimeText('');
    setDeleteChoice(null);
  };

  const pickDay = (cell: DayCell) => {
    setSelected(cell.key);
    setDeleteChoice(null);
    if (editingId) resetEditor();
    if (!cell.inMonth) {
      const date = parseDateKey(cell.key);
      setView({ year: date.getFullYear(), month: date.getMonth() });
    }
  };

  const startEdit = (event: CalendarEvent) => {
    setEditingId(event.id);
    setTitle(event.title);
    setTimeText(event.time ?? '');
    setRepeatDraft(event.repeat ?? '');
  };

  const saveEvent = () => {
    const text = title.trim();
    if (!text) return;
    const parsed = parseTimeInput(timeText);
    if (!parsed.ok) {
      toast('时间格式应为 09:00 或 9:00', { tone: 'error' });
      return;
    }
    if (editingId) {
      updateAgenda(editingId, {
        title: text.slice(0, 40),
        time: parsed.time,
        repeat: repeatDraft || undefined,
      });
      resetEditor();
      return;
    }
    const event: CalendarEvent = {
      id: nextEventId(),
      date: selected,
      title: text.slice(0, 40),
      ...(parsed.time ? { time: parsed.time } : {}),
    };
    addAgenda(event);
    resetEditor();
  };

  const removeEvent = (id: string) => {
    const target = events.find((event) => event.id === id);
    if (!target) return;
    if (editingId === id) resetEditor();
    setDeleteChoice(null);
    removeAgenda(id);
    toast(`已删除日程「${target.title}」`, {
      tone: 'info',
      action: {
        label: '撤销',
        onClick: () => useAgendaStore.getState().merge([target]),
      },
    });
  };

  /** 只删重复日程的今天这一次：把日期记进 skipDates */
  const removeOccurrence = (event: CalendarEvent) => {
    const skipDates = [...(event.skipDates ?? []), selected];
    updateAgenda(event.id, { skipDates: [...new Set(skipDates)] });
    setDeleteChoice(null);
    toast(`已删除「${event.title}」${selected.slice(5)} 这一次`, {
      tone: 'info',
      action: {
        label: '撤销',
        onClick: () => useAgendaStore.getState().update(event.id, { skipDates: event.skipDates ?? [] }),
      },
    });
  };

  const moveEventTo = (eventId: string, targetKey: string) => {
    const target = events.find((event) => event.id === eventId);
    if (!target || target.date === targetKey) return;
    updateAgenda(eventId, { date: targetKey });
    setSelected(targetKey);
    toast(`已把「${target.title}」改到 ${targetKey.slice(5)}`, { tone: 'success' });
  };

  return (
    <div className="cal" ref={rootRef}>
      <div className="cal__head">
        <span className="cal__title">{formatMonthTitle(view.year, view.month)}</span>
        <span className="cal__spacer" />
        <button
          type="button"
          className="pop-gear"
          aria-label="日历选项"
          aria-expanded={cfgOpen}
          title="日历选项"
          onClick={() => setCfgOpen((v) => !v)}
        >
          ⚙
        </button>
        <button type="button" className="cal__nav" onClick={goToday} title="回到今天">
          今天
        </button>
        <button
          type="button"
          className="cal__nav"
          onClick={() => moveMonth(-1)}
          aria-label="上个月"
          title="上个月"
        >
          ‹
        </button>
        <button
          type="button"
          className="cal__nav"
          onClick={() => moveMonth(1)}
          aria-label="下个月"
          title="下个月"
        >
          ›
        </button>
      </div>

      {cfgOpen && (
        <MiniPanel title="每周起始日">
          <div className="pop-seg" role="radiogroup" aria-label="每周起始日">
            {([
              { value: 1 as WeekStart, label: '周一' },
              { value: 0 as WeekStart, label: '周日' },
            ]).map((option) => (
              <button
                key={option.value}
                type="button"
                role="radio"
                aria-checked={weekStart === option.value}
                className={weekStart === option.value ? 'is-active' : ''}
                onClick={() => updateSettings({ weekStart: option.value })}
              >
                {option.label}
              </button>
            ))}
          </div>
        </MiniPanel>
      )}

      <div className="cal__body">
        <div className="cal__month">
          <div className="cal__weekdays" aria-hidden="true">
            {weekdays.map((day) => (
              <span key={day}>{day}</span>
            ))}
          </div>
          <div className="cal__grid" role="grid" aria-label={formatMonthTitle(view.year, view.month)}>
            {weeks.flat().map((cell) => {
              const count = eventsOn(events, cell.key).length;
              const lunar = cell.lunar;
              const weekday = parseDateKey(cell.key).getDay();
              const isWork = lunar.holiday === 'work';
              const isRest = lunar.holiday === 'rest' || (!isWork && (weekday === 0 || weekday === 6));
              const isFest = Boolean(lunar.festival || lunar.jieqi);
              const classes = [
                'cal__day',
                cell.inMonth ? '' : 'is-out',
                cell.isToday ? 'is-today' : '',
                cell.key === selected ? 'is-selected' : '',
                isRest ? 'is-rest' : '',
                isWork ? 'is-work' : '',
                isFest ? 'is-fest' : '',
                count > 0 ? 'has-events' : '',
              ]
                .filter(Boolean)
                .join(' ');
              const lunarLabel = [
                `农历${lunar.text}`,
                lunar.jieqi,
                lunar.festival,
                lunar.holiday === 'rest' ? '休' : lunar.holiday === 'work' ? '班' : '',
              ]
                .filter(Boolean)
                .join('，');
              return (
                <button
                  key={cell.key}
                  type="button"
                  className={classes}
                  data-date={cell.key}
                  data-lunar={lunar.text}
                  data-holiday={lunar.holiday ?? undefined}
                  aria-label={`${formatDayLabel(cell.key)}，${lunarLabel}${count > 0 ? `，${count} 条日程` : ''}`}
                  aria-pressed={cell.key === selected}
                  onClick={() => pickDay(cell)}
                  onDragOver={(event) => {
                    if (event.dataTransfer.types.includes('text/fudao-event')) {
                      event.preventDefault();
                      event.dataTransfer.dropEffect = 'move';
                    }
                  }}
                  onDrop={(event) => {
                    event.preventDefault();
                    const id = event.dataTransfer.getData('text/fudao-event');
                    if (id) moveEventTo(id, cell.key);
                  }}
                >
                  <span className="cal__num">
                    {cell.day}
                    {isWork && <i className="cal__work">班</i>}
                  </span>
                  <span className="cal__lunar">{lunar.short}</span>
                  {count > 0 && <i className="cal__dot" aria-hidden="true" />}
                </button>
              );
            })}
          </div>
        </div>

        <div className="cal__agenda">
          <div className="cal__agenda-head">
            <span className="cal__agenda-date">
              {selected === todayKey && <span className="cal__agenda-today">今天 · </span>}
              {formatDayLabel(selected)}
            </span>
            <span className="cal__agenda-count">{dayEvents.length > 0 ? `${dayEvents.length} 条` : ''}</span>
          </div>

          <div className="cal__sub" data-lunar-info>
            <span className="cal__lunar-text">
              {selectedLunar.yearGanZhi} · 农历{selectedLunar.text}
            </span>
            {selectedLunar.jieqi && <span className="cal__chip cal__chip--jq">{selectedLunar.jieqi}</span>}
            {selectedLunar.festival && (
              <span className="cal__chip cal__chip--fest">{selectedLunar.festival}</span>
            )}
            {selectedLunar.holiday === 'rest' && (
              <span className="cal__chip cal__chip--rest" title={selectedLunar.holidayName}>
                休
              </span>
            )}
            {selectedLunar.holiday === 'work' && (
              <span className="cal__chip cal__chip--work" title={selectedLunar.holidayName}>
                调休上班
              </span>
            )}
            {!selectedLunar.holiday && selectedWeekend && (
              <span className="cal__chip cal__chip--week">周末</span>
            )}
          </div>

          {dayEvents.length === 0 ? (
            <div className="cal__empty">
              <span className="cal__empty-hint">这一天还没有安排</span>
              <figure className="cal__poem" data-poem>
                <blockquote className="cal__poem-text">{poem.text}</blockquote>
                <figcaption className="cal__poem-src">
                  <span>
                    {poem.author} · 《{poem.title}》
                  </span>
                  <button
                    type="button"
                    className="cal__poem-next"
                    data-poem-next
                    title="换一句"
                    onClick={() => setPoemTurn({ key: selected, offset: poemOffset + 1 })}
                  >
                    换一句
                  </button>
                </figcaption>
              </figure>
            </div>
          ) : (
            <ul className="cal__events scroll-thin">
              {dayEvents.map((event) => (
                <li
                  key={event.id}
                  className={`cal__event${editingId === event.id ? ' is-editing' : ''}`}
                  draggable
                  title="拖动到日历日期可改期"
                  onDragStart={(dragEvent) => {
                    dragEvent.dataTransfer.setData('text/fudao-event', event.id);
                    dragEvent.dataTransfer.effectAllowed = 'move';
                  }}
                >
                  {event.time && <span className="cal__event-time">{event.time}</span>}
                  {event.repeat && (
                    <span className="cal__event-repeat" title={event.repeat === 'daily' ? '每天重复' : '每周重复'}>
                      ↻
                    </span>
                  )}
                  <span className="cal__event-title" title={event.title}>
                    {event.title}
                  </span>
                  <button
                    type="button"
                    className="cal__event-edit"
                    aria-label={`编辑日程「${event.title}」`}
                    title="编辑日程"
                    onClick={() => startEdit(event)}
                  >
                    ✎
                  </button>
                  <button
                    type="button"
                    className="cal__event-del"
                    aria-label="删除日程"
                    title={event.repeat ? '删除日程（可选仅删本次或整个系列）' : '删除日程'}
                    onClick={() => {
                      if (event.repeat) {
                        resetEditor();
                        setDeleteChoice({ id: event.id, title: event.title });
                      } else {
                        removeEvent(event.id);
                      }
                    }}
                  >
                    ×
                  </button>
                </li>
              ))}
            </ul>
          )}

          {deleteChoice && (
            <div className="cal__del-confirm" role="group" aria-label="删除重复日程">
              <span>删除「{deleteChoice.title}」？</span>
              <button
                type="button"
                onClick={() => {
                  const target = events.find((event) => event.id === deleteChoice.id);
                  if (target) removeOccurrence(target);
                }}
              >
                仅本次
              </button>
              <button type="button" className="is-danger" onClick={() => removeEvent(deleteChoice.id)}>
                全部
              </button>
              <button type="button" onClick={() => setDeleteChoice(null)}>
                取消
              </button>
            </div>
          )}

          <div className="cal__add">
            <input
              className="cal__time"
              value={timeText}
              placeholder="时间"
              aria-label="时间，例如 09:00（留空为全天）"
              maxLength={5}
              spellCheck={false}
              onChange={(event) => setTimeText(event.target.value)}
              onKeyDown={(event) => {
                if (isImeComposing(event)) return;
                if (event.key === 'Enter') {
                  event.preventDefault();
                  saveEvent();
                }
              }}
            />
            <input
              className="cal__input"
              value={title}
              placeholder={editingId ? '编辑日程' : '添加日程'}
              aria-label="日程内容"
              maxLength={40}
              spellCheck={false}
              onChange={(event) => setTitle(event.target.value)}
              onKeyDown={(event) => {
                if (isImeComposing(event)) return;
                if (event.key === 'Enter') {
                  event.preventDefault();
                  saveEvent();
                } else if (event.key === 'Escape' && editingId) {
                  event.preventDefault();
                  event.stopPropagation();
                  resetEditor();
                }
              }}
            />
            <button
              type="button"
              className="cal__add-btn"
              onClick={saveEvent}
              disabled={!title.trim()}
              aria-label={editingId ? '保存日程' : '添加日程'}
              title={editingId ? '保存修改' : '添加日程'}
            >
              {editingId ? '✓' : '＋'}
            </button>
            {editingId && (
              <button
                type="button"
                className="cal__cancel-btn"
                onClick={resetEditor}
                aria-label="取消编辑"
                title="取消编辑"
              >
                ×
              </button>
            )}
          </div>
          {editingId && (
            <div className="cal__repeat-row">
              <span>重复</span>
              <select
                className="cal__repeat"
                value={repeatDraft}
                aria-label="重复规则"
                onChange={(event) => setRepeatDraft(event.target.value as RepeatRule | '')}
              >
                <option value="">不重复</option>
                <option value="daily">每天</option>
                <option value="weekly">每周</option>
              </select>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
