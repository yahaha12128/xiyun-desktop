import type { ReactNode } from 'react';
import { api } from '@/bridge/api';
import { toast } from '@/ui/toast';

export interface PluginViewProps {
  close: () => void;
  initialTab?: string;
}

export function Frame({
  title,
  onBack,
  children,
}: {
  title: string;
  hint?: string;
  onBack: () => void;
  children: ReactNode;
}) {
  return (
    <div className="plugin-view">
      <header className="plugin-view__head">
        <button type="button" className="plugin-view__back" onClick={onBack} aria-label="返回工具箱" title="返回工具箱">
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M15 5l-7 7 7 7" />
          </svg>
        </button>
        <div className="plugin-view__titles">
          <b>{title}</b>
        </div>
      </header>
      <div className="plugin-view__body scroll-thin">{children}</div>
    </div>
  );
}

export function fileToDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('读取文件失败'));
    reader.readAsDataURL(file);
  });
}

export function dataUrlToBase64(dataUrl: string): string {
  // MIME could be e.g. video/webm;codecs=vp9,opus — comma inside MIME, so split at ;base64,
  const marker = ';base64,';
  const index = dataUrl.indexOf(marker);
  if (index >= 0) return dataUrl.slice(index + marker.length);
  return dataUrl.slice(dataUrl.indexOf(',') + 1);
}

export function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('图片读取失败'));
    image.src = src;
  });
}

export function formatBytes(size: number): string {
  if (!Number.isFinite(size) || size <= 0) return '0 B';
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`;
  if (size < 1024 * 1024 * 1024) return `${(size / 1024 / 1024).toFixed(1)} MB`;
  return `${(size / 1024 / 1024 / 1024).toFixed(2)} GB`;
}

export async function saveDataUrl(
  dataUrl: string,
  name: string,
  filters?: Array<{ name: string; extensions: string[] }>,
): Promise<string | null> {
  const path = await api.invoke('files:save', { name, dataBase64: dataUrlToBase64(dataUrl), filters });
  if (path) toast(`已保存到 ${path}`, { tone: 'success' });
  return path;
}

export async function copyDataUrlImage(dataUrl: string): Promise<void> {
  const ok = await api.invoke('clipboard:write-image', dataUrl);
  toast(ok ? '已复制图片到剪贴板' : '复制图片失败', { tone: ok ? 'success' : 'error' });
}

export async function copyText(text: string): Promise<void> {
  const ok = await api.invoke('clipboard:write', text);
  toast(ok ? '已复制到剪贴板' : '复制失败', { tone: ok ? 'success' : 'error' });
}

export function downloadDataUrl(dataUrl: string, name: string): void {
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = name;
  link.click();
}
