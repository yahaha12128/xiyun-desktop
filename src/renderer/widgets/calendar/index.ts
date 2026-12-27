import type { WidgetDef } from '@/core/registry/types';
import { Calendar, type CalendarSettings } from './Calendar';

export const def: WidgetDef<CalendarSettings> = {
  id: 'calendar',
  name: '日历日程',
  description: '月历与当日日程，点选日期即可添加带时间的安排',
  defaultSize: { w: 4, h: 3 },
  minSize: { w: 4, h: 3 },
  maxSize: { w: 4, h: 4 },
  Component: Calendar,
};
