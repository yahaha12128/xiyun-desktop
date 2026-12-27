import { create } from 'zustand';

interface FocusState {
  /**
   * 正在要求“专注”的组件实例 id 列表。
   * 用集合而不是单一 owner：番茄钟禅模式和快捷开关的专注可能同时开启，
   * 任意一个退出只移除自己，不会误关另一个。
   */
  owners: string[];
  setFocus: (owner: string) => void;
  release: (owner: string) => void;
  clear: () => void;
}

/** 桌面级专注状态：激活时除发起者外的组件淡化并暂停指针事件 */
export const useFocusStore = create<FocusState>((set) => ({
  owners: [],
  setFocus: (owner) =>
    set((state) => (state.owners.includes(owner) ? state : { owners: [...state.owners, owner] })),
  release: (owner) =>
    set((state) =>
      state.owners.includes(owner)
        ? { owners: state.owners.filter((item) => item !== owner) }
        : state,
    ),
  clear: () => set({ owners: [] }),
}));
