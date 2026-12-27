export type WallpaperId = 'aurora' | 'sunset' | 'ocean' | 'blossom' | 'forest' | 'graphite' | 'transparent' | 'liquidglass' | 'custom';

export interface WallpaperPreset {
  id: Exclude<WallpaperId, 'custom'>;
  name: string;
  /** 用作预览缩略与真实背景的 CSS background */
  background: string;
  /** 壁纸整体明暗，用于状态栏等原生元素的描边 */
  tone: 'dark' | 'light';
}

export const WALLPAPERS: WallpaperPreset[] = [
  {
    id: 'aurora',
    name: '极光',
    tone: 'dark',
    background: [
      'radial-gradient(120% 65% at 10% 0%, rgba(64, 209, 255, 0.55) 0%, rgba(64, 209, 255, 0) 55%)',
      'radial-gradient(90% 60% at 100% 18%, rgba(165, 107, 255, 0.55) 0%, rgba(165, 107, 255, 0) 60%)',
      'radial-gradient(110% 55% at 40% 105%, rgba(255, 92, 168, 0.35) 0%, rgba(255, 92, 168, 0) 62%)',
      'linear-gradient(165deg, #04081a 0%, #0a1230 46%, #1a1142 100%)',
    ].join(', '),
  },
  {
    id: 'sunset',
    name: '暮色',
    tone: 'dark',
    background: [
      'radial-gradient(100% 60% at 20% 0%, rgba(255, 140, 105, 0.6) 0%, rgba(255, 140, 105, 0) 58%)',
      'radial-gradient(95% 65% at 90% 22%, rgba(255, 90, 150, 0.5) 0%, rgba(255, 90, 150, 0) 60%)',
      'radial-gradient(120% 60% at 55% 110%, rgba(96, 72, 255, 0.45) 0%, rgba(96, 72, 255, 0) 62%)',
      'linear-gradient(170deg, #1c1030 0%, #2a1238 45%, #3a1638 100%)',
    ].join(', '),
  },
  {
    id: 'ocean',
    name: '深海',
    tone: 'dark',
    background: [
      'radial-gradient(120% 60% at 80% 0%, rgba(76, 224, 210, 0.5) 0%, rgba(76, 224, 210, 0) 58%)',
      'radial-gradient(100% 70% at 12% 30%, rgba(48, 130, 255, 0.48) 0%, rgba(48, 130, 255, 0) 60%)',
      'radial-gradient(120% 60% at 50% 108%, rgba(20, 80, 140, 0.65) 0%, rgba(20, 80, 140, 0) 62%)',
      'linear-gradient(180deg, #041222 0%, #06203a 50%, #041428 100%)',
    ].join(', '),
  },
  {
    id: 'blossom',
    name: '樱霞',
    tone: 'light',
    background: [
      'radial-gradient(110% 60% at 12% 4%, rgba(255, 190, 214, 0.95) 0%, rgba(255, 190, 214, 0) 58%)',
      'radial-gradient(95% 60% at 92% 20%, rgba(195, 178, 255, 0.85) 0%, rgba(195, 178, 255, 0) 60%)',
      'radial-gradient(120% 65% at 50% 106%, rgba(255, 222, 178, 0.85) 0%, rgba(255, 222, 178, 0) 62%)',
      'linear-gradient(170deg, #f9e6f1 0%, #ece6fb 48%, #f7e4dc 100%)',
    ].join(', '),
  },
  {
    id: 'forest',
    name: '森野',
    tone: 'dark',
    background: [
      'radial-gradient(110% 55% at 15% 0%, rgba(120, 230, 170, 0.45) 0%, rgba(120, 230, 170, 0) 58%)',
      'radial-gradient(95% 60% at 95% 25%, rgba(60, 170, 150, 0.45) 0%, rgba(60, 170, 150, 0) 60%)',
      'radial-gradient(120% 65% at 45% 108%, rgba(16, 70, 50, 0.8) 0%, rgba(16, 70, 50, 0) 62%)',
      'linear-gradient(170deg, #051610 0%, #0a2820 50%, #071c18 100%)',
    ].join(', '),
  },
  {
    id: 'graphite',
    name: '石墨',
    tone: 'dark',
    background: [
      'radial-gradient(100% 55% at 20% 0%, rgba(220, 228, 255, 0.22) 0%, rgba(220, 228, 255, 0) 58%)',
      'radial-gradient(90% 60% at 90% 20%, rgba(150, 170, 220, 0.22) 0%, rgba(150, 170, 220, 0) 60%)',
      'radial-gradient(120% 65% at 50% 108%, rgba(60, 70, 100, 0.55) 0%, rgba(60, 70, 100, 0) 62%)',
      'linear-gradient(170deg, #0b0d14 0%, #151925 52%, #0a0c12 100%)',
    ].join(', '),
  },
  {
    id: 'transparent',
    name: '全透明',
    tone: 'dark',
    background: 'transparent',
  },
  {
    id: 'liquidglass',
    name: '液态玻璃',
    tone: 'dark',
    background: [
      'radial-gradient(120% 80% at 12% -10%, rgba(168, 232, 255, 0.62) 0%, rgba(168, 232, 255, 0) 58%)',
      'radial-gradient(95% 70% at 100% 12%, rgba(198, 158, 255, 0.55) 0%, rgba(198, 158, 255, 0) 60%)',
      'radial-gradient(110% 70% at 50% 112%, rgba(126, 255, 221, 0.32) 0%, rgba(126, 255, 221, 0) 62%)',
      'linear-gradient(155deg, rgba(16, 24, 52, 0.78) 0%, rgba(28, 20, 52, 0.72) 50%, rgba(12, 30, 44, 0.76) 100%)',
    ].join(', '),
  },
];

export function isWallpaperId(value: unknown): value is Exclude<WallpaperId, 'custom'> {
  return typeof value === 'string' && WALLPAPERS.some((item) => item.id === value);
}

export function wallpaperOf(id: Exclude<WallpaperId, 'custom'>): WallpaperPreset {
  return WALLPAPERS.find((item) => item.id === id) ?? WALLPAPERS[0];
}
