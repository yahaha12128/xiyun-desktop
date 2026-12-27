import { BACKUP_KIND, BACKUP_VERSION, type BackupBundle } from '@shared/backup';
import { useAgendaStore } from '@/core/agenda/store';
import { useLayoutStore } from '@/core/layout/store';
import { useSettingsStore } from '@/core/settings/store';

/** 把当前布局 / 日程 / 外观 / 主进程偏好打包成统一备份包（手动导出与自动备份共用） */
export function buildBackupBundle(): BackupBundle {
  const settings = useSettingsStore.getState();
  return {
    kind: BACKUP_KIND,
    version: BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
    layout: useLayoutStore.getState().doc,
    agenda: useAgendaStore.getState().events,
    settings: {
      theme: settings.theme,
      accent: settings.accent,
      accentAuto: settings.accentAuto,
      glassBlur: settings.glassBlur,
      wallpaper: settings.wallpaper,
      wallpaperCustom: settings.wallpaperCustom,
      workStart: settings.workStart,
      workLunchStart: settings.workLunchStart,
      workLunchEnd: settings.workLunchEnd,
      workEnd: settings.workEnd,
      openMode: settings.openMode,
      edgeHide: settings.edgeHide,
      fullscreenAutoHide: settings.fullscreenAutoHide,
      shortcuts: settings.shortcuts,
      aiBaseUrl: settings.aiBaseUrl,
      aiModel: settings.aiModel,
      updateFeedUrl: settings.updateFeedUrl,
    },
    prefs: {
      panelWidth: settings.panelWidth,
      weatherCity: settings.weatherCity,
      panelEdge: settings.panelEdge,
      displayId: settings.displayId,
    },
  };
}
