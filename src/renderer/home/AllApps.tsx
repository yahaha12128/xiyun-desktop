import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { AppKind, FolderItem, HomeItem } from '@shared/schema';
import { useFocusTrap } from '@/ui/useFocusTrap';
import { AppIcon } from './Tile';
import './home.css';

interface AllAppsProps {
  items: HomeItem[];
  onClose: () => void;
  onLaunch: (path: string) => void;
  onOpenFolder: (id: string) => void;
}

interface Entry {
  key: string;
  name: string;
  path: string;
  type?: AppKind;
  folder?: string;
}

/** 全部应用浮层：列出桌面同步来的全部应用与文件（含九宫格成员），支持搜索与直接打开 */
export function AllApps({ items, onClose, onLaunch, onOpenFolder }: AllAppsProps) {
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  useFocusTrap(panelRef, { initialFocus: '.allapps__search input' });

  const folders = useMemo(() => items.filter((item): item is FolderItem => item.kind === 'folder'), [items]);
  const deskApps = useMemo(() => items.filter((item) => item.kind === 'app'), [items]);
  const totalApps = useMemo(
    () => items.reduce((sum, item) => sum + (item.kind === 'folder' ? item.apps.length : 1), 0),
    [items],
  );

  const flat = useMemo<Entry[]>(() => {
    const out: Entry[] = [];
    for (const item of items) {
      if (item.kind === 'app') {
        out.push({ key: item.id, name: item.name, path: item.path, type: item.type });
      } else {
        for (const app of item.apps) {
          out.push({
            key: `${item.id}:${app.id}`,
            name: app.name,
            path: app.path,
            type: app.type,
            folder: item.name,
          });
        }
      }
    }
    return out;
  }, [items]);

  const trimmed = query.trim().toLowerCase();
  const matched = useMemo(() => {
    if (!trimmed) return flat;
    return flat.filter(
      (entry) =>
        entry.name.toLowerCase().includes(trimmed) ||
        (entry.folder ? entry.folder.toLowerCase().includes(trimmed) : false),
    );
  }, [flat, trimmed]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey, true);
    const timer = window.setTimeout(() => inputRef.current?.focus(), 30);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      window.clearTimeout(timer);
    };
  }, [onClose]);

  const openApp = (path: string) => {
    onLaunch(path);
    onClose();
  };

  const openFolder = (id: string) => {
    onClose();
    onOpenFolder(id);
  };

  const renderTile = (entry: Entry) => (
    <button
      key={entry.key}
      type="button"
      className="allapps__tile"
      title={entry.folder ? `${entry.name} · ${entry.folder}` : entry.name}
      onClick={() => openApp(entry.path)}
    >
      <AppIcon name={entry.name} path={entry.path} kind={entry.type} />
      <span className="allapps__label">{entry.name}</span>
      {entry.folder && <span className="allapps__sub">{entry.folder}</span>}
    </button>
  );

  return createPortal(
    <div
      className="overlay-backdrop allapps-backdrop"
      data-modal
      data-interactive
      onPointerDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="allapps" ref={panelRef} role="dialog" aria-label="全部应用">
        <header className="allapps__head">
          <div className="allapps__head-text">
            <div className="allapps__title">全部应用</div>
            <div className="allapps__meta">
              {trimmed ? `找到 ${matched.length} 项` : `共 ${totalApps} 项 · 包含桌面的文件与九宫格`}
            </div>
          </div>
          <button
            type="button"
            className="allapps__done"
            aria-label="关闭全部应用"
            title="关闭 (Esc)"
            onClick={onClose}
          >
            ×
          </button>
        </header>

        <label className="allapps__search">
          <svg viewBox="0 0 16 16" width="14" height="14" fill="none" aria-hidden="true">
            <circle cx="7" cy="7" r="4.4" stroke="currentColor" strokeWidth="1.4" />
            <path d="M10.4 10.4 13.4 13.4" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
          </svg>
          <input
            ref={inputRef}
            type="text"
            value={query}
            placeholder="搜索应用与文件"
            aria-label="搜索应用与文件"
            spellCheck={false}
            onChange={(event) => setQuery(event.target.value)}
          />
          {query && (
            <button type="button" className="allapps__clear" aria-label="清空搜索" onClick={() => setQuery('')}>
              ×
            </button>
          )}
        </label>

        <div className="allapps__body scroll-thin">
          {trimmed ? (
            matched.length > 0 ? (
              <div className="allapps__grid" data-allapps-grid>
                {matched.map(renderTile)}
              </div>
            ) : (
              <p className="allapps__empty">没有找到「{query.trim()}」</p>
            )
          ) : items.length === 0 ? (
            <p className="allapps__empty">桌面上还没有可同步的快捷方式或文件</p>
          ) : (
            <>
              {deskApps.length > 0 && (
                <section className="allapps__sec">
                  <div className="allapps__sec-head">
                    <span>桌面</span>
                    <small>{deskApps.length}</small>
                  </div>
                  <div className="allapps__grid" data-allapps-grid>
                    {deskApps.map((item) =>
                      renderTile({
                        key: item.id,
                        name: item.name,
                        path: item.path,
                        type: item.type,
                      }),
                    )}
                  </div>
                </section>
              )}
              {folders.map((folder) => (
                <section className="allapps__sec" key={folder.id}>
                  <div className="allapps__sec-head">
                    <span>{folder.name}</span>
                    <small>{folder.apps.length}</small>
                    <button
                      type="button"
                      className="allapps__fold"
                      onClick={() => openFolder(folder.id)}
                      title={`打开「${folder.name}」九宫格`}
                    >
                      打开九宫格 ›
                    </button>
                  </div>
                  <div className="allapps__grid">
                    {folder.apps.map((app) =>
                      renderTile({
                        key: `${folder.id}:${app.id}`,
                        name: app.name,
                        path: app.path,
                        type: app.type,
                      }),
                    )}
                  </div>
                </section>
              ))}
            </>
          )}
        </div>
      </div>
    </div>,
    document.querySelector('.panel') ?? document.body,
  );
}
