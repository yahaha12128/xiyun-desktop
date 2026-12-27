import { useEffect } from 'react';
import type { RefObject } from 'react';

/** 点弹层外部时关闭（合成事件 target 可能不是 Node，需要先判断类型） */
export function useOutsideDismiss(
  open: boolean,
  rootRef: RefObject<HTMLElement | null>,
  onClose: () => void,
): void {
  useEffect(() => {
    if (!open) return undefined;
    const onDown = (event: PointerEvent) => {
      if (!(event.target instanceof Node)) return;
      if (rootRef.current && !rootRef.current.contains(event.target)) onClose();
    };
    window.addEventListener('pointerdown', onDown);
    return () => window.removeEventListener('pointerdown', onDown);
  }, [open, rootRef, onClose]);
}
