import type { WidgetDef } from '@/core/registry/types';
import { Todo, type TodoSettings } from './Todo';

export const def: WidgetDef<TodoSettings> = {
  id: 'todo',
  name: '待办清单',
  description: '快速记录待办、勾选完成，最多标记 3 件「今日重点」',
  defaultSize: { w: 4, h: 2 },
  minSize: { w: 2, h: 2 },
  maxSize: { w: 4, h: 4 },
  Component: Todo,
};
