import { create } from 'zustand';
import type { DataSnapshot } from '@shared/ipc';
import { useIconStore } from '@/core/apps/icons';
import { api } from './api';

interface DataState {
  snapshot: DataSnapshot;
}

export const useDataStore = create<DataState>(() => ({
  snapshot: { system: null, weather: null, apps: [] },
}));

export function useData(): DataSnapshot {
  return useDataStore((s) => s.snapshot);
}

function accept(snapshot: DataSnapshot): void {
  useDataStore.setState({ snapshot });
  useIconStore.getState().setIcons(snapshot.apps);
}

/** 订阅主进程推送的数据快照，返回取消函数 */
export function initDataStream(): () => void {
  const off = api.onData((snapshot) => accept(snapshot));
  void api
    .invoke('data:snapshot')
    .then((snapshot) => accept(snapshot))
    .catch(() => undefined);
  return off;
}
