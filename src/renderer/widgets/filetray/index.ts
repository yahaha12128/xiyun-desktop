import type { WidgetDef } from '@/core/registry/types';
import { FileTray } from './FileTray';

export const def: WidgetDef = {
  id: 'filetray',
  name: '文件暂存',
  description: '把文件或文件夹拖进来临时放一放，点一下直接打开',
  defaultSize: { w: 2, h: 2 },
  minSize: { w: 2, h: 2 },
  maxSize: { w: 4, h: 4 },
  Component: FileTray,
};
