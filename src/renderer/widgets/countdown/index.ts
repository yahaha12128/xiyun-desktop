import type { WidgetDef } from '@/core/registry/types';
import { Countdown } from './Countdown';

export const def: WidgetDef = {
  id: 'countdown',
  name: '倒计时',
  description: '距离重要日子还有多久，精确到秒',
  defaultSize: { w: 2, h: 2 },
  minSize: { w: 2, h: 2 },
  maxSize: { w: 4, h: 4 },
  Component: Countdown,
};
