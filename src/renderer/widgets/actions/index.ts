import type { WidgetDef } from '@/core/registry/types';
import { QuickActions } from './QuickActions';

export const def: WidgetDef = {
  id: 'actions',
  name: '快捷指令',
  description: '把常用网址、文件夹或程序收成一个个按钮，点一下直达',
  defaultSize: { w: 2, h: 2 },
  minSize: { w: 2, h: 2 },
  maxSize: { w: 4, h: 4 },
  Component: QuickActions,
};
