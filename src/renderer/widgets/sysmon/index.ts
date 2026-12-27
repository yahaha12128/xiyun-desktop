import type { WidgetDef } from '@/core/registry/types';
import { SysMon } from './SysMon';

export const def: WidgetDef = {
  id: 'sysmon',
  name: '系统监控',
  description: 'CPU、内存、磁盘与实时网速',
  defaultSize: { w: 2, h: 2 },
  minSize: { w: 2, h: 2 },
  maxSize: { w: 4, h: 2 },
  refreshMs: 1500,
  useData: ['system'],
  Component: SysMon,
};
