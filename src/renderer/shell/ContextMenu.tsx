import { useEffect, useRef } from 'react';

export type MenuEntry =
  | { type: 'item'; label: string; hint?: string; danger?: boolean; disabled?: boolean; checked?: boolean; onSelect: () => void }
  | { type: 'divider' };

interface ContextMenuProps {
  x: number;
  y: number;
  entries: MenuEntry[];
  onClose: () => void;
}

/** 面板内的右键菜单：跟随指针、自动避开面板边缘，点外部 / Esc / 滚动即关闭 */
export function ContextMenu({ x, y, entries, onClose }: ContextMenuProps) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDown = (event: PointerEvent) => {
      if (!(event.target instanceof Node)) return;
      if (ref.current && ref.current.contains(event.target)) return;
      onClose();
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('pointerdown', onDown, true);
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('resize', onClose);
    return () => {
      window.removeEventListener('pointerdown', onDown, true);
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('resize', onClose);
    };
  }, [onClose]);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const panel = el.closest('.panel') as HTMLElement | null;
    const bounds = panel?.getBoundingClientRect();
    const rect = el.getBoundingClientRect();
    if (!bounds) return;
    let left = x;
    let top = y;
    if (left + rect.width > bounds.right - 6) left = bounds.right - rect.width - 6;
    if (top + rect.height > bounds.bottom - 6) top = bounds.bottom - rect.height - 6;
    left = Math.max(bounds.left + 6, left);
    top = Math.max(bounds.top + 6, top);
    el.style.left = `${left}px`;
    el.style.top = `${top}px`;
  }, [x, y]);

  return (
    <div
      ref={ref}
      className="ctx-menu"
      role="menu"
      data-ctx-menu
      style={{ left: x, top: y }}
      onContextMenu={(event) => event.preventDefault()}
    >
      {entries.map((entry, index) => {
        if (entry.type === 'divider') {
          return <div key={`div-${index}`} className="ctx-menu__divider" role="separator" />;
        }
        return (
          <button
            key={entry.label}
            type="button"
            role="menuitem"
            disabled={entry.disabled}
            className={`ctx-menu__item${entry.danger ? ' is-danger' : ''}`}
            onClick={() => {
              onClose();
              entry.onSelect();
            }}
          >
            <span className="ctx-menu__check" aria-hidden="true">
              {entry.checked ? '✓' : ''}
            </span>
            <span className="ctx-menu__label">{entry.label}</span>
            {entry.hint && <span className="ctx-menu__hint">{entry.hint}</span>}
          </button>
        );
      })}
    </div>
  );
}
