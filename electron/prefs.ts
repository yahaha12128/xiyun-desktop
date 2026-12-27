import { app } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import type { AppPrefs, PanelEdge, PanelWidth } from '../src/shared/ipc';

const DEFAULT_PREFS: AppPrefs = {
  panelWidth: 'standard',
  weatherCity: '',
  panelEdge: 'right',
  displayId: '',
  displayProfiles: {},
};
const WIDTHS: PanelWidth[] = ['compact', 'standard', 'wide'];
const EDGES: PanelEdge[] = ['left', 'right'];

let cached: AppPrefs | null = null;

function prefsFile(): string {
  return path.join(app.getPath('userData'), 'prefs.json');
}

function sanitize(raw: unknown): AppPrefs {
  const src = (raw && typeof raw === 'object' ? raw : {}) as Partial<AppPrefs>;
  const panelWidth = WIDTHS.includes(src.panelWidth as PanelWidth)
    ? (src.panelWidth as PanelWidth)
    : DEFAULT_PREFS.panelWidth;
  const weatherCity =
    typeof src.weatherCity === 'string' ? src.weatherCity.trim().slice(0, 24) : DEFAULT_PREFS.weatherCity;
  const panelEdge = EDGES.includes(src.panelEdge as PanelEdge)
    ? (src.panelEdge as PanelEdge)
    : DEFAULT_PREFS.panelEdge;
  const displayId = typeof src.displayId === 'string' ? src.displayId.slice(0, 32) : DEFAULT_PREFS.displayId;
  const displayProfiles: Record<string, { panelWidth: PanelWidth; panelEdge: PanelEdge }> = {};
  const rawProfiles = (src as { displayProfiles?: unknown }).displayProfiles;
  if (rawProfiles && typeof rawProfiles === 'object') {
    for (const [key, value] of Object.entries(rawProfiles as Record<string, unknown>).slice(0, 24)) {
      if (!value || typeof value !== 'object' || typeof key !== 'string' || key.length > 32) continue;
      const item = value as { panelWidth?: unknown; panelEdge?: unknown };
      displayProfiles[key] = {
        panelWidth: WIDTHS.includes(item.panelWidth as PanelWidth)
          ? (item.panelWidth as PanelWidth)
          : DEFAULT_PREFS.panelWidth,
        panelEdge: EDGES.includes(item.panelEdge as PanelEdge)
          ? (item.panelEdge as PanelEdge)
          : DEFAULT_PREFS.panelEdge,
      };
    }
  }
  return { panelWidth, weatherCity, panelEdge, displayId, displayProfiles };
}

/** 读取主进程持有的窗口 / 天气偏好（userData/prefs.json） */
export function getPrefs(): AppPrefs {
  if (cached) return cached;
  try {
    cached = sanitize(JSON.parse(fs.readFileSync(prefsFile(), 'utf8')));
  } catch {
    cached = { ...DEFAULT_PREFS };
  }
  return cached;
}

/** 合并并落盘偏好 */
export function updatePrefs(patch: Partial<AppPrefs>): AppPrefs {
  const next = sanitize({ ...getPrefs(), ...patch });
  cached = next;
  try {
    fs.mkdirSync(app.getPath('userData'), { recursive: true });
    fs.writeFileSync(prefsFile(), JSON.stringify(next, null, 2), 'utf8');
  } catch {
    /* 写入失败不影响本次会话 */
  }
  return next;
}
