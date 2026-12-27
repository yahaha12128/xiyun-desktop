/**
 * 拖拽时靠近滚动容器上下边缘自动滚动（iOS 主屏 / 桌面图标拖动同款）。
 * 返回停止函数；每帧只滚动一次，滚动后通过 onScroll 让调用方重新做落点命中。
 */
export interface EdgeScrollOptions {
  container?: HTMLElement | null;
  /** 距上下边缘多少 px 开始滚动 */
  edge?: number;
  /** 每帧最大滚动 px */
  maxSpeed?: number;
  onScroll?: () => void;
}

export function startEdgeScroll(
  getPoint: () => { x: number; y: number },
  options: EdgeScrollOptions = {},
): () => void {
  const edge = options.edge ?? 64;
  const maxSpeed = options.maxSpeed ?? 14;
  let raf = 0;

  const tick = () => {
    const container =
      options.container ?? document.querySelector<HTMLElement>('[data-flow]');
    if (!container) {
      raf = window.requestAnimationFrame(tick);
      return;
    }
    const rect = container.getBoundingClientRect();
    const { y } = getPoint();
    let delta = 0;
    if (y < rect.top + edge) {
      const ratio = Math.min(1, Math.max(0, (rect.top + edge - y) / edge));
      delta = -Math.ceil(ratio * maxSpeed);
    } else if (y > rect.bottom - edge) {
      const ratio = Math.min(1, Math.max(0, (y - (rect.bottom - edge)) / edge));
      delta = Math.ceil(ratio * maxSpeed);
    }
    if (delta !== 0) {
      const before = container.scrollTop;
      container.scrollTop = before + delta;
      if (container.scrollTop !== before) options.onScroll?.();
    }
    raf = window.requestAnimationFrame(tick);
  };

  raf = window.requestAnimationFrame(tick);
  return () => window.cancelAnimationFrame(raf);
}
