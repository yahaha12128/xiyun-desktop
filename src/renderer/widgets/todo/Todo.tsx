import { useEffect, useRef, useState } from 'react';
import type { KeyboardEvent as ReactKeyboardEvent } from 'react';
import type { WidgetProps } from '@/core/registry/types';
import { useAgendaStore } from '@/core/agenda/store';
import { dateKey, eventsOn } from '@/widgets/calendar/model';
import { MiniPanel } from '@/ui/MiniPanel';
import { isImeComposing } from '@/ui/keyboard';
import { toast } from '@/ui/toast';
import { useOutsideDismiss } from '@/ui/useOutsideDismiss';
import {
  MAX_IMPORTANT,
  MAX_TEXT,
  normalizeText,
  sortTodos,
  stats,
  toggleImportant,
  type TodoItem,
} from './model';
import './todo.css';

export interface TodoSettings {
  items?: TodoItem[];
  /** 隐藏已完成的条目（统计与清除按钮仍按全部条目计算） */
  hideDone?: boolean;
}

let seq = 0;
function nextId(): string {
  seq += 1;
  return `td_${Date.now().toString(36)}_${seq.toString(36)}`;
}

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

interface NextAgenda {
  title: string;
  time?: string;
  when: string;
}

/** 今天剩下的下一个日程（来自全局 agenda store） */
function nextAgenda(now: Date): NextAgenda | null {
  const events = useAgendaStore.getState().events;
  const today = eventsOn(events, dateKey(now));
  if (!today.length) return null;
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const upcoming = today.find((event) => {
    if (!event.time) return true;
    const [h, m] = event.time.split(':').map(Number);
    return h * 60 + m >= nowMin;
  });
  if (!upcoming) return { title: '', when: '今日日程已结束' };
  if (!upcoming.time) return { title: upcoming.title, when: '今天' };
  const [h, m] = upcoming.time.split(':').map(Number);
  const diff = h * 60 + m - nowMin;
  const when =
    diff <= 0
      ? '现在'
      : diff < 60
        ? `还有 ${diff} 分钟`
        : `还有 ${Math.floor(diff / 60)} 小时${diff % 60 > 0 ? ` ${diff % 60} 分` : ''}`;
  return { title: upcoming.title, time: upcoming.time, when };
}

