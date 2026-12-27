import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { POMODORO_STORAGE_KEY } from './store';

function todayKey(): string {
  const now = new Date();
  return `${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}`;
}

let map: Map<string, string>;

beforeEach(() => {
  vi.resetModules();
  map = new Map();
  (globalThis as unknown as { localStorage: Storage }).localStorage = {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      map.set(key, String(value));
    },
    removeItem: (key: string) => {
      map.delete(key);
    },
    clear: () => map.clear(),
    key: (index: number) => [...map.keys()][index] ?? null,
    get length() {
      return map.size;
    },
  } as Storage;
});

afterEach(() => {
  delete (globalThis as unknown as { localStorage?: Storage }).localStorage;
});

describe('番茄钟 store', () => {
  it('完成 4 个专注后进入长休，今日计数同步累加并持久化', async () => {
    const { usePomodoroStore } = await import('./store');
    const store = usePomodoroStore;
    store.getState().toggle();
    try {
      for (let round = 1; round <= 4; round += 1) {
        store.setState({ running: true, endAt: Date.now() - 5 });
        store.getState().tick();
        expect(store.getState().completedToday).toBe(round);
        expect(store.getState().cycleFocus).toBe(round);
        expect(store.getState().mode).toBe(round === 4 ? 'long' : 'short');
        if (round < 4) {
          store.getState().toggle();
          store.setState({ running: true, endAt: Date.now() - 5 });
          store.getState().tick();
          expect(store.getState().mode).toBe('focus');
          expect(store.getState().completedToday).toBe(round);
        }
      }
      const saved = JSON.parse(map.get(POMODORO_STORAGE_KEY) ?? '{}');
      expect(saved.completedToday).toBe(4);
      expect(saved.mode).toBe('long');
    } finally {
      store.getState().pause();
    }
  });

  it('长休结束后本轮归零，回到专注', async () => {
    const { usePomodoroStore } = await import('./store');
    const store = usePomodoroStore;
    store.setState({ mode: 'long', cycleFocus: 4 });
    store.getState().toggle();
    try {
      store.setState({ running: true, endAt: Date.now() - 5 });
      store.getState().tick();
      expect(store.getState().mode).toBe('focus');
      expect(store.getState().cycleFocus).toBe(0);
      expect(store.getState().completedToday).toBe(0);
    } finally {
      store.getState().pause();
    }
  });

  it('重启后恢复今日完成数与正在运行的倒计时', async () => {
    map.set(
      POMODORO_STORAGE_KEY,
      JSON.stringify({
        mode: 'focus',
        running: true,
        remaining: 90,
        endAt: Date.now() + 90_000,
        cycleFocus: 2,
        completedToday: 3,
        completedDate: todayKey(),
      }),
    );
    const { usePomodoroStore } = await import('./store');
    const state = usePomodoroStore.getState();
    expect(state.completedToday).toBe(3);
    expect(state.cycleFocus).toBe(2);
    expect(state.running).toBe(true);
    expect(state.remaining).toBeGreaterThan(80);
    expect(state.remaining).toBeLessThanOrEqual(90);
    usePomodoroStore.getState().pause();
  });

  it('关闭期间已到点的专注在恢复时自动结算，跨天的今日计数归零', async () => {
    map.set(
      POMODORO_STORAGE_KEY,
      JSON.stringify({
        mode: 'focus',
        running: true,
        remaining: 20,
        endAt: Date.now() - 1000,
        cycleFocus: 0,
        completedToday: 5,
        completedDate: '2000-1-1',
      }),
    );
    const { usePomodoroStore } = await import('./store');
    const state = usePomodoroStore.getState();
    expect(state.running).toBe(false);
    expect(state.mode).toBe('short');
    expect(state.completedToday).toBe(1);
    expect(state.cycleFocus).toBe(1);
  });
});
