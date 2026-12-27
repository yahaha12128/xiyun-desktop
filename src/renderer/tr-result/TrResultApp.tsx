import { useCallback, useEffect, useState } from 'react';
import type { TranslateShotResultPayload } from '@shared/ipc';
import { api } from '@/bridge/api';
import './tr-result.css';

/** 截图翻译结果层：在捕获的截图上，把译文放到每条原文下方（参考有道截图翻译） */
export function TrResultApp() {
  const [payload, setPayload] = useState<TranslateShotResultPayload | null>(null);

  const close = useCallback(() => {
    void api.invoke('translate:result-close').catch(() => undefined);
  }, []);

  useEffect(() => {
    let alive = true;
    void api
      .invoke('translate:result-state')
      .then((state) => {
        if (!alive) return;
        if (!state) {
          close();
          return;
        }
        setPayload(state);
      })
      .catch(() => close());
    return () => {
      alive = false;
    };
  }, [close]);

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

  if (!payload) return <div className="trr-root" onPointerDown={close} />;

  return (
    <div
      className="trr-root"
      onPointerDown={(event) => {
        if (event.target === event.currentTarget) close();
      }}
      onContextMenu={(event) => {
        event.preventDefault();
        close();
      }}
    >
      <div className="trr-shot" style={{ left: payload.x, top: payload.y, width: payload.w, height: payload.h }}>
        <img className="trr-img" src={payload.image} alt="截图原文" draggable={false} />
        {payload.lines.map((line, index) => (
          <div
            key={index}
            className="trr-chip"
            style={{
              left: line.x,
              top: line.y + line.h + 4,
              maxWidth: Math.max(120, payload.w - line.x - 4),
            }}
          >
            {line.translated}
          </div>
        ))}
      </div>
      <div className="trr-hint">原文下方为译文 · 点击空白处 / Esc / 右键关闭</div>
      <button type="button" className="trr-close" onClick={close} aria-label="关闭截图翻译" title="关闭 (Esc)">
        ×
      </button>
    </div>
  );
}
