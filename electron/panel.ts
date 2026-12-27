import { screen } from 'electron';
import type { PanelEdge, PanelInfo, PanelWidth } from '../src/shared/ipc';

/** 贴边隐藏收起后留在屏幕边缘的细条宽度 */
export const COLLAPSED_WIDTH = 26;

export interface PanelBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface PanelMetrics {
  /** 展开时贴住屏幕左 / 右缘的完整面板 */
  expanded: PanelBounds;
  /** 贴边隐藏：只剩贴在屏幕边缘的一条窄窗口 */
  collapsed: PanelBounds;
  info: PanelInfo;
}

/** 三档宽度：窄（约屏宽 1/5）/ 标准（约 1/4）/ 宽（约 1/3），并各自夹在可读区间内 */
export function panelWidthFor(displayWidth: number, mode: PanelWidth = 'standard'): number {
  if (mode === 'compact') {
    return Math.max(300, Math.min(420, Math.round(displayWidth / 5)));
  }
  if (mode === 'wide') {
    return Math.max(420, Math.min(960, Math.round(displayWidth / 3)));
  }
  return Math.max(300, Math.min(760, Math.round(displayWidth / 4)));
}

/** 当前应贴在哪块屏：指定 displayId 存在就用它，否则回退主屏 */
export function pickDisplay(displayId = ''): Electron.Display {
  const all = screen.getAllDisplays();
  const hit = displayId ? all.find((item) => String(item.id) === displayId) : null;
  return hit ?? screen.getPrimaryDisplay();
}

/** 给设置页显示器下拉框用 */
export function displayList(): Array<{ id: string; label: string; primary: boolean; width: number; height: number }> {
  const primary = screen.getPrimaryDisplay();
  const all = screen.getAllDisplays();
  return all.map((display, index) => ({
    id: String(display.id),
    label:
      display.id === primary.id
        ? `主屏（${display.bounds.width}×${display.bounds.height}）`
        : `屏幕 ${index + 1}（${display.bounds.width}×${display.bounds.height}）`,
    primary: display.id === primary.id,
    width: display.bounds.width,
    height: display.bounds.height,
  }));
}

/**
 * 侧拉面板尺寸：高度铺满所选显示器的工作区（任务栏之上），贴左缘或右缘。
 * 宽度按档位取整屏宽的比例；窗口创建后可通过 panel:set-width / panel:set-edge / panel:set-display 调整。
 */
export function panelMetrics(
  mode: PanelWidth = 'standard',
  edge: PanelEdge = 'right',
  displayId = '',
): PanelMetrics {
  const display = pickDisplay(displayId);
  const work = display.workArea;
  const width = panelWidthFor(display.bounds.width, mode);
  const height = work.height;
  const expanded: PanelBounds = {
    x: edge === 'left' ? work.x : work.x + work.width - width,
    y: work.y,
    width,
    height,
  };
  const collapsed: PanelBounds = {
    x: edge === 'left' ? work.x : work.x + work.width - COLLAPSED_WIDTH,
    y: work.y,
    width: COLLAPSED_WIDTH,
    height,
  };
  return {
    expanded,
    collapsed,
    info: {
      width,
      height,
      collapsedWidth: COLLAPSED_WIDTH,
      collapsed: false,
      widthMode: mode,
      edge,
      displayId: String(display.id),
    },
  };
}
