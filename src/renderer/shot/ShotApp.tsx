import { useCallback, useEffect, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent, MouseEvent as ReactMouseEvent } from 'react';
import type { ShotState } from '@shared/ipc';
import { api } from '@/bridge/api';
import './shot.css';

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

/** 参考 PixPin 的自由截图：不冻结画面，透明全屏覆盖层上框选，松手后才抓当前屏幕并复制 */
export function ShotApp() {
  const [sel, setSel] = useState<Rect | null>(null);
  const [error, setError] = useState('');
  const [base, setBase] = useState<ShotState | null>(null);
  const draggingRef = useRef<{ x: number; y: number } | null>(null);
  const busyRef = useRef(false);

  const close = useCallback(() => {
    void api.invoke('shot:close').catch(() => undefined);
  }, []);

  useEffect(() => {
    if (api.kind !== 'electron') return undefined;
    let alive = true;
    void api.invoke('shot:state').then((state) => {
      if (alive && state?.dataUrl) setBase(state);
    }).catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        close();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [close]);

  const capture = async (rect: Rect) => {
    if (busyRef.current) return;
    if (rect.w < 3 || rect.h < 3) return;
    busyRef.current = true;
    try {
      const ok = await api.invoke('shot:capture', {
        x: rect.x,
        y: rect.y,
        w: rect.w,
        h: rect.h,
        viewportWidth: window.innerWidth,
        viewportHeight: window.innerHeight,
      });
      if (!ok) {
        setError('截图或复制失败，请重新框选');
        busyRef.current = false;
      }
      // 成功时主进程会直接关闭截图窗口，无需再处理
    } catch {
      setError('截图或复制失败，请重新框选');
      busyRef.current = false;
    }
  };

  const point = (event: ReactPointerEvent<HTMLDivElement>) => ({
    x: clamp(event.clientX, 0, window.innerWidth),
    y: clamp(event.clientY, 0, window.innerHeight),
  });

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 || busyRef.current) return;
    if (error) setError('');
    const p = point(event);
    event.currentTarget.setPointerCapture(event.pointerId);
    draggingRef.current = p;
    setSel({ x: p.x, y: p.y, w: 0, h: 0 });
  };

  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const start = draggingRef.current;
    if (!start) return;
    const p = point(event);
    setSel({
      x: Math.min(start.x, p.x),
      y: Math.min(start.y, p.y),
      w: Math.abs(p.x - start.x),
      h: Math.abs(p.y - start.y),
    });
  };

  const onPointerUp = (event: ReactPointerEvent<HTMLDivElement>) => {
    const start = draggingRef.current;
    if (!start) return;
    draggingRef.current = null;
    const p = point(event);
    const rect = {
      x: Math.min(start.x, p.x),
      y: Math.min(start.y, p.y),
      w: Math.abs(p.x - start.x),
      h: Math.abs(p.y - start.y),
    };
    setSel(rect);
    if (rect.w >= 3 && rect.h >= 3) void capture(rect);
    else setSel(null);
  };

  const onDoubleClick = (event: ReactMouseEvent<HTMLDivElement>) => {
    if (event.button !== 0 || busyRef.current) return;
    const full = { x: 0, y: 0, w: window.innerWidth, h: window.innerHeight };
    setSel(full);
    void capture(full);
  };

  const vw = window.innerWidth;
  const vh = window.innerHeight;

  return (
    <div
      className="shot-root"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={() => {
        draggingRef.current = null;
        setSel(null);
      }}
      onDoubleClick={onDoubleClick}
      onContextMenu={(event) => {
        event.preventDefault();
        close();
      }}
    >
      {base && <img className="shot-img" src={base.dataUrl} alt="" draggable={false} />}
      {(!sel || sel.w < 1 || sel.h < 1) && <div className="shot-dim" />}
      {sel && sel.w >= 1 && sel.h >= 1 && (
        <div
          className="shot-sel"
          style={{ left: sel.x, top: sel.y, width: sel.w, height: sel.h }}
        >
          <i className="shot-corner shot-corner--tl" />
          <i className="shot-corner shot-corner--tr" />
          <i className="shot-corner shot-corner--bl" />
          <i className="shot-corner shot-corner--br" />
        </div>
      )}
      {sel && sel.w > 2 && sel.h > 2 && (
        <div
          className="shot-size"
          style={{
            left: clamp(sel.x, 8, vw - 110),
            top: sel.y > 34 ? sel.y - 30 : sel.y + 8,
          }}
        >
          {Math.round(sel.w)} × {Math.round(sel.h)}
        </div>
      )}
      <div className="shot-tip">拖动框选区域 · 松手后自动复制 · 双击全屏 · Esc / 右键取消</div>
      {error && <div className="shot-error">{error}</div>}
    </div>
  );
}
