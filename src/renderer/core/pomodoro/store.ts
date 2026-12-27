import { create } from 'zustand';
import {
  CYCLE_LENGTH,
  DEFAULT_DURATIONS,
  clampMinutes,
  nextMode,
  type Durations,
  type PomodoroMode,
} from './model';

export const POMODORO_STORAGE_KEY = 'fudao.pomodoro';

interface PomodoroState {
  mode: PomodoroMode;
  running: boolean;
  /** 剩余秒数（每 250ms 根据 endAt 校准，避免定时器漂移） */
  remaining: number;
  endAt: number | null;
  durations: Durations;
  /** 今天完成的专注次数（按本地日期归零，跨重启保留） */
  completedToday: number;
  completedDate: string;
  /** 本轮已完成的专注次数（0..4），满 4 次进入长休 */
  cycleFocus: number;
  /** 每完成一个阶段自增，组件据此弹提示与响铃 */
  completedSeq: number;
  lastCompleted: PomodoroMode | null;
  toggle: () => void;
  pause: () => void;
  setMode: (mode: PomodoroMode) => void;
  reset: () => void;
  skip: () => void;
  tick: () => void;
  complete: () => void;
  syncDurations: (durations: Durations) => void;
}

interface PersistedPomodoro {
  mode: PomodoroMode;
  running: boolean;
  remaining: number;
  endAt: number | null;
  cycleFocus: number;
  completedToday: number;
  completedDate: string;
}

function todayKey(): string {
  const now = new Date();
  return `${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}`;
}

function storage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

function readSaved(): Partial<PersistedPomodoro> | null {
  try {
    const store = storage();
    if (!store) return null;
    const raw = store.getItem(POMODORO_STORAGE_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw) as Partial<PersistedPomodoro>;
    if (!data || typeof data !== 'object') return null;
    const out: Partial<PersistedPomodoro> = {};
    if (data.mode === 'focus' || data.mode === 'short' || data.mode === 'long') out.mode = data.mode;
    if (typeof data.running === 'boolean') out.running = data.running;
    if (typeof data.remaining === 'number' && Number.isFinite(data.remaining)) {
      out.remaining = Math.max(0, Math.floor(data.remaining));
    }
    if (typeof data.endAt === 'number' && Number.isFinite(data.endAt)) out.endAt = data.endAt;
    if (typeof data.cycleFocus === 'number' && Number.isFinite(data.cycleFocus)) {
      out.cycleFocus = Math.min(CYCLE_LENGTH, Math.max(0, Math.floor(data.cycleFocus)));
    }
    if (typeof data.completedToday === 'number' && Number.isFinite(data.completedToday)) {
      out.completedToday = Math.max(0, Math.floor(data.completedToday));
    }
    if (typeof data.completedDate === 'string') out.completedDate = data.completedDate;
    return out;
  } catch {
    return null;
  }
}

function save(state: PomodoroState): void {
  try {
    const store = storage();
    if (!store) return;
    const data: PersistedPomodoro = {
      mode: state.mode,
      running: state.running,
      remaining: state.remaining,
      endAt: state.endAt,
      cycleFocus: state.cycleFocus,
      completedToday: state.completedToday,
      completedDate: state.completedDate,
    };
    store.setItem(POMODORO_STORAGE_KEY, JSON.stringify(data));
  } catch {
    /* 存储不可用时只保留内存状态 */
  }
}

let timer: ReturnType<typeof setInterval> | null = null;

function stopTimer(): void {
  if (timer !== null) {
    clearInterval(timer);
    timer = null;
  }
}

function ensureTimer(): void {
  if (timer !== null) return;
  timer = setInterval(() => usePomodoroStore.getState().tick(), 250);
}

const saved = readSaved();
const today = todayKey();
const initialMode: PomodoroMode = saved?.mode ?? 'focus';

