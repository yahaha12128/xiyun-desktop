import { useEffect, useState } from 'react';
import { create } from 'zustand';

interface IconState {
  /** 路径 → 原应用图标 data URL（由主进程扫描桌面时提取） */
  icons: Record<string, string>;
  /** 手动添加的应用图标（不随桌面快照刷新而丢失） */
  extraIcons: Record<string, string>;
  setIcons: (entries: Array<{ path: string; icon?: string | null }>) => void;
  setIcon: (path: string, icon: string | null | undefined) => void;
}

/**
 * 原应用图标表：主进程扫描桌面/系统应用时返回 PNG data URL，这里按路径缓存。
 * 布局文件里只保存路径不保存图标，图标过期或缺失时界面回退到渐变色 + 首字。
 */
export const useIconStore = create<IconState>((set, get) => ({
  icons: {},
  extraIcons: {},
  setIcons: (entries) => {
    const next: Record<string, string> = {};
    for (const entry of entries) {
      if (entry.icon) next[entry.path] = entry.icon;
    }
    // 手动添加的应用不在主进程桌面快照里，图标要一直保留
    Object.assign(next, get().extraIcons);
    const prev = get().icons;
    const prevKeys = Object.keys(prev);
    const nextKeys = Object.keys(next);
    if (prevKeys.length === nextKeys.length && nextKeys.every((key) => prev[key] === next[key])) {
      return;
    }
    set({ icons: next });
  },
  setIcon: (path, icon) => {
    if (!path || !icon) return;
    set((state) => ({
      extraIcons: { ...state.extraIcons, [path]: icon },
      icons: { ...state.icons, [path]: icon },
    }));
  },
}));

export function iconOf(path: string | undefined): string | null {
  if (!path) return null;
  return useIconStore.getState().icons[path] ?? null;
}

/** 图标视觉属性：不规则图标（透明底 / 非方形）用主题色填充，保证和微信图标占位一致 */
export interface IconMeta {
  irregular: boolean;
  color: string;
}

const metaCache = new Map<string, IconMeta>();
const DEFAULT_META: IconMeta = { irregular: false, color: '#5b88ff' };

function rgbToHex(r: number, g: number, b: number): string {
  return `#${[r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('')}`;
}

/** 分析图标：是否留了透明边（不规则）、主色是什么。纯浏览器 Canvas 计算，结果按 dataURL 缓存。 */
export function analyzeIconPixels(data: Uint8ClampedArray, width: number, height: number): IconMeta {
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;
  let opaque = 0;
  const total = width * height;
  // 按 4bit/通道量化统计主色，权重 = 饱和度 * 透明度（避开白底 / 黑底）
  const buckets = new Map<number, { w: number; r: number; g: number; b: number }>();
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const i = (y * width + x) * 4;
      const a = data[i + 3] / 255;
      if (a < 0.12) continue;
      opaque += 1;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const max = Math.max(r, g, b);
      const min = Math.min(r, g, b);
      const sat = max === 0 ? 0 : (max - min) / max;
      const lum = (r * 0.299 + g * 0.587 + b * 0.114) / 255;
      const weight = sat * a * (lum > 0.04 && lum < 0.97 ? 1 : 0.15);
      if (weight <= 0.01) continue;
      const key = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
      const hit = buckets.get(key);
      if (hit) {
        hit.w += weight;
        hit.r += r * weight;
        hit.g += g * weight;
        hit.b += b * weight;
      } else {
        buckets.set(key, { w: weight, r: r * weight, g: g * weight, b: b * weight });
      }
    }
  }
  let best: { w: number; r: number; g: number; b: number } | null = null;
  for (const bucket of buckets.values()) {
    if (!best || bucket.w > best.w) best = bucket;
  }
  let color: string;
  if (best && best.w > 0) {
    color = rgbToHex(best.r / best.w, best.g / best.w, best.b / best.w);
  } else {
    // 近黑白图标：退回平均色（太亮就压暗一点，保证白图标能立在填充色上）
    let sr = 0;
    let sg = 0;
    let sb = 0;
    let n = 0;
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] < 32) continue;
      sr += data[i];
      sg += data[i + 1];
      sb += data[i + 2];
      n += 1;
    }
    if (n > 0) {
      const lum = (sr * 0.299 + sg * 0.587 + sb * 0.114) / n;
      const factor = lum > 170 ? 0.62 : lum < 40 ? 1.35 : 0.95;
      color = rgbToHex((sr / n) * factor, (sg / n) * factor, (sb / n) * factor);
    } else {
      color = DEFAULT_META.color;
    }
  }
  if (opaque === 0) return DEFAULT_META;
  const w = maxX - minX + 1;
  const h = maxY - minY + 1;
  const coverage = opaque / total;
  const fillsWidth = w >= width * 0.9;
  const fillsHeight = h >= height * 0.9;
  // 实心圆角方形（微信 / 网易云这类）覆盖率约 0.8–0.9；圆形 / 异形或带透明留白的判定为不规则
  const irregular = !(fillsWidth && fillsHeight) || coverage < 0.78;
  return { irregular, color };
}

function computeIconMeta(src: string): Promise<IconMeta> {
  if (typeof document === 'undefined' || typeof Image === 'undefined') {
    return Promise.resolve(DEFAULT_META);
  }
  return new Promise((resolve) => {
    const image = new Image();
    image.onload = () => {
      try {
        const size = 48;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) {
          resolve(DEFAULT_META);
          return;
        }
        // 保持比例缩进 48×48 透明画布，再据此判断透明留白
        const ratio = Math.min(size / (image.naturalWidth || size), size / (image.naturalHeight || size));
        const w = Math.max(1, Math.round((image.naturalWidth || size) * ratio));
        const h = Math.max(1, Math.round((image.naturalHeight || size) * ratio));
        ctx.drawImage(image, Math.round((size - w) / 2), Math.round((size - h) / 2), w, h);
        const pixels = ctx.getImageData(0, 0, size, size).data;
        resolve(analyzeIconPixels(pixels, size, size));
      } catch {
        resolve(DEFAULT_META);
      }
    };
    image.onerror = () => resolve(DEFAULT_META);
    image.src = src;
  });
}

/** 组件里读取图标视觉属性；首次异步计算后刷新，结果全局缓存 */
export function useIconMeta(src: string | null | undefined): IconMeta | null {
  const [meta, setMeta] = useState<IconMeta | null>(() => (src ? metaCache.get(src) ?? null : null));
  useEffect(() => {
    if (!src) {
      setMeta(null);
      return undefined;
    }
    const hit = metaCache.get(src);
    if (hit) {
      setMeta(hit);
      return undefined;
    }
    let alive = true;
    void computeIconMeta(src).then((value) => {
      metaCache.set(src, value);
      if (alive) setMeta(value);
    });
    return () => {
      alive = false;
    };
  }, [src]);
  return meta;
}
