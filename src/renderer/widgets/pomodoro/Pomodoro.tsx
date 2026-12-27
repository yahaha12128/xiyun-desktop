import { useEffect, useRef, useState } from 'react';
import { useFocusStore } from '@/core/focus/store';
import { usePomodoroStore } from '@/core/pomodoro/store';
import {
  CYCLE_LENGTH,
  DURATION_LIMITS,
  MODE_LABEL,
  clampMinutes,
  formatClock,
  progressOf,
  type Durations,
} from '@/core/pomodoro/model';
import type { WidgetProps } from '@/core/registry/types';
import { toast } from '@/ui/toast';
import './pomodoro.css';

export interface PomodoroSettings {
  focusMin?: number;
  shortMin?: number;
  longMin?: number;
  /** 专注时淡化桌面上的其他组件 */
  zen?: boolean;
}

const RING_R = 46;
const RING_C = 2 * Math.PI * RING_R;

function chime(): void {
  try {
    const Ctx =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    const now = ctx.currentTime;
    [880, 1320].forEach((freq, index) => {
      const start = now + index * 0.18;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.12, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.36);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.4);
    });
    window.setTimeout(() => void ctx.close().catch(() => undefined), 1300);
  } catch {
    /* 无音频设备时忽略提示音 */
  }
}

function PlayIcon({ paused }: { paused: boolean }) {
  return paused ? (
    <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
      <path d="M8 5.5v13l11-6.5z" fill="currentColor" />
    </svg>
  ) : (
    <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
      <path d="M7 5h3.6v14H7zM13.4 5H17v14h-3.6z" fill="currentColor" />
    </svg>
  );
}

function SkipIcon() {
  return (
    <svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true">
      <path d="M6 5.5v13l9-6.5zM16 5h2.4v14H16z" fill="currentColor" />
    </svg>
  );
}

