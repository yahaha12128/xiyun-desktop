import { WALLPAPERS, isWallpaperId, wallpaperOf, type WallpaperId } from './wallpapers';

export type ThemeMode = 'system' | 'dark' | 'light';

export type AccentKey = 'blue' | 'violet' | 'teal' | 'amber' | 'rose';

/** 壁纸选择：6 组预设之一，或用户自选的本地图片 */
export type WallpaperChoice = Exclude<WallpaperId, 'custom'> | 'custom';

export interface AccentOption {
  key: AccentKey;
  label: string;
  /** 仅用于设置面板里的小色块，实际颜色由 tokens.css 的 data-accent 定义 */
  swatch: string;
}

export const ACCENTS: AccentOption[] = [
  { key: 'blue', label: '星蓝', swatch: '#5b88ff' },
  { key: 'violet', label: '暮紫', swatch: '#8f6bff' },
  { key: 'teal', label: '青碧', swatch: '#22b3a6' },
  { key: 'amber', label: '暖橙', swatch: '#e8a13a' },
  { key: 'rose', label: '玫粉', swatch: '#ec6a9c' },
];

/** 预设壁纸的主色倾向（给「强调色跟随壁纸」兜底，不依赖 canvas） */
const WALLPAPER_ACCENTS: Record<Exclude<WallpaperChoice, 'custom'>, AccentKey> = {
  aurora: 'violet',
  sunset: 'amber',
  ocean: 'teal',
  blossom: 'rose',
  forest: 'teal',
  graphite: 'blue',
  transparent: 'blue',
  liquidglass: 'violet',
};

export function accentForWallpaper(wallpaper: WallpaperChoice): AccentKey {
  return wallpaper === 'custom' ? 'blue' : WALLPAPER_ACCENTS[wallpaper] ?? 'blue';
}

/**
 * 从自定义壁纸里挑最接近的强调色：缩小采样 → 按色相加权统计 → 在 5 个预设强调色里选最贴近的。
 * 只挑色彩（s/l 过滤掉黑白灰），挑不到就回退星蓝。加载失败也回退。
 */
export function accentFromImage(dataUrl: string): Promise<AccentKey> {
  if (typeof document === 'undefined' || typeof Image === 'undefined') return Promise.resolve('blue');
  const TARGETS: Array<{ key: AccentKey; hue: number }> = [
    { key: 'blue', hue: 220 },
    { key: 'violet', hue: 270 },
    { key: 'teal', hue: 175 },
    { key: 'amber', hue: 38 },
    { key: 'rose', hue: 335 },
  ];
  return new Promise((resolve) => {
    const image = new Image();
    image.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        const size = 48;
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve('blue');
          return;
        }
        ctx.drawImage(image, 0, 0, size, size);
        const data = ctx.getImageData(0, 0, size, size).data;
        const score = new Map<AccentKey, number>(TARGETS.map((item) => [item.key, 0]));
        for (let i = 0; i < data.length; i += 4) {
          const r = data[i] / 255;
          const g = data[i + 1] / 255;
          const b = data[i + 2] / 255;
          const max = Math.max(r, g, b);
          const min = Math.min(r, g, b);
          const l = (max + min) / 2;
          const delta = max - min;
          if (delta < 0.02) continue;
          const s = delta / (1 - Math.abs(2 * l - 1));
          if (s < 0.2 || l < 0.12 || l > 0.88) continue;
          let h = 0;
          if (max === r) h = ((g - b) / delta) % 6;
          else if (max === g) h = (b - r) / delta + 2;
          else h = (r - g) / delta + 4;
          h = (h * 60 + 360) % 360;
          const weight = s * (1 - Math.abs(l - 0.5) * 1.2 + 0.25);
          for (const target of TARGETS) {
            const diff = Math.min(Math.abs(h - target.hue), 360 - Math.abs(h - target.hue));
            if (diff < 70) {
              score.set(target.key, (score.get(target.key) ?? 0) + weight / (1 + diff / 24));
            }
          }
        }
        let best: AccentKey = 'blue';
        let bestScore = 0;
        for (const target of TARGETS) {
          const value = score.get(target.key) ?? 0;
          if (value > bestScore) {
            bestScore = value;
            best = target.key;
          }
        }
        resolve(best);
      } catch {
        resolve('blue');
      }
    };
    image.onerror = () => resolve('blue');
    image.src = dataUrl;
  });
}

export interface Appearance {
  theme: ThemeMode;
  accent: AccentKey;
  /** 毛玻璃模糊半径（px），0 表示关闭背景模糊 */
  glassBlur: number;
  wallpaper: WallpaperChoice;
  /** 自定义壁纸（压缩后的 data URL），仅 wallpaper === 'custom' 时生效 */
  wallpaperCustom: string | null;
}

