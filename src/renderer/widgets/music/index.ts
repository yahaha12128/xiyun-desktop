import type { WidgetDef } from '@/core/registry/types';
import { Music, type MusicSettings } from './Music';

export const def: WidgetDef<MusicSettings> = {
  id: 'music',
  name: '音乐控制',
  description: '通过系统媒体键控制网易云、QQ 音乐、Spotify 或浏览器里正在播放的音乐',
  defaultSize: { w: 4, h: 2 },
  minSize: { w: 4, h: 2 },
  maxSize: { w: 4, h: 3 },
  Component: Music,
};
