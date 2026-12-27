import { z } from 'zod';
import { parseLayout, type LayoutDoc } from './schema';

/** 统一备份包：布局、日程、外观与行为偏好、主进程偏好都在一个 JSON 里 */
export const BACKUP_KIND = 'fudao-backup';
export const BACKUP_VERSION = 1;

const timeOfDay = z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/);

/** 与 src/renderer/widgets/calendar/model.ts 的 CalendarEvent 结构一致 */
export const backupEventSchema = z.object({
  id: z.string().min(1),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  time: timeOfDay.optional(),
  title: z.string().min(1).max(80),
  repeat: z.enum(['daily', 'weekly']).optional(),
  skipDates: z.array(z.string().regex(/^\d{4}-\d{2}-\d{2}$/)).optional(),
});

/** 与 core/settings/store.ts 的持久化字段一致；全部可选，方便兼容旧备份 */
export const backupSettingsSchema = z.object({
  theme: z.enum(['system', 'dark', 'light']).optional(),
  accent: z.enum(['blue', 'violet', 'teal', 'amber', 'rose']).optional(),
  accentAuto: z.boolean().optional(),
  glassBlur: z.number().min(0).max(40).optional(),
  wallpaper: z.enum(['aurora', 'sunset', 'ocean', 'blossom', 'forest', 'graphite', 'transparent', 'liquidglass', 'custom']).optional(),
  wallpaperCustom: z.string().nullable().optional(),
  workStart: timeOfDay.optional(),
  workLunchStart: timeOfDay.optional(),
  workLunchEnd: timeOfDay.optional(),
  workEnd: timeOfDay.optional(),
  openMode: z.enum(['single', 'double']).optional(),
  edgeHide: z.boolean().optional(),
  fullscreenAutoHide: z.boolean().optional(),
  shortcuts: z
    .object({
      toggle: z.string().max(48),
      screenshot: z.string().max(48),
      record: z.string().max(48),
      mute: z.string().max(48),
    })
    .optional(),
  aiBaseUrl: z.string().max(300).optional(),
  aiModel: z.string().max(120).optional(),
  updateFeedUrl: z.string().max(300).optional(),
});

export const backupPrefsSchema = z.object({
  panelWidth: z.enum(['compact', 'standard', 'wide']).optional(),
  weatherCity: z.string().max(24).optional(),
  panelEdge: z.enum(['left', 'right']).optional(),
  displayId: z.string().max(32).optional(),
});

export const backupBundleSchema = z.object({
  kind: z.literal(BACKUP_KIND),
  version: z.literal(BACKUP_VERSION),
  exportedAt: z.string().optional(),
  /** 原始布局对象，导入时交给 parseLayout 迁移 / 校验 */
  layout: z.unknown(),
  agenda: z.array(backupEventSchema).default([]),
  settings: backupSettingsSchema.optional(),
  prefs: backupPrefsSchema.optional(),
});

export type BackupEvent = z.infer<typeof backupEventSchema>;
export type BackupSettings = z.infer<typeof backupSettingsSchema>;
export type BackupPrefs = z.infer<typeof backupPrefsSchema>;
export type BackupBundle = z.infer<typeof backupBundleSchema>;

export interface ParsedBackup {
  bundle: BackupBundle;
  layout: LayoutDoc;
}

function isRecord(raw: unknown): raw is Record<string, unknown> {
  return !!raw && typeof raw === 'object' && !Array.isArray(raw);
}

/** 是统一备份包还是旧版纯布局 JSON */
export function isBackupBundle(raw: unknown): boolean {
  return isRecord(raw) && raw.kind === BACKUP_KIND;
}

/** 解析统一备份包：布局走 parseLayout（含旧版本迁移），其余部分用 zod 校验 */
export function parseBackup(raw: unknown): ParsedBackup | null {
  if (!isRecord(raw)) return null;
  const parsed = backupBundleSchema.safeParse(raw);
  if (!parsed.success) return null;
  const layout = parseLayout(parsed.data.layout);
  if (!layout) return null;
  return { bundle: parsed.data, layout };
}
