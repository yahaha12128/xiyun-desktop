import { useEffect, type RefObject } from 'react';

const FOCUSABLE = [
  'button:not([disabled])',
  '[href]',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(',');

function focusable(root: HTMLElement): HTMLElement[] {
  return Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
    (el) => !el.hasAttribute('disabled') && el.tabIndex >= 0 && el.getClientRects().length > 0,
  );
}

/**
 * 模态焦点圈定：挂载时记住原焦点、把焦点移进容器（或指定选择器），
 * Tab / Shift+Tab 在容器内循环，关闭时把焦点还给原元素。
 * 参考 iOS / iPadOS 模态弹层的焦点行为，避免 Tab 跑到被遮暗的背景上。
 */
export function useFocusTrap(
  ref: RefObject<HTMLElement | null>,
  options: { initialFocus?: string } = {},
): void {
  useEffect(() => {
    const root = ref.current;
    if (!root) return undefined;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;

    const focusFirst = () => {
      const preferred = options.initialFocus
        ? root.querySelector<HTMLElement>(options.initialFocus)
        : null;
      if (preferred && preferred.getClientRects().length > 0) {
        preferred.focus();
        return;
      }
      const list = focusable(root);
      if (list.length > 0) list[0].focus();
      else {
        root.tabIndex = -1;
        root.focus();
      }
    };

    const timer = window.setTimeout(focusFirst, 0);

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Tab') return;
      const list = focusable(root);
      if (list.length === 0) {
        event.preventDefault();
        return;
      }
      const first = list[0];
      const last = list[list.length - 1];
      const active = document.activeElement as HTMLElement | null;
      const inside = !!active && root.contains(active);
      if (event.shiftKey) {
        if (!inside || active === first || active === root) {
          event.preventDefault();
          last.focus();
        }
      } else if (!inside || active === last) {
        event.preventDefault();
        first.focus();
      }
    };

    root.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearTimeout(timer);
      root.removeEventListener('keydown', onKeyDown);
      if (previous && previous.isConnected) {
        window.setTimeout(() => previous.focus(), 0);
      }
    };
  }, [ref, options.initialFocus]);
}
