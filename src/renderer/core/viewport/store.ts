import { create } from 'zustand';

interface ViewportState {
  /** 面板展开宽度（像素） */
  width: number;
  /** 面板高度（像素） */
  height: number;
  setPanelSize: (width: number, height: number) => void;
}

function applyCss(width: number, height: number): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.style.setProperty('--panel-w', `${width}px`);
  root.style.setProperty('--panel-h', `${height}px`);
}

/**
 * 面板尺寸。主进程通过 panel:info / panel:update 告知展开尺寸；
 * 贴边隐藏时窗口临时缩成细条，这里始终保持展开尺寸，不会重新排版。
 */
export const useViewportStore = create<ViewportState>((set) => ({
  width: 640,
  height: 1410,
  setPanelSize: (width, height) => {
    applyCss(width, height);
    set({ width, height });
  },
}));

applyCss(640, 1410);
