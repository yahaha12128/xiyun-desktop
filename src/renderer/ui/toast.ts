import { create } from 'zustand';

export type ToastTone = 'info' | 'success' | 'error';

export interface ToastAction {
  label: string;
  onClick: () => void;
}

export interface ToastItem {
  id: number;
  message: string;
  tone: ToastTone;
  action?: ToastAction;
}

interface ToastOptions {
  tone?: ToastTone;
  action?: ToastAction;
  duration?: number;
}

interface ToastState {
  toasts: ToastItem[];
  push: (item: ToastItem) => void;
  dismiss: (id: number) => void;
}

let nextId = 1;
const timers = new Map<number, ReturnType<typeof setTimeout>>();

/** 轻量提示条：可带一个操作（如「撤销」），最多同时保留 3 条 */
export const useToastStore = create<ToastState>((set) => ({
  toasts: [],
  push: (item) => set((state) => ({ toasts: [...state.toasts.slice(-2), item] })),
  dismiss: (id) => set((state) => ({ toasts: state.toasts.filter((t) => t.id !== id) })),
}));

export function dismissToast(id: number): void {
  const timer = timers.get(id);
  if (timer) {
    clearTimeout(timer);
    timers.delete(id);
  }
  useToastStore.getState().dismiss(id);
}

export function toast(message: string, options: ToastOptions = {}): number {
  const id = nextId;
  nextId += 1;
  const { tone = 'info', action, duration = action ? 5000 : 3200 } = options;
  useToastStore.getState().push({ id, message, tone, action });
  const timer = setTimeout(() => {
    timers.delete(id);
    useToastStore.getState().dismiss(id);
  }, duration);
  timers.set(id, timer);
  return id;
}
