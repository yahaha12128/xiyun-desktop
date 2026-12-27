import { useEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import type { WidgetProps } from '@/core/registry/types';
import { MiniPanel } from '@/ui/MiniPanel';
import { toast } from '@/ui/toast';
import { useOutsideDismiss } from '@/ui/useOutsideDismiss';
import {
  colorOf,
  createNote,
  nextColor,
  noteLabel,
  type Note,
  type NoteColor,
} from './model';
import './notes.css';

export type NotesFontSize = 'small' | 'normal' | 'large';

export interface NotesSettings {
  notes?: Note[];
  activeId?: string;
  fontSize?: NotesFontSize;
}

const FONT_SIZES: Array<{ key: NotesFontSize; label: string }> = [
  { key: 'small', label: '小' },
  { key: 'normal', label: '标准' },
  { key: 'large', label: '大' },
];

const SAVE_DELAY = 450;
const MAX_NOTES = 8;
const MAX_LENGTH = 4000;

let seq = 0;
function newNoteId(): string {
  seq += 1;
  return `nt_${Date.now().toString(36)}_${seq.toString(36)}`;
}

export function Notes({ instance, updateSettings }: WidgetProps<NotesSettings>) {
  const settings = instance.settings as NotesSettings;
  const notes = settings.notes ?? [];
  const activeId =
    settings.activeId && notes.some((n) => n.id === settings.activeId)
      ? settings.activeId
      : notes[0]?.id ?? null;
  const active = notes.find((n) => n.id === activeId) ?? null;
  const activeText = active?.text ?? '';

  const [draft, setDraft] = useState(activeText);
  const [cfgOpen, setCfgOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const fontSize: NotesFontSize = settings.fontSize ?? 'normal';

  useOutsideDismiss(cfgOpen, rootRef, () => setCfgOpen(false));

  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const activeIdRef = useRef<string | null>(activeId);
  activeIdRef.current = activeId;
  const draftRef = useRef(draft);
  draftRef.current = draft;
  const updateSettingsRef = useRef(updateSettings);
  updateSettingsRef.current = updateSettings;
  const timerRef = useRef<number | null>(null);

  const commitNow = (text: string) => {
    const id = activeIdRef.current;
    if (!id) return;
    const list = settingsRef.current.notes ?? [];
    const target = list.find((n) => n.id === id);
    if (!target || target.text === text) return;
    updateSettingsRef.current({
      notes: list.map((n) => (n.id === id ? { ...n, text, updatedAt: Date.now() } : n)),
    });
  };
  const commitNowRef = useRef(commitNow);
  commitNowRef.current = commitNow;

  // 首次进入时自动创建一张空便签
  useEffect(() => {
    if (notes.length === 0) {
      const note = createNote(newNoteId(), 'amber');
      updateSettingsRef.current({ notes: [note], activeId: note.id });
    }
  }, [notes.length]);

  // 切换便签，或笔记内容被外部改动（撤销 / 导入 / 重置布局）时，让草稿跟随真实内容。
  // 自己打字时 activeText 尚未变化，不会被打断；防抖落盘后 activeText === draft，直接跳过。
  useEffect(() => {
    if (activeText === draftRef.current) return;
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    setDraft(activeText);
    draftRef.current = activeText;
  }, [activeId, activeText]);

  // 卸载、关窗、刷新前把尚未落盘的防抖内容写回去，避免最后几个字丢失
  useEffect(() => {
    const flushPending = () => {
      if (timerRef.current === null) return;
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
      commitNowRef.current(draftRef.current);
    };
    window.addEventListener('pagehide', flushPending);
    window.addEventListener('beforeunload', flushPending);
    return () => {
      window.removeEventListener('pagehide', flushPending);
      window.removeEventListener('beforeunload', flushPending);
      flushPending();
    };
  }, []);

  const flush = () => {
    if (timerRef.current === null) return;
    window.clearTimeout(timerRef.current);
    timerRef.current = null;
    commitNowRef.current(draftRef.current);
  };

  const handleChange = (text: string) => {
    setDraft(text);
    draftRef.current = text;
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      commitNowRef.current(draftRef.current);
    }, SAVE_DELAY);
  };

  const switchNote = (id: string) => {
    if (id === activeId) return;
    flush();
    updateSettings({ activeId: id });
  };

  const addNote = () => {
    if (notes.length >= MAX_NOTES) {
      toast(`最多保留 ${MAX_NOTES} 张便签，先删掉一些吧`, { tone: 'info' });
      return;
    }
    flush();
    const lastColor = (notes[notes.length - 1]?.color ?? 'amber') as NoteColor;
    const note = createNote(newNoteId(), nextColor(lastColor));
    updateSettings({ notes: [...notes, note], activeId: note.id });
  };

  const deleteNote = () => {
    if (!active) return;
    if (notes.length <= 1) {
      toast('至少保留一张便签；想清空内容可以直接删掉文字', { tone: 'info' });
      return;
    }
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    const index = notes.findIndex((n) => n.id === active.id);
    const removed = active;
    const remaining = notes.filter((n) => n.id !== active.id);
    const neighbor = remaining[Math.max(0, index - 1)] ?? remaining[0];
    updateSettings({ notes: remaining, activeId: neighbor.id });
    toast(`已删除便签「${noteLabel(removed, index)}」`, {
      tone: 'info',
      action: {
        label: '撤销',
        onClick: () => {
          const current = settingsRef.current.notes ?? [];
          if (current.some((n) => n.id === removed.id)) return;
          const next = [...current];
          next.splice(Math.min(index, next.length), 0, removed);
          updateSettingsRef.current({ notes: next, activeId: removed.id });
        },
      },
    });
  };

  const cycleColor = () => {
    if (!active) return;
    const color = nextColor(active.color);
    updateSettings({
      notes: notes.map((n) => (n.id === active.id ? { ...n, color, updatedAt: Date.now() } : n)),
    });
  };

  const accent = active ? colorOf(active.color).dot : 'var(--text-3)';
  const footTime = active
    ? new Date(active.updatedAt).toLocaleTimeString('zh-CN', {
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      })
    : '';

  return (
    <div
      className={`notes notes--${fontSize}`}
      ref={rootRef}
      style={{ '--note-accent': accent } as CSSProperties}
    >
      <div className="notes__bar">
        <div className="notes__dots" role="tablist" aria-label="便签列表">
          {notes.map((note, index) => (
            <button
              key={note.id}
              type="button"
              role="tab"
              aria-selected={note.id === activeId}
              aria-label={noteLabel(note, index)}
              title={noteLabel(note, index)}
              className={`notes__dot${note.id === activeId ? ' is-active' : ''}`}
              style={{ '--dot': colorOf(note.color).dot } as CSSProperties}
              onClick={() => switchNote(note.id)}
            />
          ))}
        </div>
        <button
          type="button"
          className="pop-gear"
          aria-label="便签选项"
          aria-expanded={cfgOpen}
          title="便签选项"
          onClick={() => setCfgOpen((v) => !v)}
        >
          ⚙
        </button>
        <button
          type="button"
          className="notes__tool"
          title="切换便签颜色"
          aria-label="切换便签颜色"
          onClick={cycleColor}
        >
          <span className="notes__swatch" style={{ background: accent }} />
        </button>
        <button
          type="button"
          className="notes__tool"
          title="新建便签"
          aria-label="新建便签"
          onClick={addNote}
        >
          ＋
        </button>
        <button
          type="button"
          className="notes__tool"
          title="删除当前便签"
          aria-label="删除当前便签"
          onClick={deleteNote}
        >
          ×
        </button>
      </div>

      {cfgOpen && (
        <MiniPanel title="便签字号">
          <div className="pop-seg" role="radiogroup" aria-label="便签字号">
            {FONT_SIZES.map((item) => (
              <button
                key={item.key}
                type="button"
                role="radio"
                aria-checked={fontSize === item.key}
                className={fontSize === item.key ? 'is-active' : ''}
                onClick={() => updateSettings({ fontSize: item.key })}
              >
                {item.label}
              </button>
            ))}
          </div>
        </MiniPanel>
      )}

      <textarea
        className="notes__text scroll-thin"
        value={draft}
        maxLength={MAX_LENGTH}
        spellCheck={false}
        placeholder="写点什么…（自动保存）"
        aria-label="便签内容"
        onChange={(event) => handleChange(event.target.value)}
        onBlur={flush}
      />

      {footTime && <div className="notes__foot">已保存 · {footTime}</div>}
    </div>
  );
}
