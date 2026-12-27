import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { CalendarEvent } from '@/widgets/calendar/model';

interface AgendaState {
  events: CalendarEvent[];
  add: (event: CalendarEvent) => void;
  remove: (id: string) => void;
  /** 合并进一批日程（按 id 去重；用于旧布局迁移与撤销） */
  merge: (incoming: CalendarEvent[]) => void;
  /** 导入备份时整体替换日程 */
  replace: (events: CalendarEvent[]) => void;
  /** 编辑日程（改时间 / 标题 / 重复规则） */
  update: (id: string, patch: Partial<Omit<CalendarEvent, 'id'>>) => void;
}

/**
 * 全局日程（今天卡片的「下一个日程」与日历组件共用）。
 * 与组件实例解耦：移除日历组件不会丢日程，M4 旧布局里存在组件 settings 的日程会自动迁移进来。
 */
export const useAgendaStore = create<AgendaState>()(
  persist(
    (set) => ({
      events: [],
      add: (event) => set((state) => ({ events: [...state.events, event] })),
      remove: (id) => set((state) => ({ events: state.events.filter((event) => event.id !== id) })),
      merge: (incoming) =>
        set((state) => {
          if (!incoming.length) return state;
          const ids = new Set(state.events.map((event) => event.id));
          const extra = incoming.filter((event) => !ids.has(event.id));
          return extra.length ? { events: [...state.events, ...extra] } : state;
        }),
      replace: (events) => set({ events }),
      update: (id, patch) =>
        set((state) => ({
          events: state.events.map((event) => (event.id === id ? { ...event, ...patch } : event)),
        })),
    }),
    {
      name: 'fudao.agenda',
      partialize: (state) => ({ events: state.events }),
    },
  ),
);
