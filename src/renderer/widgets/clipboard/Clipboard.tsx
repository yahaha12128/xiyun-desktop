import { useEffect, useRef } from 'react';
import { api } from '@/bridge/api';
import type { WidgetProps } from '@/core/registry/types';
import { toast } from '@/ui/toast';
import '../shared/tool.css';
import './clipboard.css';

interface ClipItem {
  id: string;
  kind?: 'text' | 'image';
  text?: string;
  image?: string;
  hash?: string;
  w?: number;
  h?: number;
  at: number;
  pinned?: boolean;
}

interface ClipboardSettings {
  items?: ClipItem[];
  paused?: boolean;
}

const MAX_ITEMS = 30;
const MAX_IMAGES = 4;

/** 剪贴板历史：文字与图片都记录（仅本地保存，不上传）；点击回填 */
export function Clipboard({ instance, updateSettings }: WidgetProps<ClipboardSettings>) {
  const settings = instance.settings as ClipboardSettings;
  const items = settings.items ?? [];
  const paused = Boolean(settings.paused);
  const lastTextRef = useRef<string | null>(null);
  const lastImageRef = useRef<string | null>(null);
  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  const addItem = (item: ClipItem) => {
    const current = settingsRef.current.items ?? [];
    const next = [
      item,
      ...current.filter((entry) => {
        const kind = entry.kind ?? 'text';
        if (kind === 'image' && item.kind === 'image') return entry.hash !== item.hash;
        if (kind === 'text' && item.kind === 'text') return entry.text !== item.text;
        return true;
      }),
    ];
    let images = 0;
    const limited = next
      .filter((entry) => {
        if ((entry.kind ?? 'text') !== 'image') return true;
        images += 1;
        return images <= MAX_IMAGES;
      })
      .slice(0, MAX_ITEMS);
    updateSettings({ items: limited });
  };

  useEffect(() => {
    if (api.kind !== 'electron' || paused) return undefined;
    let alive = true;
    const tick = () => {
      if (document.hidden) return;
      void Promise.all([
        api.invoke('clipboard:read').catch(() => ''),
        api.invoke('clipboard:image-hash').catch(() => null),
      ])
        .then(([text, imageHash]) => {
          if (!alive) return;
          const clean = (text ?? '').trim();
          // 第一轮把当前剪贴板当作基线，不把打开组件前的内容算成新记录
          if (lastTextRef.current === null || lastImageRef.current === null) {
            lastTextRef.current = clean;
            lastImageRef.current = imageHash ?? '';
            return;
          }
          if (imageHash && imageHash !== lastImageRef.current) {
            lastImageRef.current = imageHash;
            lastTextRef.current = clean;
            void api
              .invoke('clipboard:read-image')
              .then((image) => {
                if (!alive || !image) return;
                addItem({
                  id: `clip_${Date.now().toString(36)}`,
                  kind: 'image',
                  image: image.dataUrl,
                  hash: image.hash,
                  w: image.width,
                  h: image.height,
                  at: Date.now(),
                });
              })
              .catch(() => undefined);
            return;
          }
          if (clean && clean !== lastTextRef.current) {
            lastTextRef.current = clean;
            addItem({
              id: `clip_${Date.now().toString(36)}`,
              kind: 'text',
              text: clean.slice(0, 2000),
              at: Date.now(),
            });
          }
        })
        .catch(() => undefined);
    };
    const timer = window.setInterval(tick, 1200);
    return () => {
      alive = false;
      window.clearInterval(timer);
    };
  }, [paused, updateSettings]);

  const copyBack = (item: ClipItem) => {
    const isImage = item.kind === 'image' && !!item.image;
    if (isImage) {
      lastImageRef.current = item.hash ?? '';
      void api
        .invoke('clipboard:restore-image', item.hash ?? '')
        .then((ok) => {
          if (ok) return true;
          // 缓存的原图不在（比如换了机器 / 缓存被清）：退回用 720px 预览图
          return api.invoke('clipboard:write-image', item.image ?? '');
        })
        .then((ok) => toast(ok ? '已复制原图到剪贴板' : '复制图片失败', { tone: ok ? 'success' : 'error' }))
        .catch(() => toast('复制失败：无法与主进程通信', { tone: 'error' }));
      return;
    }
    lastTextRef.current = item.text ?? '';
    void api
      .invoke('clipboard:write', item.text ?? '')
      .then((ok) => toast(ok ? '已复制到剪贴板' : '复制失败', { tone: ok ? 'success' : 'error' }))
      .catch(() => toast('复制失败：无法与主进程通信', { tone: 'error' }));
  };

  const togglePin = (id: string) => {
    updateSettings({
      items: (settingsRef.current.items ?? []).map((item) =>
        item.id === id ? { ...item, pinned: !item.pinned } : item,
      ),
    });
  };

  const removeItem = (id: string) => {
    updateSettings({ items: (settingsRef.current.items ?? []).filter((item) => item.id !== id) });
  };

  const clearAll = () => {
    updateSettings({ items: (settingsRef.current.items ?? []).filter((item) => item.pinned) });
    toast('已清空未置顶的剪贴板记录', { tone: 'info' });
  };

  return (
    <div className="tool">
      <div className="tool__head">
        <span className="tool__spacer" />
        <button
          type="button"
          className={`tool__btn${paused ? ' is-off' : ''}`}
          title={paused ? '恢复记录' : '暂停记录'}
          onClick={() => updateSettings({ paused: !paused })}
        >
          {paused ? '已暂停' : '记录中'}
        </button>
        <button type="button" className="tool__icon-btn" title="清空未置顶" onClick={clearAll}>
          ⌫
        </button>
      </div>
      <div className="tool__body scroll-thin">
        {items.length === 0 ? (
          <p className="tool__empty">
            {paused ? '剪贴板记录已暂停' : '复制文字或截图后会自动出现在这里'}
          </p>
        ) : (
          items.map((item) => {
            const isImage = item.kind === 'image' && !!item.image;
            return (
              <div key={item.id} className={`clip__row${item.pinned ? ' is-pinned' : ''}${isImage ? ' is-image' : ''}`}>
                <button
                  type="button"
                  className="clip__text"
                  title={isImage ? `图片 ${item.w ?? '?'}×${item.h ?? '?'}（点击复制）` : item.text}
                  onClick={() => copyBack(item)}
                >
                  {isImage ? (
                    <span className="clip__image">
                      <img src={item.image} alt="" draggable={false} />
                      <span className="clip__image-meta">
                        {item.w ?? '?'} × {item.h ?? '?'}
                      </span>
                    </span>
                  ) : (
                    item.text
                  )}
                </button>
                <button
                  type="button"
                  className="tool__icon-btn clip__pin"
                  title={item.pinned ? '取消置顶' : '置顶'}
                  aria-label={item.pinned ? '取消置顶' : '置顶'}
                  onClick={() => togglePin(item.id)}
                >
                  {item.pinned ? '★' : '☆'}
                </button>
                <button
                  type="button"
                  className="tool__icon-btn"
                  title="删除"
                  aria-label="删除这条记录"
                  onClick={() => removeItem(item.id)}
                >
                  ×
                </button>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
