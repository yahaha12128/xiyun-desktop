import { useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';

export interface DragPreview {
  id: string;
  x: number;
  y: number;
}

export interface TileDragHandlers {
  onTap: (id: string) => void;
  onDrop: (id: string, targetId: string | null, point: { x: number; y: number }) => void;
}

/**
 * 图标拖拽（文件夹浮层内使用）：位移小于 6px 视为点击，超过则进入拖拽；
 * 松手时用 elementFromPoint 找落点上的 [data-tile-id] 作为目标。
 */
export function useTileDrag(handlers: TileDragHandlers, disabled = false) {
  const [drag, setDrag] = useState<DragPreview | null>(null);
  const activeRef = useRef<{ id: string; sx: number; sy: number; moved: boolean } | null>(null);
  const handlersRef = useRef(handlers);
  handlersRef.current = handlers;

  const start = (id: string, event: ReactPointerEvent) => {
    if (disabled || event.button !== 0) return;
    if ((event.target as HTMLElement).closest('[data-no-drag]')) return;

    const info = { id, sx: event.clientX, sy: event.clientY, moved: false };
    activeRef.current = info;

    const onMove = (ev: PointerEvent) => {
      if (activeRef.current !== info) return;
      if (!info.moved && Math.hypot(ev.clientX - info.sx, ev.clientY - info.sy) > 6) {
        info.moved = true;
      }
      if (info.moved) setDrag({ id, x: ev.clientX, y: ev.clientY });
    };

    const finish = (ev: PointerEvent) => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', finish);
      window.removeEventListener('pointercancel', finish);
      if (activeRef.current !== info) return;
      activeRef.current = null;
      setDrag(null);
      if (ev.type === 'pointercancel') return;
      if (!info.moved) {
        handlersRef.current.onTap(id);
        return;
      }
      const el = document.elementFromPoint(ev.clientX, ev.clientY);
      const tileEl = el?.closest('[data-tile-id]') as HTMLElement | null;
      const targetId =
        tileEl?.dataset.tileId && tileEl.dataset.tileId !== id ? tileEl.dataset.tileId : null;
      handlersRef.current.onDrop(id, targetId, { x: ev.clientX, y: ev.clientY });
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', finish);
    window.addEventListener('pointercancel', finish);
  };

  return { drag, start };
}