export function Pomodoro({ instance, updateSettings }: WidgetProps<PomodoroSettings>) {
  const settings = instance.settings as PomodoroSettings;
  const focusMin = clampMinutes('focus', settings.focusMin ?? 25);
  const shortMin = clampMinutes('short', settings.shortMin ?? 5);
  const longMin = clampMinutes('long', settings.longMin ?? 15);
  const zen = settings.zen !== false;

  const [panelOpen, setPanelOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  const mode = usePomodoroStore((s) => s.mode);
  const running = usePomodoroStore((s) => s.running);
  const remaining = usePomodoroStore((s) => s.remaining);
  const durations = usePomodoroStore((s) => s.durations);
  const completedToday = usePomodoroStore((s) => s.completedToday);
  const cycleFocus = usePomodoroStore((s) => s.cycleFocus);
  const completedSeq = usePomodoroStore((s) => s.completedSeq);
  const lastCompleted = usePomodoroStore((s) => s.lastCompleted);
  const toggle = usePomodoroStore((s) => s.toggle);
  const reset = usePomodoroStore((s) => s.reset);
  const skip = usePomodoroStore((s) => s.skip);
  const syncDurations = usePomodoroStore((s) => s.syncDurations);

  // 组件设置里的时长同步到全局计时器
  useEffect(() => {
    const next: Durations = { focus: focusMin, short: shortMin, long: longMin };
    syncDurations(next);
  }, [focusMin, shortMin, longMin, syncDurations]);

  // 专注进行中：淡化桌面上的其他组件（由组件设置里的 zen 开关控制）
  useEffect(() => {
    if (!(running && mode === 'focus' && zen)) return undefined;
    const focus = useFocusStore.getState();
    focus.setFocus(instance.id);
    return () => focus.release(instance.id);
  }, [running, mode, zen, instance.id]);

  // 阶段结束提醒：只在 completedSeq 变化时触发
  const lastSeqRef = useRef(completedSeq);
  useEffect(() => {
    if (completedSeq === lastSeqRef.current) return;
    lastSeqRef.current = completedSeq;
    chime();
    toast(lastCompleted === 'focus' ? '专注结束，休息一下' : '休息结束，继续专注', {
      tone: 'success',
    });
  }, [completedSeq, lastCompleted]);

  useEffect(() => {
    if (!panelOpen) return undefined;
    const onDown = (event: PointerEvent) => {
      if (!(event.target instanceof Node)) return;
      if (rootRef.current && !rootRef.current.contains(event.target)) setPanelOpen(false);
    };
    window.addEventListener('pointerdown', onDown);
    return () => window.removeEventListener('pointerdown', onDown);
  }, [panelOpen]);

  const total = durations[mode] * 60;
  const progress = progressOf(remaining, total);
  const dashOffset = RING_C * (1 - progress);

  const stepDuration = (key: 'focus' | 'short' | 'long', direction: 1 | -1) => {
    const { min, max, step } = DURATION_LIMITS[key];
    const current = key === 'focus' ? focusMin : key === 'short' ? shortMin : longMin;
    const next = clampMinutes(key, Math.max(min, Math.min(max, current + direction * step)));
    if (key === 'focus') updateSettings({ focusMin: next });
    else if (key === 'short') updateSettings({ shortMin: next });
    else updateSettings({ longMin: next });
  };

  const rows: Array<{ key: 'focus' | 'short' | 'long'; label: string; value: number }> = [
    { key: 'focus', label: '专注', value: focusMin },
    { key: 'short', label: '短休', value: shortMin },
    { key: 'long', label: '长休', value: longMin },
  ];

  return (
    <div className={`pomo pomo--${mode}`} ref={rootRef}>
      <div className="pomo__head">
        <span className="pomo__today" title="今天完成的专注次数">
          今日 {completedToday}
        </span>
        <span
          className="pomo__cycle"
          title={`本轮进度 ${cycleFocus}/${CYCLE_LENGTH}：满 ${CYCLE_LENGTH} 个专注后进入长休`}
          aria-label={`本轮进度 ${cycleFocus}/${CYCLE_LENGTH}`}
          data-cycle={cycleFocus}
        >
          {Array.from({ length: CYCLE_LENGTH }).map((_, index) => (
            <i key={index} className={index < cycleFocus ? 'is-on' : ''} />
          ))}
        </span>
        <span className="pomo__spacer" />
        <button
          type="button"
          className="pomo__gear"
          aria-label="计时设置"
          aria-expanded={panelOpen}
          title="计时设置"
          onClick={() => setPanelOpen((v) => !v)}
        >
          ⚙
        </button>
      </div>

      <div className="pomo__dial">
        <svg className="pomo__ring" viewBox="0 0 120 120" aria-hidden="true">
          <circle className="pomo__ring-track" cx="60" cy="60" r={RING_R} />
          <circle
            className="pomo__ring-fill"
            cx="60"
            cy="60"
            r={RING_R}
            strokeDasharray={RING_C}
            strokeDashoffset={dashOffset}
            transform="rotate(-90 60 60)"
          />
        </svg>
        <div className="pomo__center">
          <span className="pomo__time" aria-live="off">
            {formatClock(remaining)}
          </span>
          <span className="pomo__state">
            {running ? `${MODE_LABEL[mode]}中` : `${MODE_LABEL[mode]} · 未开始`}
          </span>
        </div>
      </div>

      <div className="pomo__controls">
        <button type="button" className="pomo__btn" onClick={reset} title="重置计时" aria-label="重置计时">
          ↺
        </button>
        <button
          type="button"
          className="pomo__btn pomo__btn--main"
          onClick={toggle}
          title={running ? '暂停' : '开始'}
          aria-label={running ? '暂停计时' : '开始计时'}
        >
          <PlayIcon paused={!running} />
        </button>
        <button type="button" className="pomo__btn" onClick={skip} title="跳到下一阶段" aria-label="跳到下一阶段">
          <SkipIcon />
        </button>
      </div>

      {panelOpen && (
        <div className="pomo__panel" role="dialog" aria-label="计时设置">
          <div className="pomo__panel-title">计时设置（分钟）</div>
          {rows.map((row) => (
            <div key={row.key} className="pomo__row">
              <span className="pomo__row-label">{row.label}</span>
              <button
                type="button"
                className="pomo__step"
                aria-label={`减少${row.label}时长`}
                onClick={() => stepDuration(row.key, -1)}
              >
                −
              </button>
              <span className="pomo__num">{row.value}</span>
              <button
                type="button"
                className="pomo__step"
                aria-label={`增加${row.label}时长`}
                onClick={() => stepDuration(row.key, 1)}
              >
                ＋
              </button>
            </div>
          ))}
          <label className="pomo__zen">
            <input
              type="checkbox"
              checked={zen}
              onChange={(event) => updateSettings({ zen: event.target.checked })}
            />
            <span>专注时淡化其他组件</span>
          </label>
          <div className="pomo__hint">每完成 {CYCLE_LENGTH} 个专注后进入长休</div>
        </div>
      )}
    </div>
  );
}
