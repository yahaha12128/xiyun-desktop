import type { ComponentType } from 'react';
import type { DataKey } from '@shared/ipc';
import type { WidgetInstance } from '@shared/schema';

export interface WidgetProps<S = Record<string, unknown>> {
  instance: WidgetInstance;
  cols: number;
  rows: number;
  updateSettings: (patch: Partial<S>) => void;
}

/**
 * 组件契约：每个 widgets/<id>/index.ts 导出一个 WidgetDef。
 * 注册表通过 import.meta.glob 自动收集，新增组件不需要改任何清单。
 */
export interface WidgetDef<S = any> {
  id: string;
  name: string;
  description?: string;
  /** 默认尺寸，单位是栅格格数 */
  defaultSize: { w: number; h: number };
  minSize?: { w: number; h: number };
  maxSize?: { w: number; h: number };
  /** 建议刷新周期（毫秒），仅作声明，实际刷新由主进程 provider 控制 */
  refreshMs?: number;
  useData?: DataKey[];
  Component: ComponentType<WidgetProps<S>>;
}
