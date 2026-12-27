import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { FolderItem } from '@shared/schema';
import type { OpenMode } from '@/core/settings/store';
import { useFocusTrap } from '@/ui/useFocusTrap';
import { DragGhost, HomeTile } from './Tile';
import { useTileDrag } from './useTileDrag';

interface GridOverlayProps {
  folder: FolderItem;
  openMode?: OpenMode;
  onClose: () => void;
  onDissolve: () => void;
  /** 返回错误文案表示重命名失败，返回 null 表示成功 */
  onRename: (name: string) => string | null;
  onRemoveApp: (appId: string) => void;
  onReorder: (from: number, to: number) => void;
  onLaunch: (name: string, path: string) => void;
}

const PAGE_SIZE = 9;

/**
 * 九宫格展开面板（参考手机大文件夹）：点开后就是「文件夹名 + 3×3 图标网格」，
 * 点图标直接启动，点空白 / 右上角关闭。重命名、解散、排序等高级操作收进「···」更多菜单，不干扰主界面。
 */
export function GridOverlay({
  folder,
  openMode = 'single',
  onClose,
  onDissolve,
  onRename,
  onRemoveApp,
  onReorder,
  onLaunch,
}: GridOverlayProps) {
  const [page, setPage] = useState(0);
  const [moreOpen, setMoreOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(folder.name);
  const [nameError, setNameError] = useState('');
  const panelRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const lastTapRef = useRef<{ id: string; at: number } | null>(null);
  useFocusTrap(panelRef, { initialFocus: '.grid-panel__close' });

  const pageCount = Math.max(1, Math.ceil(folder.apps.length / PAGE_SIZE));
  const safePage = Math.min(page, pageCount - 1);
  const pageApps = folder.apps.slice(safePage * PAGE_SIZE, safePage * PAGE_SIZE + PAGE_SIZE);
  const launchApp = (app: { name: string; path: string }) => onLaunch(app.name, app.path);

  const { drag, start } = useTileDrag({
    onTap: (id) => {
      const app = folder.apps.find((a) => a.id === id);
      if (!app) return;
      if (openMode === 'single') {
        launchApp(app);
        return;
      }
      const now = Date.now();
      const last = lastTapRef.current;
      if (last && last.id === id && now - last.at <= 450) {
        lastTapRef.current = null;
        launchApp(app);
      } else {
        lastTapRef.current = { id, at: now };
      }
    },
    onDrop: (id, targetId, point) => {
      const from = folder.apps.findIndex((a) => a.id === id);
      if (from < 0) return;
      if (targetId) {
        const to = folder.apps.findIndex((a) => a.id === targetId);
        if (to >= 0 && to !== from) onReorder(from, to);
        return;
      }
      const rect = panelRef.current?.getBoundingClientRect();
      const inside =
        !!rect &&
        point.x >= rect.left &&
        point.x <= rect.right &&
        point.y >= rect.top &&
        point.y <= rect.bottom;
      if (!inside) onRemoveApp(id);
    },
  });

  const startRename = () => {
    setDraft(folder.name);
    setNameError('');
    setEditing(true);
    setMoreOpen(false);
    window.setTimeout(() => {
      inputRef.current?.focus();
      inputRef.current?.select();
    }, 0);
  };

  const cancelRename = () => {
    setEditing(false);
    setDraft(folder.name);
    setNameError('');
  };

  const commitRename = () => {
    const error = onRename(draft);
    if (error) {
      setNameError(error);
      return;
    }
    setEditing(false);
    setNameError('');
  };

  const onInputKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      commitRename();
    } else if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      cancelRename();
    }
  };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (editing) {
          setEditing(false);
          setDraft(folder.name);
          setNameError('');
        } else if (moreOpen) {
          setMoreOpen(false);
        } else {
          onClose();
        }
        return;
      }
      if (editing || pageCount <= 1) return;
      if (event.key === 'ArrowLeft') setPage(Math.max(0, Math.min(page, pageCount - 1) - 1));
      if (event.key === 'ArrowRight') setPage(Math.min(pageCount - 1, page + 1));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, editing, moreOpen, folder.name, page, pageCount]);

  useEffect(() => {
    if (safePage !== page) setPage(safePage);
  }, [safePage, page]);

  const draggedApp = drag ? folder.apps.find((app) => app.id === drag.id) ?? null : null;
  const dragged = draggedApp ? { kind: 'app' as const, ...draggedApp } : null;

  return createPortal(
    <div
      className="overlay-backdrop grid-backdrop"
      data-modal
      data-interactive
      onPointerDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        className="grid-panel"
        ref={panelRef}
        role="dialog"
        aria-label={`${folder.name} 九宫格`}
      >
        <header className="grid-panel__head">
          <div className="grid-panel__title">
            {editing ? (
              <div className="grid-panel__rename">
                <input
                  ref={inputRef}
                  className="grid-panel__rename-input"
                  value={draft}
                  maxLength={12}
                  onChange={(event) => {
                    setDraft(event.target.value);
                    if (nameError) setNameError('');
                  }}
                  onKeyDown={onInputKeyDown}
                  onBlur={commitRename}
                  aria-label="九宫格名称"
                  spellCheck={false}
                />
                <button
                  type="button"
                  className="btn btn--primary grid-panel__rename-ok"
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={commitRename}
                >
                  保存
                </button>
              </div>
            ) : (
              <span className="grid-panel__name">{folder.name}</span>
            )}
            {nameError && <span className="grid-panel__error">{nameError}</span>}
          </div>
          <div className="grid-panel__head-actions">
            <button
              type="button"
              className="grid-panel__more"
              aria-label="更多操作"
              aria-expanded={moreOpen}
              title="更多操作"
              onClick={() => setMoreOpen((v) => !v)}
            >
              ···
            </button>
            <button type="button" className="grid-panel__close" aria-label="关闭" title="关闭" onClick={onClose}>
              ×
            </button>
          </div>
        </header>

        {moreOpen && (
          <div className="grid-panel__menu" role="menu">
            <button type="button" role="menuitem" onClick={startRename}>
              重命名
            </button>
            <button type="button" role="menuitem" className="is-danger" onClick={onDissolve}>
              解散九宫格
            </button>
          </div>
        )}

        <div className="grid-panel__board">
          {pageApps.map((app) => (
            <div key={app.id} className="grid-cell">
              <HomeTile
                item={{ kind: 'app', ...app }}
                onPointerDown={start}
                onActivate={() => launchApp(app)}
              />
            </div>
          ))}
        </div>

        {pageCount > 1 && (
          <div className="pager">
            <button
              type="button"
              className="pager__btn"
              onClick={() => setPage(Math.max(0, safePage - 1))}
              disabled={safePage === 0}
              aria-label="上一页"
            >
              ‹
            </button>
            <div className="pager__dots">
              {Array.from({ length: pageCount }).map((_, index) => (
                <button
                  key={index}
                  type="button"
                  className={`pager__dot${index === safePage ? ' is-active' : ''}`}
                  onClick={() => setPage(index)}
                  aria-label={`第 ${index + 1} 页`}
                />
              ))}
            </div>
            <button
              type="button"
              className="pager__btn"
              onClick={() => setPage(Math.min(pageCount - 1, safePage + 1))}
              disabled={safePage >= pageCount - 1}
              aria-label="下一页"
            >
              ›
            </button>
          </div>
        )}
      </div>
      {drag && dragged && createPortal(<DragGhost item={dragged} x={drag.x} y={drag.y} />, document.body)}
    </div>,
    document.querySelector('.panel') ?? document.body,
  );
}
