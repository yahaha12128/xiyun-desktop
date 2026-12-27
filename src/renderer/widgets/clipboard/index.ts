import type { WidgetDef } from '@/core/registry/types';
import { Clipboard } from './Clipboard';

export const def: WidgetDef = {
  id: 'clipboard',
  name: '剪贴板',
  description: '自动记录最近复制的文字，点击即可重新复制，可置顶 / 暂停',
  defaultSize: { w: 2, h: 2 },
  minSize: { w: 2, h: 2 },
  maxSize: { w: 4, h: 4 },
  Component: Clipboard,
};
