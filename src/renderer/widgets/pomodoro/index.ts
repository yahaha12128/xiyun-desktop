import type { WidgetDef } from '@/core/registry/types';
import { Pomodoro, type PomodoroSettings } from './Pomodoro';

export const def: WidgetDef<PomodoroSettings> = {
  id: 'pomodoro',
  name: '番茄钟',
  description: '专注 / 短休 / 长休计时，专注时自动淡化其他组件，结束响铃提醒',
  defaultSize: { w: 2, h: 2 },
  minSize: { w: 2, h: 2 },
  maxSize: { w: 4, h: 4 },
  Component: Pomodoro,
};
