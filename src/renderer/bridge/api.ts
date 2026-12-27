import type { DesktopApi } from '@shared/ipc';
import { createMockApi } from './mock';

export const api: DesktopApi =
  typeof window !== 'undefined' && window.desktop ? window.desktop : createMockApi();
