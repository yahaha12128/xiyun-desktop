import { useRef, useState } from 'react';
import type {
  KeyboardEvent as ReactKeyboardEvent,
  PointerEvent as ReactPointerEvent,
} from 'react';
import { createPortal } from 'react-dom';
import type { WidgetInstance } from '@shared/schema';
import { useFocusStore } from '@/core/focus/store';
import { useLayoutStore } from '@/core/layout/store';
import { getWidgetDef } from '@/core/registry';
import { startEdgeScroll } from '@/ui/edgeScroll';
import { toast } from '@/ui/toast';

interface WidgetFrameProps {
  instance: WidgetInstance;
}

interface OverState {
  id: string;
  side: 'before' | 'after';
  rect: { left: number; top: number; width: number; height: number };
}

/** 落点命中：指针在另一张卡片上，按其纵向中点决定插到前面还是后面 */
function hitCard(x: number, y: number, selfId: string): OverState | null {
  const el = document.elementFromPoint(x, y);
  const card = el?.closest('[data-widget-id]') as HTMLElement | null;
  if (!card) return null;
  const id = card.dataset.widgetId;
  if (!id || id === selfId) return null;
  const rect = card.getBoundingClientRect();
  return {
    id,
    side: y < rect.top + rect.height / 2 ? 'before' : 'after',
    rect: { left: rect.left, top: rect.top, width: rect.width, height: rect.height },
  };
}

/**
 * 流式卡片容器：按类型给出固定高度（组件内部用容器查询适配），
 * 宽度由 span 决定（1 = 半宽，2 = 整行）。
 * 整理模式下可拖动排序、切换宽窄、移除。
 */