export function Todo({ instance, updateSettings }: WidgetProps<TodoSettings>) {
  const settings = instance.settings as TodoSettings;
  const items = settings.items ?? [];
  const hideDone = settings.hideDone === true;
  const itemsRef = useRef(items);
  itemsRef.current = items;
  const rootRef = useRef<HTMLDivElement>(null);
  const [cfgOpen, setCfgOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const [dueDraft, setDueDraft] = useState('');
  const [priorityDraft, setPriorityDraft] = useState<'low' | 'normal' | 'high'>('normal');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editText, setEditText] = useState('');
  const [now, setNow] = useState(() => new Date());
  const inputRef = useRef<HTMLInputElement>(null);
  const agendaEvents = useAgendaStore((s) => s.events);
  const [agenda, setAgenda] = useState<NextAgenda | null>(() => nextAgenda(new Date()));

  useOutsideDismiss(cfgOpen, rootRef, () => setCfgOpen(false));

  // 每 30 秒刷新一次「下一个日程」的剩余时间
  useEffect(() => {
    const refresh = () => {
      const current = new Date();
      setNow(current);
      setAgenda(nextAgenda(current));
    };
    refresh();
    const timer = window.setInterval(refresh, 30_000);
    return () => window.clearInterval(timer);
  }, [agendaEvents]);

  const sorted = sortTodos(items);
  const visible = hideDone ? sorted.filter((item) => !item.done) : sorted;
  const { total, done, important } = stats(items);

  const persist = (next: TodoItem[]) => updateSettings({ items: next });

  const add = () => {
    const text = normalizeText(draft);
    if (!text) return;
    persist([
      ...items,
      {
        id: nextId(),
        text,
        done: false,
        createdAt: Date.now(),
        ...(dueDraft ? { due: dueDraft } : {}),
        ...(priorityDraft !== 'normal' ? { priority: priorityDraft } : {}),
      },
    ]);
    setDraft('');
    setDueDraft('');
    inputRef.current?.focus();
  };

  const toggleDone = (id: string) => {
    persist(items.map((item) => (item.id === id ? { ...item, done: !item.done } : item)));
  };

  const remove = (id: string) => {
    const target = items.find((item) => item.id === id);
    if (!target) return;
    const index = items.findIndex((item) => item.id === id);
    persist(items.filter((item) => item.id !== id));
    if (editingId === id) setEditingId(null);
    const label = `${target.text.slice(0, 12)}${target.text.length > 12 ? '…' : ''}`;
    toast(`已删除待办「${label}」`, {
      tone: 'info',
      action: {
        label: '撤销',
        onClick: () => {
          const current = itemsRef.current;
          if (current.some((item) => item.id === target.id)) return;
          const next = [...current];
          next.splice(Math.min(index < 0 ? next.length : index, next.length), 0, target);
          persist(next);
        },
      },
    });
  };

  const clearDone = () => {
    const removed = items.filter((item) => item.done);
    if (removed.length === 0) return;
    persist(items.filter((item) => !item.done));
    toast(`已清除 ${removed.length} 项已完成`, {
      tone: 'info',
      action: {
        label: '撤销',
        onClick: () => {
          const current = itemsRef.current;
          const ids = new Set(current.map((item) => item.id));
          const restore = removed.filter((item) => !ids.has(item.id));
          if (restore.length === 0) return;
          persist([...current, ...restore]);
        },
      },
    });
  };

  const toggleImportantOn = (id: string) => {
    const result = toggleImportant(items, id);
    if (result.full) {
      toast(`今日重点最多 ${MAX_IMPORTANT} 件，先取消一个再标记`, { tone: 'info' });
      return;
    }
    persist(result.items);
  };

  const startEdit = (item: TodoItem) => {
    setEditingId(item.id);
    setEditText(item.text);
  };

  const commitEdit = () => {
    if (!editingId) return;
    const text = normalizeText(editText);
    if (text) {
      persist(items.map((item) => (item.id === editingId ? { ...item, text } : item)));
    }
    setEditingId(null);
    setEditText('');
  };

  const onEditKeyDown = (event: ReactKeyboardEvent<HTMLInputElement>) => {
    if (isImeComposing(event)) return;
    if (event.key === 'Enter') {
      event.preventDefault();
      commitEdit();
    } else if (event.key === 'Escape') {
      event.preventDefault();
      setEditingId(null);
      setEditText('');
    }
  };

  return (
    <div className="todo" ref={rootRef} data-todo>
      <div className="todo__head">
        {important > 0 && (
          <span className="todo__badge">
            重点 {important}/{MAX_IMPORTANT}
          </span>
        )}
        <span className="todo__spacer" />
        {done > 0 && (
          <button type="button" className="todo__clear" onClick={clearDone}>
            清除已完成
          </button>
        )}
        <button
          type="button"
          className="pop-gear"
          aria-label="待办显示选项"
          aria-expanded={cfgOpen}
          title="显示选项"
          onClick={() => setCfgOpen((v) => !v)}
        >
          ⚙
        </button>
        <span className="todo__meta">{total > 0 ? `${done} / ${total}` : ''}</span>
      </div>

      {cfgOpen && (
        <MiniPanel title="显示选项">
          <label className="pop-check">
            <input
              type="checkbox"
              checked={hideDone}
              onChange={(event) => updateSettings({ hideDone: event.target.checked })}
            />
            <span>隐藏已完成</span>
          </label>
        </MiniPanel>
      )}

      {total === 0 ? (
        <div className="todo__empty">今天还没有待办，写下第一件小事</div>
      ) : visible.length === 0 ? (
        <div className="todo__empty">已完成的项目已隐藏（共 {done} 项）</div>
      ) : (
        <ul className="todo__list scroll-thin">
          {visible.map((item) => (
            <li
              key={item.id}
              className={`todo__item${item.done ? ' is-done' : ''}${
                item.important ? ' is-important' : ''
              }`}
            >
              <button
                type="button"
                role="checkbox"
                aria-checked={item.done}
                aria-label={item.done ? '标记为未完成' : '标记为已完成'}
                className="todo__check"
                onClick={() => toggleDone(item.id)}
              >
                {item.done && (
                  <svg width="11" height="11" viewBox="0 0 12 12" fill="none" aria-hidden="true">
                    <path
                      d="M2.2 6.4l2.4 2.4 5.2-5.4"
                      stroke="currentColor"
                      strokeWidth="1.8"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                )}
              </button>

              {editingId === item.id ? (
                <input
                  className="todo__edit"
                  autoFocus
                  value={editText}
                  maxLength={MAX_TEXT}
                  onChange={(event) => setEditText(event.target.value)}
                  onKeyDown={onEditKeyDown}
                  onBlur={commitEdit}
                />
              ) : (
                <span
                  className="todo__text"
                  title="双击编辑"
                  onDoubleClick={() => startEdit(item)}
                >
                  {item.text}
                </span>
              )}

              {item.priority === 'high' && <span className="todo__tag todo__tag--high">高</span>}
              {item.due && <span className="todo__due" title={`截止 ${item.due.replace('T', ' ')}`}>{item.due.slice(5, 16).replace('T', ' ')}</span>}
              {item.important && <span className="todo__tag">重点</span>}

              <button
                type="button"
                className={`todo__star${item.important ? ' is-on' : ''}`}
                aria-pressed={!!item.important}
                aria-label={item.important ? '取消今日重点' : '设为今日重点'}
                title={item.important ? '取消今日重点' : '设为今日重点（最多 3 件）'}
                onClick={() => toggleImportantOn(item.id)}
              >
                {item.important ? '★' : '☆'}
              </button>
              <button
                type="button"
                className="todo__remove"
                aria-label="删除待办"
                title="删除"
                onClick={() => remove(item.id)}
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      )}

      <div className="todo__add">
        <input
          ref={inputRef}
          className="todo__input"
          value={draft}
          maxLength={MAX_TEXT}
          placeholder="添加待办，回车保存"
          spellCheck={false}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (isImeComposing(event)) return;
            if (event.key === 'Enter') {
              event.preventDefault();
              add();
            }
          }}
        />
        <button
          type="button"
          className="todo__add-btn"
          onClick={add}
          disabled={!draft.trim()}
          aria-label="添加待办"
        >
          ＋
        </button>
      </div>
      <div className="todo__extra">
        <input
          type="datetime-local"
          className="todo__due-input"
          aria-label="截止时间"
          value={dueDraft}
          onChange={(event) => setDueDraft(event.target.value)}
        />
        <select
          className="todo__priority"
          aria-label="优先级"
          value={priorityDraft}
          onChange={(event) => setPriorityDraft(event.target.value as 'low' | 'normal' | 'high')}
        >
          <option value="normal">普通</option>
          <option value="high">高优先级</option>
          <option value="low">低优先级</option>
        </select>
      </div>

      {agenda && (
        <div className="todo__agenda" data-todo-agenda>
          <span className="todo__agenda-dot" aria-hidden="true" />
          {agenda.title ? (
            <>
              <span className="todo__agenda-title">
                下一个日程 · {agenda.title}
              </span>
              <span className="todo__agenda-when">
                {agenda.time ? `${agenda.time} · ` : ''}
                {agenda.when}
              </span>
            </>
          ) : (
            <span className="todo__agenda-title">{agenda.when}</span>
          )}
        </div>
      )}
      <span className="sr-only" data-todo-clock aria-hidden="true">
        {pad(now.getHours())}:{pad(now.getMinutes())}
      </span>
    </div>
  );
}