export const APPEARANCE_DEFAULTS: Appearance = {
  theme: 'system',
  accent: 'blue',
  glassBlur: 24,
  wallpaper: 'aurora',
  wallpaperCustom: null,
};

/** 系统当前是否偏好浅色 */
function prefersLightScheme(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia('(prefers-color-scheme: light)').matches
    : false;
}

/**
 * 首次启动的默认壁纸：跟随系统深浅色选同色调的预设（浅色 → 樱霞，深色 → 极光）。
 * 避免「浅色主题 + 深色壁纸」这种白卡片压在暗底上的发灰组合。
 */
export function defaultWallpaper(): WallpaperChoice {
  return prefersLightScheme() ? 'blossom' : 'aurora';
}

/**
 * 把外观设置写到根节点：tokens.css 通过 data-theme / data-accent / --glass-blur-px 响应，
 * 手机外壳通过 --wallpaper-bg 与 data-wall-tone 渲染壁纸和壁纸上的文字颜色。
 */
export function applyAppearance(appearance: Partial<Appearance>): void {
  if (typeof document === 'undefined') return;
  const merged = { ...APPEARANCE_DEFAULTS, ...appearance };
  const { theme, accent, glassBlur, wallpaper, wallpaperCustom } = merged;
  const root = document.documentElement;
  const resolved = theme === 'system' ? (prefersLightScheme() ? 'light' : 'dark') : theme;
  root.dataset.theme = resolved;
  root.dataset.accent = accent;
  const blur = Math.max(0, Math.min(40, Number.isFinite(glassBlur) ? glassBlur : 24));
  root.style.setProperty('--glass-blur-px', `${blur}px`);

  const presetId = isWallpaperId(wallpaper) ? wallpaper : 'aurora';
  const preset = wallpaperOf(presetId);
  const custom = wallpaper === 'custom' && wallpaperCustom ? wallpaperCustom : null;
  if (custom) {
    root.dataset.wallpaper = 'custom';
    root.dataset.wallTone = 'dark';
    root.style.setProperty('--wallpaper-bg', `url("${custom}") center / cover no-repeat`);
  } else {
    root.dataset.wallpaper = preset.id;
    root.dataset.wallTone = preset.tone;
    root.style.setProperty('--wallpaper-bg', preset.background);
  }
}

/** 在 React 挂载前同步读取本地缓存，避免首帧闪烁 */
export function loadStoredAppearance(): Appearance {
  try {
    const raw = localStorage.getItem('fudao.settings');
    if (!raw) return { ...APPEARANCE_DEFAULTS, wallpaper: defaultWallpaper() };
    const state = (JSON.parse(raw) as { state?: Record<string, unknown> }).state;
    if (!state) return { ...APPEARANCE_DEFAULTS, wallpaper: defaultWallpaper() };
    const theme: ThemeMode =
      state.theme === 'dark' || state.theme === 'light' ? state.theme : 'system';
    const accent: AccentKey = ACCENTS.some((item) => item.key === state.accent)
      ? (state.accent as AccentKey)
      : 'blue';
    const glassBlur = typeof state.glassBlur === 'number' ? state.glassBlur : 24;
    const custom =
      typeof state.wallpaperCustom === 'string' && state.wallpaperCustom
        ? state.wallpaperCustom
        : null;
    let wallpaper: WallpaperChoice = defaultWallpaper();
    if (state.wallpaper === 'custom' && custom) wallpaper = 'custom';
    else if (isWallpaperId(state.wallpaper)) wallpaper = state.wallpaper;
    return { theme, accent, glassBlur, wallpaper, wallpaperCustom: custom };
  } catch {
    return { ...APPEARANCE_DEFAULTS, wallpaper: defaultWallpaper() };
  }
}

/**
 * 把用户选择的图片压到 780px 宽、JPEG 质量 0.86 的 data URL，
 * 避免一张几 MB 的照片把 localStorage（约 5MB 配额）直接写爆。
 */
export function shrinkImageDataUrl(source: string): Promise<string> {
  if (typeof document === 'undefined' || typeof Image === 'undefined') {
    return Promise.resolve(source);
  }
  return new Promise((resolve) => {
    const image = new Image();
    image.onload = () => {
      try {
        const targetW = Math.min(780, image.naturalWidth || 780);
        const ratio = targetW / (image.naturalWidth || targetW);
        const targetH = Math.max(1, Math.round((image.naturalHeight || 844) * ratio));
        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(source);
          return;
        }
        ctx.drawImage(image, 0, 0, targetW, targetH);
        const out = canvas.toDataURL('image/jpeg', 0.86);
        resolve(out.length < source.length || source.length > 900_000 ? out : source);
      } catch {
        resolve(source);
      }
    };
    image.onerror = () => resolve(source);
    image.src = source;
  });
}

export { WALLPAPERS, isWallpaperId, wallpaperOf, type WallpaperId };
