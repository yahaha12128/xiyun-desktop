import type { WidgetDef } from '@/core/registry/types';
import { Quick, type QuickSettings } from './Quick';

export const def: WidgetDef<QuickSettings> = {
  id: 'quick',
  name: '控制中心',
  description: '系统音量滑块、静音、锁屏、睡眠、重启与关机（危险动作需二次确认），可自定义显示的系统入口',
  defaultSize: { w: 4, h: 3 },
  minSize: { w: 4, h: 3 },
  maxSize: { w: 4, h: 4 },
  Component: Quick,
};
