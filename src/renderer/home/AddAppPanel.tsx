import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { StartMenuApp } from '@shared/ipc';
import { api } from '@/bridge/api';
import { useIconStore } from '@/core/apps/icons';
import { useLayoutStore } from '@/core/layout/store';
import { useFocusTrap } from '@/ui/useFocusTrap';
import { toast } from '@/ui/toast';
import { AppIcon } from './Tile';
import './home.css';

/** 「添加应用」浮层：搜索开始菜单应用一键固定，也可从文件选择 exe / 快捷方式 */
export function AddAppPanel({ onClose }: { onClose: () => void }) {
  const [apps, setApps] = useState<StartMenuApp[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const addManualApps = useLayoutStore((s) => s.addManualApps);
  const docApps = useLayoutStore((s) => s.doc.apps);
  useFocusTrap(panelRef, { initialFocus: '.addapps__search input' });

  const pinned = useMemo(() => {
    const set = new Set<string>();
    for (const item of docApps) {
      if (item.kind === 'folder') for (const app of item.apps) set.add(app.path.toLowerCase());
      else set.add(item.path.toLowerCase());
    }
    return set;
  }, [docApps]);

  useEffect(() => {
    let alive = true;
    void api
      .invoke('apps:start-menu')
      .then((list) => {
        if (!alive) return;
        setApps(list);
        setLoading(false);
        // 给前 80 个条目补图标；已经拿过的（本次会话里）不再重复批量提取
        const known = useIconStore.getState().icons;
        const sample = list
          .slice(0, 80)
          .map((item) => item.path)
          .filter((file) => !known[file]);
        if (sample.length) {
          void api
            .invoke('apps:icons', sample)
            .then((record) => {
              for (const [path, icon] of Object.entries(record)) {
                if (icon) useIconStore.getState().setIcon(path, icon);
              }
            })
            .catch(() => undefined);
        }
      })
      .catch(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);

  const trimmed = query.trim().toLowerCase();
  const filtered = useMemo(() => {
    const list = trimmed
      ? apps.filter(
          (app) =>
            app.name.toLowerCase().includes(trimmed) || app.path.toLowerCase().includes(trimmed),
        )
      : apps;
    return list.slice(0, 200);
  }, [apps, trimmed]);

  const addEntry = (entry: StartMenuApp) => {
    if (busy || pinned.has(entry.path.toLowerCase())) return;
    setBusy(entry.path);
    void api
      .invoke('apps:resolve-paths', [entry.path])
      .then((resolved) => {
        if (!resolved.length) {
          toast(`「${entry.name}」已不存在或无法读取`, { tone: 'error' });
          return;
        }
        for (const app of resolved) {
          if (app.icon) useIconStore.getState().setIcon(app.path, app.icon);
        }
        const added = addManualApps(resolved);
        toast(added > 0 ? `已添加「${entry.name}」` : `「${entry.name}」已经在面板上了`, {
          tone: added > 0 ? 'success' : 'info',
        });
      })
      .catch(() => toast('添加失败：无法与主进程通信', { tone: 'error' }))
      .finally(() => setBusy(null));
  };

  const pickFromFile = () => {
    void api
      .invoke('apps:pick')
      .then((picked) => {
        if (!picked || picked.length === 0) return;
        for (const app of picked) {
          if (app.icon) useIconStore.getState().setIcon(app.path, app.icon);
        }
        const added = addManualApps(picked);
        toast(added > 0 ? `已添加 ${added} 个项目` : '这些项目已经在面板上了', {
          tone: added > 0 ? 'success' : 'info',
        });
        if (added > 0) onClose();
      })
      .catch(() => toast('添加失败：无法与主进程通信', { tone: 'error' }));
  };

  return createPortal(
    <div
      className="overlay-backdrop addapps-backdrop"
      data-modal
      data-interactive
      onPointerDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="addapps" ref={panelRef} role="dialog" aria-modal="true" aria-label="添加应用">
        <header className="allapps__head">
          <div className="allapps__head-text">
            <div className="allapps__title">添加应用</div>
            <div className="allapps__meta">从开始菜单搜索并固定到手边，不随桌面同步删除</div>
          </div>
          <button
            type="button"
            className="allapps__done"
            aria-label="关闭添加应用"
            title="关闭 (Esc)"
            onClick={onClose}
          >
            ×
          </button>
        </header>
        <label className="allapps__search addapps__search">
          <svg viewBox="0 0 16 16" width="14" height="14" fill="none" aria-hidden="true">
            <circle cx="7" cy="7" r="4.4" stroke="currentColor" strokeWidth="1.4" />
            <path d="M10.4 10.4 13.4 13.4" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
          </svg>
          <input
            type="text"
            value={query}
            placeholder="搜索开始菜单应用…"
            aria-label="搜索开始菜单应用"
            spellCheck={false}
            onChange={(event) => setQuery(event.target.value)}
          />
          {query && (
            <button type="button" className="allapps__clear" aria-label="清空搜索" onClick={() => setQuery('')}>
              ×
            </button>
          )}
        </label>
        <div className="addapps__body scroll-thin">
          {loading ? (
            <p className="addapps__empty">正在读取开始菜单…</p>
          ) : filtered.length === 0 ? (
            <p className="addapps__empty">没有找到「{query.trim()}」</p>
          ) : (
            filtered.map((entry) => {
              const isPinned = pinned.has(entry.path.toLowerCase());
              return (
                <button
                  key={entry.path}
                  type="button"
                  className={`addapps__row${isPinned ? ' is-pinned' : ''}`}
                  title={entry.path}
                  disabled={isPinned || busy === entry.path}
                  onClick={() => addEntry(entry)}
                >
                  <AppIcon name={entry.name} path={entry.path} kind="shortcut" />
                  <span className="addapps__name">
                    <b>{entry.name}</b>
                    <small>{entry.path}</small>
                  </span>
                  <span className="addapps__action">
                    {isPinned ? '已添加' : busy === entry.path ? '…' : '＋'}
                  </span>
                </button>
              );
            })
          )}
        </div>
        <footer className="addapps__foot">
          <button type="button" className="btn" onClick={pickFromFile}>
            从文件选择 exe / 快捷方式…
          </button>
        </footer>
      </div>
    </div>,
    document.querySelector('.panel') ?? document.body,
  );
}
