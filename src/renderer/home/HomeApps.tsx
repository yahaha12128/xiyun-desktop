import { useEffect, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import { createPortal } from 'react-dom';
import type { HomeItem } from '@shared/schema';
import { api } from '@/bridge/api';
import { useLayoutStore } from '@/core/layout/store';
import { useSettingsStore } from '@/core/settings/store';
import { startEdgeScroll } from '@/ui/edgeScroll';
import { toast } from '@/ui/toast';
import { DragGhost, HomeTile } from './Tile';
import './home.css';

interface HomeAppsProps {
  onLaunch: (path: string) => void;
  onOpenFolder: (folderId: string) => void;
  onOpenAll: () => void;
  onAdd?: () => void;
}

/** 桌面段默认最多显示 39 个图标（含九宫格），末尾补一个「全部应用」入口 */
export const MAX_VISIBLE_APPS = 39;

interface DropHit {
  targetId: string;
  mode: 'merge' | 'before' | 'after';
  rect: { left: number; top: number; width: number; height: number };
}

interface DragState {
  id: string;
  x: number;
  y: number;
  hit: DropHit | null;
}

let hintShown = false;

/** 命中测试：落点在某张图标卡片上时，靠中心 → 合并；靠左右边缘 → 插到它前 / 后 */
function hitTile(x: number, y: number, selfId: string): DropHit | null {
  const el = document.elementFromPoint(x, y);
  const tile = el?.closest('[data-tile-id]') as HTMLElement | null;
  if (!tile) return null;
  const targetId = tile.dataset.tileId;
  if (!targetId || targetId === selfId) return null;
  const rect = tile.getBoundingClientRect();
  const cx = rect.left + rect.width / 2;
  const cy = rect.top + rect.height / 2;
  const nx = Math.abs(x - cx) / (rect.width / 2);
  const ny = Math.abs(y - cy) / (rect.height / 2);
  if (nx < 0.62 && ny < 0.72) {
    return { targetId, mode: 'merge', rect: { left: rect.left, top: rect.top, width: rect.width, height: rect.height } };
  }
  return {
    targetId,
    mode: x < cx ? 'before' : 'after',
    rect: { left: rect.left, top: rect.top, width: rect.width, height: rect.height },
  };
}

/** 落在空白处：按阅读顺序找最近的插入位置 */
function nearestIndex(x: number, y: number, selfId: string, grid: HTMLElement | null): number {
  if (!grid) return 0;
  const tiles = Array.from(grid.querySelectorAll<HTMLElement>('[data-tile-id]')).filter(
    (el) => el.dataset.tileId !== selfId,
  );
  for (let i = 0; i < tiles.length; i += 1) {
    const rect = tiles[i].getBoundingClientRect();
    if (y < rect.top + rect.height / 2 || (y < rect.bottom && x < rect.left + rect.width / 2)) {
      return i;
    }
  }
  return tiles.length;
}

/**
 * 手边图标流：固定 5 列（窄面板图标自动缩小、宽面板封顶 62px），九宫格是 2×2 大文件夹，
 * 前 8 个应用可直接点按。默认最多显示 39 项，末尾补「全部应用」入口；整理模式显示全部项。
 */
export function HomeApps({ onLaunch, onOpenFolder, onOpenAll, onAdd }: HomeAppsProps) {
  const doc = useLayoutStore((s) => s.doc);
  const editMode = useLayoutStore((s) => s.editMode);
  const setEditMode = useLayoutStore((s) => s.setEditMode);
  const moveHomeItem = useLayoutStore((s) => s.moveHomeItem);
  const mergeHome = useLayoutStore((s) => s.mergeHome);
  const dissolveHomeFolder = useLayoutStore((s) => s.dissolveHomeFolder);
  const undo = useLayoutStore((s) => s.undo);
  const openMode = useSettingsStore((s) => s.openMode);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [drag, setDrag] = useState<DragState | null>(null);
  const dragRef = useRef<DragState | null>(null);
  const editedRef = useRef(editMode);
  editedRef.current = editMode;
  const gridRef = useRef<HTMLDivElement>(null);

  const items = doc.apps;
  const visibleItems = editMode ? items : items.slice(0, MAX_VISIBLE_APPS);
  const truncated = !editMode && items.length > MAX_VISIBLE_APPS;

  useEffect(() => {
    if (selectedId && !doc.apps.some((item) => item.id === selectedId)) setSelectedId(null);
  }, [doc.apps, selectedId]);

  const activate = (item: HomeItem) => {
    if (item.kind === 'folder') {
      onOpenFolder(item.id);
      return;
    }
    onLaunch(item.path);
  };

  const handleDissolve = (id: string) => {
    const item = doc.apps.find((entry) => entry.id === id);
    if (!item || item.kind !== 'folder') return;
    dissolveHomeFolder(id);
    toast(`已解散九宫格「${item.name}」，图标回到手边`, {
      tone: 'info',
      action: { label: '撤销', onClick: () => undo() },
    });
  };

  const onPointerDown = (id: string, event: ReactPointerEvent) => {
    if (event.button !== 0) return;
    if ((event.target as HTMLElement).closest('[data-remove], [data-mini-app], [data-folder-more]')) return;
    const item = doc.apps.find((entry) => entry.id === id);
    if (!item) return;

    const info = { id, sx: event.clientX, sy: event.clientY, moved: false };
    let longPress: number | null = null;
    let dragging = editedRef.current;
    const pointer = { x: info.sx, y: info.sy };
    let stopAutoScroll: (() => void) | null = null;
    const stopScroll = () => {
      if (stopAutoScroll) {
        stopAutoScroll();
        stopAutoScroll = null;
      }
    };
    const ensureAutoScroll = () => {
      if (stopAutoScroll) return;
      stopAutoScroll = startEdgeScroll(() => pointer, {
        onScroll: () => {
          const current = dragRef.current;
          if (!current) return;
          const next: DragState = {
            ...current,
            hit: hitTile(pointer.x, pointer.y, id),
          };
          dragRef.current = next;
          setDrag(next);
        },
      });
    };

    const finish = (ev: PointerEvent) => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', finish);
      window.removeEventListener('pointercancel', finish);
      if (longPress !== null) window.clearTimeout(longPress);
      stopScroll();
      if (ev.type === 'pointercancel') {
        dragRef.current = null;
        setDrag(null);
        return;
      }

      if (!info.moved && !dragging) {
        // 普通点击
        if (openMode === 'single') {
          setSelectedId(null);
          activate(item);
        } else if (selectedId === id) {
          setSelectedId(null);
          activate(item);
        } else {
          setSelectedId(id);
        }
        return;
      }
      if (!info.moved && dragging) {
        if (item.kind === 'folder') onOpenFolder(item.id);
        return;
      }
      if (!dragging) return;

      const current = dragRef.current;
      dragRef.current = null;
      setDrag(null);
      if (!current) return;

      const hit = hitTile(ev.clientX, ev.clientY, id);

      if (hit && hit.mode === 'merge') {
        const target = doc.apps.find((entry) => entry.id === hit.targetId);
        const prevIds = new Set(doc.apps.map((entry) => entry.id));
        if (mergeHome(id, hit.targetId)) {
          const merged = useLayoutStore
            .getState()
            .doc.apps.find((entry) => entry.id === hit.targetId || !prevIds.has(entry.id));
          const name = merged?.name ?? target?.name ?? '九宫格';
          toast(
            item.kind === 'folder' || target?.kind === 'folder'
              ? `已合并到「${name}」`
              : `已合并为九宫格「${name}」`,
            { tone: 'success' },
          );
        } else {
          toast('无法合并这两个图标', { tone: 'error' });
        }
        return;
      }

      let toIndex: number;
      if (hit) {
        const rest = doc.apps.filter((entry) => entry.id !== id);
        const targetIndex = rest.findIndex((entry) => entry.id === hit.targetId);
        toIndex = hit.mode === 'before' ? targetIndex : targetIndex + 1;
      } else {
        toIndex = nearestIndex(ev.clientX, ev.clientY, id, gridRef.current);
      }
      const fromIndex = doc.apps.findIndex((entry) => entry.id === id);
      if (toIndex !== fromIndex) moveHomeItem(id, toIndex);
    };

    const onMove = (ev: PointerEvent) => {
      pointer.x = ev.clientX;
      pointer.y = ev.clientY;
      if (!info.moved && Math.hypot(ev.clientX - info.sx, ev.clientY - info.sy) > 6) {
        info.moved = true;
        if (longPress !== null) {
          window.clearTimeout(longPress);
          longPress = null;
        }
        if (!dragging && !editedRef.current) {
          // 普通模式下先移动：不进入拖拽（保留给长按进入整理模式）
          return;
        }
        dragging = true;
      }
      if (!dragging || !info.moved) return;
      ensureAutoScroll();
      const next: DragState = {
        id,
        x: ev.clientX,
        y: ev.clientY,
        hit: hitTile(ev.clientX, ev.clientY, id),
      };
      dragRef.current = next;
      setDrag(next);
    };

    const onLongPress = () => {
      if (info.moved) return;
      if (!editedRef.current) {
        setEditMode(true);
        if (!hintShown) {
          hintShown = true;
          toast('整理模式：拖到另一张图标中心合并成九宫格，拖到边缘调整顺序', { tone: 'info' });
        }
      }
      dragging = true;
      info.moved = true;
      ensureAutoScroll();
      const seed: DragState = { id, x: info.sx, y: info.sy, hit: null };
      dragRef.current = seed;
      setDrag(seed);
    };

    if (editedRef.current) {
      dragging = true;
    } else {
      dragging = false;
      longPress = window.setTimeout(onLongPress, 480);
    }

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', finish);
    window.addEventListener('pointercancel', finish);
  };

  const activateByKeyboard = (id: string) => {
    const item = doc.apps.find((entry) => entry.id === id);
    if (item) activate(item);
  };

  const dragged = drag ? doc.apps.find((entry) => entry.id === drag.id) ?? null : null;

  return (
    <>
      <div
        ref={gridRef}
        className={`apps-grid${editMode ? ' is-editing' : ''}`}
        data-apps-grid
        data-app-count={items.length}
        data-app-visible={visibleItems.length}
      >
        {visibleItems.map((item) => (
          <HomeTile
            key={item.id}
            item={item}
            selected={selectedId === item.id}
            editing={editMode}
            draggable={!editMode && item.kind !== 'folder' && !!item.path}
            onDragStart={(id, event) => {
              const entry = doc.apps.find((candidate) => candidate.id === id);
              if (!entry || entry.kind === 'folder' || !entry.path) return;
              // HTML5 dragstart 只用于通知主进程发起系统原生文件拖拽，可拖进聊天 / 资源管理器
              event.preventDefault();
              event.stopPropagation();
              void api.invoke('files:start-drag', entry.path).catch(() => undefined);
            }}
            onPointerDown={onPointerDown}
            onActivate={activateByKeyboard}
            onRemove={editMode && item.kind === 'folder' ? handleDissolve : undefined}
            openMode={openMode}
            onLaunchMini={onLaunch}
            onOpenFolder={onOpenFolder}
          />
        ))}
        {!editMode && items.length > 0 && (
          <button
            type="button"
            className="home-tile home-tile--all"
            data-all-apps
            aria-label={`全部应用，共 ${items.length} 项`}
            title={
              truncated
                ? `还有 ${items.length - MAX_VISIBLE_APPS} 项未显示，点开查看全部`
                : `查看全部 ${items.length} 项`
            }
            onClick={onOpenAll}
          >
            <span className="app-icon app-icon--all" aria-hidden="true">
              <svg viewBox="0 0 24 24" width="56%" height="56%" fill="none">
                <rect x="3" y="3" width="7.4" height="7.4" rx="2.1" fill="currentColor" />
                <rect x="13.6" y="3" width="7.4" height="7.4" rx="2.1" fill="currentColor" />
                <rect x="3" y="13.6" width="7.4" height="7.4" rx="2.1" fill="currentColor" />
                <rect x="13.6" y="13.6" width="7.4" height="7.4" rx="2.1" fill="currentColor" />
              </svg>
            </span>
            <span className="home-tile__label">全部应用</span>
          </button>
        )}
        {!editMode && items.length > 0 && onAdd && (
          <button
            type="button"
            className="home-tile home-tile--all home-tile--add"
            data-add-app
            aria-label="添加应用到桌面"
            title="手动添加开始菜单应用、exe 或文件（不随桌面同步删除）"
            onClick={onAdd}
          >
            <span className="app-icon app-icon--all" aria-hidden="true">
              <svg viewBox="0 0 24 24" width="50%" height="50%" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                <path d="M12 5v14M5 12h14" />
              </svg>
            </span>
            <span className="home-tile__label">添加</span>
          </button>
        )}
        {items.length === 0 && (
          <p className="apps-empty" data-apps-empty>
            桌面上还没有可同步的快捷方式或文件
          </p>
        )}
      </div>

      {drag &&
        dragged &&
        createPortal(
          <>
            <DragGhost item={dragged} x={drag.x} y={drag.y} />
            {drag.hit && drag.hit.mode === 'merge' && (
              <div
                className="apps-drop apps-drop--merge"
                aria-hidden="true"
                style={{
                  left: drag.hit.rect.left + 4,
                  top: drag.hit.rect.top + 4,
                  width: drag.hit.rect.width - 8,
                  height: drag.hit.rect.height - 8,
                }}
              />
            )}
            {drag.hit && drag.hit.mode !== 'merge' && (
              <div
                className={`apps-drop apps-drop--line apps-drop--${drag.hit.mode}`}
                aria-hidden="true"
                style={{
                  left: drag.hit.mode === 'before' ? drag.hit.rect.left - 8 : drag.hit.rect.left + drag.hit.rect.width + 2,
                  top: drag.hit.rect.top + 4,
                  height: drag.hit.rect.height - 8,
                }}
              />
            )}
          </>,
          document.body,
        )}
    </>
  );
}
