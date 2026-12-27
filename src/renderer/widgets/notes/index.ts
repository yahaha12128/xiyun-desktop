import type { WidgetDef } from '@/core/registry/types';
import { Notes, type NotesSettings } from './Notes';

export const def: WidgetDef<NotesSettings> = {
  id: 'notes',
  name: '便签',
  description: '多张便签随写随存，统一纸面配色，只用一点强调色区分',
  defaultSize: { w: 2, h: 2 },
  minSize: { w: 2, h: 2 },
  maxSize: { w: 4, h: 4 },
  Component: Notes,
};
