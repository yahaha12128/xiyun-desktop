import { create } from 'zustand';

interface UiState {
  settingsOpen: boolean;
  paletteOpen: boolean;
  /** 贴边隐藏：面板收成屏幕右缘的细条 */
  collapsed: boolean;
  settingsTab: 'appearance' | 'behavior' | 'ai' | 'shortcuts' | 'data' | 'about';
  setSettingsTab: (tab: UiState['settingsTab']) => void;
  setSettingsOpen: (open: boolean) => void;
  setPaletteOpen: (open: boolean) => void;
  togglePalette: () => void;
  toggleSettings: () => void;
  setCollapsed: (collapsed: boolean) => void;
}

/**
 * 全局弹层与面板状态：设置、全局搜索、贴边隐藏。
 * 设置与搜索互斥，避免模态层叠、Esc 一次关多个。
 */
export const useUiStore = create<UiState>((set) => ({
  settingsOpen: false,
  paletteOpen: false,
  collapsed: false,
  settingsTab: 'appearance',
  setSettingsTab: (settingsTab) => set({ settingsTab }),
  setSettingsOpen: (open) =>
    set(open ? { settingsOpen: true, paletteOpen: false } : { settingsOpen: false }),
  setPaletteOpen: (open) =>
    set(open ? { paletteOpen: true, settingsOpen: false } : { paletteOpen: false }),
  togglePalette: () =>
    set((state) =>
      state.paletteOpen ? { paletteOpen: false } : { paletteOpen: true, settingsOpen: false },
    ),
  toggleSettings: () =>
    set((state) =>
      state.settingsOpen ? { settingsOpen: false } : { settingsOpen: true, paletteOpen: false },
    ),
  setCollapsed: (collapsed) => set({ collapsed }),
}));