export function WidgetFrame({ instance }: { instance: WidgetInstance }) {
  const def = getWidgetDef(instance.type);
  const doc = useLayoutStore((s) => s.doc);
  const editMode = useLayoutStore((s) => s.editMode);
  const removeWidget = useLayoutStore((s) => s.removeWidget);
  const undo = useLayoutStore((s) => s.undo);
  const setWidgetSpan = useLayoutStore((s) => s.setWidgetSpan);
  const moveWidgetBeside = useLayoutStore((s) => s.moveWidgetBeside);
  const updateWidgetSettings = useLayoutStore((s) => s.updateWidgetSettings);
  const dimmed = useFocusStore(
    (s) => s.owners.length > 0 && !s.owners.includes(instance.id) && !editMode,
  );

  const cardRef = useRef<HTMLElement>(null);
  const dragRef = useRef<{ sx: number; sy: number; moved: boolean; dragging: boolean } | null>(null);
  const overRef = useRef<OverState | null>(null);
  const [over, setOverState] = useState<OverState | null>(null);
  const [ghost, setGhost] = useState<{ x: number; y: number } | null>(null);

  const setOver = (value: OverState | null) => {
    overRef.current = value;
    setOverState(value);
  };

  const onPointerDown = (event: ReactPointerEvent<HTMLElement>) => {
    if (!editMode || event.button !== 0) return;
    const target = event.target as HTMLElement;
    if (target.closest('button, input, textarea, select, [data-no-drag]')) return;
    const state = { sx: event.clientX, sy: event.clientY, moved: false, dragging: false };
    const pointer = { x: state.sx, y: state.sy };
    let stopAutoScroll: (() => void) | null = null;
    dragRef.current = state;

    const ensureAutoScroll = () => {
      if (stopAutoScroll) return;
      stopAutoScroll = startEdgeScroll(() => pointer, {
        onScroll: () => {
          if (!state.dragging) return;
          setGhost({ x: pointer.x, y: pointer.y });
          setOver(hitCard(pointer.x, pointer.y, instance.id));
        },
      });
    };

    const onMove = (ev: PointerEvent) => {
      pointer.x = ev.clientX;
      pointer.y = ev.clientY;
      if (!state.moved && Math.hypot(ev.clientX - state.sx, ev.clientY - state.sy) > 6) {
        state.moved = true;
        state.dragging = true;
        ensureAutoScroll();
        setGhost({ x: ev.clientX, y: ev.clientY });
      }
      if (!state.dragging) return;
      setGhost({ x: ev.clientX, y: ev.clientY });
      setOver(hitCard(ev.clientX, ev.clientY, instance.id));
    };

    const finish = (ev: PointerEvent) => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', finish);
      window.removeEventListener('pointercancel', finish);
      if (stopAutoScroll) {
        stopAutoScroll();
        stopAutoScroll = null;
      }
      dragRef.current = null;
      const current = overRef.current;
      setGhost(null);
      setOver(null);
      if (ev.type === 'pointercancel' || !state.dragging) return;
      if (current && current.id !== instance.id) {
        moveWidgetBeside(instance.id, current.id, current.side);
      }
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', finish);
    window.addEventListener('pointercancel', finish);
  };

  const handleRemove = () => {
    const name = def?.name ?? instance.type;
    removeWidget(instance.id);
    toast(`已移除「${name}」`, {
      tone: 'info',
      action: { label: '撤销', onClick: () => undo() },
    });
  };

  const onKeyDown = (event: ReactKeyboardEvent<HTMLElement>) => {
    if (!editMode) return;
    if (event.key === 'Delete' || event.key === 'Backspace') {
      event.preventDefault();
      handleRemove();
      return;
    }
    if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      const siblings = doc.widgets.filter((w) => w.section === instance.section);
      const index = siblings.findIndex((w) => w.id === instance.id);
      const other = siblings[event.key === 'ArrowUp' ? index - 1 : index + 1];
      if (!other) return;
      event.preventDefault();
      moveWidgetBeside(instance.id, other.id, event.key === 'ArrowUp' ? 'before' : 'after');
    }
  };

  const name = def?.name ?? instance.type;
  const spanLabel = instance.span === 2 ? '整行' : '半宽';

  return (
    <article
      ref={cardRef}
      className={`w-card${editMode ? ' is-editing' : ''}${dimmed ? ' is-dimmed' : ''}${
        ghost ? ' is-dragging' : ''
      }`}
      data-widget-id={instance.id}
      data-widget-type={instance.type}
      data-section={instance.section}
      data-span={instance.span}
      tabIndex={editMode ? 0 : -1}
      role="group"
      aria-label={`${name} 组件${editMode ? '，方向键排序，Delete 移除' : ''}`}
      onPointerDown={onPointerDown}
      onKeyDown={onKeyDown}
    >
      <div className="w-card__surface">
        {def ? (
          <def.Component
            instance={instance}
            cols={instance.span === 2 ? 4 : 2}
            rows={1}
            updateSettings={(patch) =>
              updateWidgetSettings(instance.id, patch as Record<string, unknown>)
            }
          />
        ) : (
          <div className="widget__unknown">未知组件 · {instance.type}</div>
        )}
      </div>

      {editMode && (
        <div className="w-card__tools">
          <button
            type="button"
            className="w-card__remove"
            data-remove
            aria-label={`移除 ${name}`}
            title="移除组件（可撤销）"
            onClick={handleRemove}
          >
            ×
          </button>
          <button
            type="button"
            className="w-card__span"
            data-span-toggle
            aria-label={`切换${name}宽度，当前${spanLabel}`}
            title={`当前${spanLabel}，点击切换为${instance.span === 2 ? '半宽' : '整行'}`}
            onClick={() => setWidgetSpan(instance.id, instance.span === 2 ? 1 : 2)}
          >
            {instance.span === 2 ? '⇤ 整行' : '⇥ 半宽'}
          </button>
        </div>
      )}

      {ghost &&
        over &&
        createPortal(
          <>
            <div className="widget-ghost" style={{ left: ghost.x, top: ghost.y }} aria-hidden="true">
              {name}
            </div>
            <div
              className="widget-drop-line"
              aria-hidden="true"
              style={{
                left: over.rect.left,
                width: over.rect.width,
                top: over.side === 'before' ? over.rect.top - 8 : over.rect.top + over.rect.height + 5,
              }}
            />
          </>,
          document.body,
        )}
    </article>
  );
}