export const usePomodoroStore = create<PomodoroState>((set, get) => ({
  mode: initialMode,
  running: saved?.running === true && typeof saved.endAt === 'number',
  remaining: saved?.remaining ?? DEFAULT_DURATIONS[initialMode] * 60,
  endAt: saved?.endAt ?? null,
  durations: { ...DEFAULT_DURATIONS },
  completedToday: saved?.completedDate === today ? (saved.completedToday ?? 0) : 0,
  completedDate: today,
  cycleFocus: saved?.cycleFocus ?? 0,
  completedSeq: 0,
  lastCompleted: null,

  toggle: () => {
    const { running, remaining, durations, mode } = get();
    if (running) {
      get().pause();
      return;
    }
    const secs = remaining > 0 ? remaining : durations[mode] * 60;
    set({ running: true, remaining: secs, endAt: Date.now() + secs * 1000 });
    save(get());
    ensureTimer();
  },

  pause: () => {
    const { endAt } = get();
    stopTimer();
    const remaining = endAt !== null ? Math.max(0, Math.ceil((endAt - Date.now()) / 1000)) : get().remaining;
    set({ running: false, endAt: null, remaining });
    save(get());
  },

  setMode: (mode) => {
    stopTimer();
    set({ mode, running: false, endAt: null, remaining: get().durations[mode] * 60 });
    save(get());
  },

  reset: () => {
    stopTimer();
    const { mode, durations } = get();
    set({ running: false, endAt: null, remaining: durations[mode] * 60 });
    save(get());
  },

  skip: () => {
    stopTimer();
    const { mode, cycleFocus, durations } = get();
    // 跳过不算完成：专注跳过只进短休；跳过长休则本轮重新开始
    const next: PomodoroMode = mode === 'focus' ? 'short' : 'focus';
    const cycle = mode === 'long' ? 0 : cycleFocus;
    set({ mode: next, running: false, endAt: null, remaining: durations[next] * 60, cycleFocus: cycle });
    save(get());
  },

  tick: () => {
    const { running, endAt } = get();
    if (!running || endAt === null) return;
    const remain = Math.max(0, Math.ceil((endAt - Date.now()) / 1000));
    if (remain <= 0) {
      get().complete();
      return;
    }
    if (remain !== get().remaining) set({ remaining: remain });
  },

  complete: () => {
    stopTimer();
    const { mode, durations, completedDate, completedToday, cycleFocus, completedSeq } = get();
    const nowKey = todayKey();
    const base = completedDate === nowKey ? completedToday : 0;
    let cycle = cycleFocus;
    if (mode === 'focus') cycle = Math.min(CYCLE_LENGTH, cycleFocus + 1);
    else if (mode === 'long') cycle = 0;
    const next = nextMode(mode, cycle);
    set({
      running: false,
      endAt: null,
      mode: next,
      remaining: durations[next] * 60,
      completedToday: mode === 'focus' ? base + 1 : base,
      completedDate: nowKey,
      cycleFocus: cycle,
      completedSeq: completedSeq + 1,
      lastCompleted: mode,
    });
    save(get());
  },

  syncDurations: (next) => {
    const durations: Durations = {
      focus: clampMinutes('focus', next.focus),
      short: clampMinutes('short', next.short),
      long: clampMinutes('long', next.long),
    };
    const { durations: prev, running, mode } = get();
    const same = prev.focus === durations.focus && prev.short === durations.short && prev.long === durations.long;
    if (same) return;
    set({
      durations,
      ...(running ? {} : { remaining: durations[mode] * 60 }),
    });
  },
}));

/** 启动时恢复计时：关闭期间已到点的直接结算，仍在倒计时的重新接上定时器 */
function restoreTimer(): void {
  const state = usePomodoroStore.getState();
  if (!state.running || state.endAt === null) {
    if (state.running) usePomodoroStore.setState({ running: false });
    return;
  }
  const remain = Math.ceil((state.endAt - Date.now()) / 1000);
  if (remain <= 0) {
    state.complete();
    return;
  }
  usePomodoroStore.setState({ remaining: remain });
  ensureTimer();
}

restoreTimer();
