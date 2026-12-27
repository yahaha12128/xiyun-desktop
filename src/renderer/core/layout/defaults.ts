import type { LayoutDoc, WidgetInstance, WidgetSection } from '@shared/schema';
import { LAYOUT_VERSION } from '@shared/schema';

let seq = 0;

export function newId(prefix = 'w'): string {
  seq += 1;
  return `${prefix}_${Date.now().toString(36)}_${seq.toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

/** 哪些类型的组件默认放在「今天」段（其余放「工具」段） */
export const TODAY_WIDGET_TYPES = new Set(['todo', 'calendar']);

export function defaultSectionFor(type: string): WidgetSection {
  return TODAY_WIDGET_TYPES.has(type) ? 'today' : 'tools';
}

function card(
  type: string,
  span: 1 | 2,
  settings: Record<string, unknown> = {},
  section: WidgetSection = defaultSectionFor(type),
): WidgetInstance {
  return { id: newId(type), type, section, span, settings };
}

/**
 * M5 纵向流默认布局：
 * - 此刻（时间 / 日期 / 天气 / 下班进度）固定在顶部，不是组件；
 * - 今天：待办卡（含下一个日程）；
 * - 工具：音乐（整行）、番茄钟 + 便签（并排半宽）、控制中心（整行）；
 * - 手边图标来自桌面同步，由 syncDesktop 整理。
 */
export function createDefaultLayout(): LayoutDoc {
  return {
    version: LAYOUT_VERSION,
    widgets: [
      card('todo', 2),
      card('music', 2),
      card('pomodoro', 1),
      card('notes', 1),
      card('quick', 2),
    ],
    apps: [],
    appsSeeded: false,
  };
}

/** 统一的组件分组顺序：今天段在前，工具段在后（段内保持相对顺序） */
export function groupWidgets(widgets: WidgetInstance[]): WidgetInstance[] {
  return [
    ...widgets.filter((w) => w.section === 'today'),
    ...widgets.filter((w) => w.section === 'tools'),
  ];
}
