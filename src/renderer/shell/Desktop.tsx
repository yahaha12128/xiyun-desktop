import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { MouseEvent as ReactMouseEvent } from 'react';
import type { FolderItem } from '@shared/schema';
import { api } from '@/bridge/api';
import { useDataStore } from '@/bridge/data';
import { useIconStore } from '@/core/apps/icons';
import { useLayoutStore } from '@/core/layout/store';
import { registry } from '@/core/registry';
import { useSettingsStore } from '@/core/settings/store';
import { useUiStore } from '@/core/ui/store';
import { AddAppPanel } from '@/home/AddAppPanel';
import { AllApps } from '@/home/AllApps';
import { GridOverlay } from '@/home/GridOverlay';
import { HomeApps } from '@/home/HomeApps';
import { stats } from '@/widgets/todo/model';
import { toast } from '@/ui/toast';
import { ContextMenu, type MenuEntry } from './ContextMenu';
import { Hero } from './Hero';
import { WidgetFrame } from './WidgetFrame';

/**
 * M5 纵向流面板：此刻（Hero）→ 今天（卡片）→ 桌面（图标流）→ 工具（卡片 + 添加组件）。
 * 上下边缘渐隐提示还有内容，整条流纵向滚动，不再分页 / 左右滑动。
 */
export function Desktop({ onCollapse }: { onCollapse?: () => void }) {
  const doc = useLayoutStore((s) => s.doc);
  const widgets = doc.widgets;
  const editMode = useLayoutStore((s) => s.editMode);
  const setEditMode = useLayoutStore((s) => s.setEditMode);
  const undo = useLayoutStore((s) => s.undo);
  const addWidget = useLayoutStore((s) => s.addWidget);
  const dissolveHomeFolder = useLayoutStore((s) => s.dissolveHomeFolder);
  const renameHomeFolder = useLayoutStore((s) => s.renameHomeFolder);
  const removeAppFromHomeFolder = useLayoutStore((s) => s.removeAppFromHomeFolder);
  const reorderFolderApp = useLayoutStore((s) => s.reorderFolderApp);
  const removeHomeItem = useLayoutStore((s) => s.removeHomeItem);
  const syncDesktop = useLayoutStore((s) => s.syncDesktop);
  const autoGroupHome = useLayoutStore((s) => s.autoGroupHome);
  const setPaletteOpen = useUiStore((s) => s.setPaletteOpen);
  const setSettingsOpen = useUiStore((s) => s.setSettingsOpen);
  const edgeHide = useSettingsStore((s) => s.edgeHide);
  const setEdgeHide = useSettingsStore((s) => s.setEdgeHide);
  const openMode = useSettingsStore((s) => s.openMode);

  const [menu, setMenu] = useState<{ x: number; y: number; tileId?: string } | null>(null);
  const [openFolderId, setOpenFolderId] = useState<string | null>(null);
  const [allAppsOpen, setAllAppsOpen] = useState(false);
  const [addAppOpen, setAddAppOpen] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [fade, setFade] = useState({ top: false, bottom: false });
  const flowRef = useRef<HTMLDivElement>(null);
  const addRef = useRef<HTMLDivElement>(null);

  const todayWidgets = widgets.filter((w) => w.section === 'today');
  const toolsWidgets = widgets.filter((w) => w.section === 'tools');

  // 上下边缘渐隐：内容超出可视高度时才提示
  const updateFade = useCallback(() => {
    const el = flowRef.current;
    if (!el) return;
    const top = el.scrollTop > 4;
    const bottom = el.scrollTop + el.clientHeight < el.scrollHeight - 4;
    setFade((prev) => (prev.top === top && prev.bottom === bottom ? prev : { top, bottom }));
  }, []);

  useEffect(() => {
    const el = flowRef.current;
    if (!el) return undefined;
    updateFade();
    el.addEventListener('scroll', updateFade, { passive: true });
    const observer = new ResizeObserver(updateFade);
    observer.observe(el);
    const timer = window.setTimeout(updateFade, 400);
    return () => {
      el.removeEventListener('scroll', updateFade);
      observer.disconnect();
      window.clearTimeout(timer);
    };
  }, [updateFade, widgets.length, doc.apps.length, addOpen]);

  const folder = openFolderId
    ? (doc.apps.find(
        (item): item is FolderItem => item.id === openFolderId && item.kind === 'folder',
      ) ?? null)
    : null;
  useEffect(() => {
    if (openFolderId && !folder) setOpenFolderId(null);
  }, [openFolderId, folder]);

  useEffect(() => {
    if (editMode) {
      setOpenFolderId(null);
      setAllAppsOpen(false);
    }
  }, [editMode]);

  useEffect(() => {
    if (!menu) return undefined;
    const close = () => setMenu(null);
    window.addEventListener('blur', close);
    return () => window.removeEventListener('blur', close);
  }, [menu]);

  useEffect(() => {
    if (!addOpen) return undefined;
    const onDown = (event: PointerEvent) => {
      const target = event.target instanceof Element ? event.target : null;
      // 只有点在弹层或「添加组件」按钮上才保留；面板空白、其他组件、菜单外区域都关闭
      if (target?.closest('.add-pop, [data-add-widget]')) return;
      setAddOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setAddOpen(false);
    };
    window.addEventListener('pointerdown', onDown, true);
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('pointerdown', onDown, true);
      window.removeEventListener('keydown', onKey, true);
    };
  }, [addOpen]);

  const launch = useCallback((path: string) => {
    void api
      .invoke('apps:launch', path)
      .then((ok) => {
        if (!ok) toast('打开失败：文件可能已被移动或删除', { tone: 'error' });
      })
      .catch(() => toast('打开失败：无法与主进程通信', { tone: 'error' }));
  }, []);

  const reveal = (name: string, path: string) => {
    void api
      .invoke('apps:reveal', path)
      .then((ok) => {
        if (!ok) toast(`找不到「${name}」，可能已被移动或删除`, { tone: 'error' });
      })
      .catch(() => toast('无法打开资源管理器', { tone: 'error' }));
  };

  const dissolve = (id: string) => {
    dissolveHomeFolder(id);
    setOpenFolderId(null);
    toast('已解散九宫格，图标回到手边', {
      tone: 'info',
      action: { label: '撤销', onClick: () => undo() },
    });
  };

  const syncNow = () => {
    void api
      .invoke('apps:rescan')
      .then(async () => {
        await new Promise((resolve) => setTimeout(resolve, 160));
        syncDesktop(useDataStore.getState().snapshot.apps);
        toast('已同步桌面与文件', { tone: 'success' });
      })
      .catch(() => toast('同步失败：无法与主进程通信', { tone: 'error' }));
  };

  const onContextMenu = (event: ReactMouseEvent<HTMLDivElement>) => {
    event.preventDefault();
    const target = event.target as HTMLElement;
    const tileEl = target.closest('[data-tile-id]') as HTMLElement | null;
    setMenu({ x: event.clientX, y: event.clientY, tileId: tileEl?.dataset.tileId });
  };

  const openMenuFromButton = (anchor: DOMRect) => {
    const x = Math.max(12, Math.min(window.innerWidth - 216, anchor.right - 204));
    setMenu({ x, y: Math.round(anchor.bottom + 10) });
  };

  const menuEntries = useMemo<MenuEntry[]>(() => {
    if (!menu) return [];
    if (menu.tileId) {
      const item = doc.apps.find((entry) => entry.id === menu.tileId);
      if (item) {
        if (item.kind === 'folder') {
          return [
            { type: 'item', label: '展开九宫格', onSelect: () => setOpenFolderId(item.id) },
            { type: 'divider' },
            { type: 'item', label: '解散九宫格', onSelect: () => dissolve(item.id) },
          ];
        }
        return [
          { type: 'item', label: `打开「${item.name}」`, onSelect: () => launch(item.path) },
          { type: 'divider' },
          {
            type: 'item',
            label: '在资源管理器中显示',
            onSelect: () => reveal(item.name, item.path),
          },
          ...(item.manual
            ? [
                { type: 'divider' as const },
                {
                  type: 'item' as const,
                  label: '从面板移除',
                  danger: true,
                  onSelect: () => {
                    removeHomeItem(item.id);
                    toast(`已移除「${item.name}」`, {
                      tone: 'info',
                      action: { label: '撤销', onClick: () => undo() },
                    });
                  },
                },
              ]
            : []),
        ];
      }
    }
    const entries: MenuEntry[] = [
      {
        type: 'item',
        label: '工具箱',
        onSelect: () => window.dispatchEvent(new CustomEvent('fudao:open-plugin', { detail: '' })),
      },
      { type: 'item', label: '搜索…', hint: 'Ctrl + K', onSelect: () => setPaletteOpen(true) },
      {
        type: 'item',
        label: editMode ? '完成整理' : '整理模式',
        hint: 'Ctrl + E',
        checked: editMode,
        onSelect: () => setEditMode(!editMode),
      },
      { type: 'item', label: '同步桌面与文件', onSelect: syncNow },
      { type: 'item', label: '全部应用…', onSelect: () => setAllAppsOpen(true) },
      { type: 'divider' },
      {
        type: 'item',
        label: '贴边隐藏',
        checked: edgeHide,
        onSelect: () => {
          const next = !edgeHide;
          setEdgeHide(next);
          toast(next ? '已开启贴边隐藏' : '已关闭贴边隐藏', { tone: 'info' });
        },
      },
      {
        type: 'item',
        label: '收起面板',
        hint: '移到屏幕边缘展开',
        disabled: !edgeHide,
        onSelect: () => onCollapse?.(),
      },
      { type: 'divider' },
      { type: 'item', label: '设置…', hint: 'Ctrl + ,', onSelect: () => setSettingsOpen(true) },
    ];
    return entries;
  }, [menu, doc.apps, editMode, edgeHide, onCollapse, launch, removeHomeItem, undo, setEditMode, setEdgeHide, setPaletteOpen, setSettingsOpen]);

  // 「今天」段右侧的完成统计
  const todoMeta = useMemo(() => {
    const todo = todayWidgets.find((w) => w.type === 'todo');
    if (!todo) return '';
    const items = (todo.settings as { items?: Array<{ text: string; done: boolean; createdAt: number }> }).items ?? [];
    const { total, done } = stats(items as Parameters<typeof stats>[0]);
    return total > 0 ? `${done} / ${total} 已完成` : '';
  }, [todayWidgets]);

  const appCount = useMemo(
    () => doc.apps.reduce((sum, item) => sum + (item.kind === 'folder' ? item.apps.length : 1), 0),
    [doc.apps],
  );

  const handleAdd = (type: string, name: string, span: number) => {
    const result = addWidget(type, span);
    setAddOpen(false);
    toast(`已添加「${name}」`, { tone: 'success' });
    window.requestAnimationFrame(() => {
      const el = document.querySelector<HTMLElement>(`[data-widget-id="${result.id}"]`);
      el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
  };

  return (
    <>
      <div className={`flow-wrap${fade.top ? ' has-top' : ''}${fade.bottom ? ' has-bottom' : ''}`}>
        <button
          type="button"
          className="flow-menu"
          data-hero-menu
          aria-label="面板菜单"
          aria-haspopup="menu"
          title="菜单：搜索 / 整理 / 同步 / 设置"
          onClick={(event) => openMenuFromButton(event.currentTarget.getBoundingClientRect())}
        >
          <svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden="true">
            <circle cx="4" cy="9" r="1.55" fill="currentColor" />
            <circle cx="9" cy="9" r="1.55" fill="currentColor" />
            <circle cx="14" cy="9" r="1.55" fill="currentColor" />
          </svg>
        </button>
        <div
          ref={flowRef}
          className={`flow${editMode ? ' is-editing' : ''}`}
          data-flow
          onContextMenu={onContextMenu}
        >
          <div className="flow__inner">
          <Hero />

          {todayWidgets.length > 0 && (
            <section className="flow-sec" data-section="today">
              <div className="flow-sec__head">
                <span className="flow-sec__label">今天</span>
                {todoMeta && <span className="flow-sec__meta">{todoMeta}</span>}
              </div>
              <div className="cards" data-cards="today">
                {todayWidgets.map((widget) => (
                  <WidgetFrame key={widget.id} instance={widget} />
                ))}
              </div>
            </section>
          )}

          <section className="flow-sec" data-section="apps">
            <div className="flow-sec__head">
              <span className="flow-sec__label">桌面</span>
              <span className="flow-sec__head-actions">
                {!editMode && appCount > 0 && (
                  <button
                    type="button"
                    className="flow-sec__link"
                    data-auto-group
                    title="按类型把散落的图标收进九宫格（可撤销）"
                    onClick={() => {
                      const result = autoGroupHome();
                      if (result.moved === 0) {
                        toast('散落图标里同类型不足 2 个，暂时不用归组', { tone: 'info' });
                        return;
                      }
                      toast(
                        result.groups > 0
                          ? `已自动归组 ${result.groups} 组 / 移动 ${result.moved} 个图标`
                          : `已把 ${result.moved} 个图标并进同名九宫格`,
                        {
                          tone: 'success',
                          action: { label: '撤销', onClick: () => useLayoutStore.getState().undo() },
                        },
                      );
                    }}
                  >
                    自动归组
                  </button>
                )}
                <span className="flow-sec__meta" data-sync-meta>
                  {editMode ? '整理中 · 拖动图标排序，拖到另一个图标上合并' : `已同步 · ${appCount} 项`}
                </span>
              </span>
            </div>
            <HomeApps
              onLaunch={launch}
              onOpenFolder={(id) => setOpenFolderId(id)}
              onOpenAll={() => setAllAppsOpen(true)}
              onAdd={() => setAddAppOpen(true)}
            />
          </section>

          <section className="flow-sec" data-section="tools">
            <div className="flow-sec__head">
              <span className="flow-sec__label">工具</span>
            </div>
            {toolsWidgets.length > 0 && (
              <div className="cards" data-cards="tools">
                {toolsWidgets.map((widget) => (
                  <WidgetFrame key={widget.id} instance={widget} />
                ))}
              </div>
            )}
            <div className="flow-add" ref={addRef}>
              <button
                type="button"
                className={`flow-add__btn${addOpen ? ' is-open' : ''}`}
                data-add-widget
                aria-expanded={addOpen}
                onClick={() => setAddOpen((v) => !v)}
              >
                <b aria-hidden="true">＋</b> 添加组件
              </button>
              {addOpen && (
                <div className="add-pop" role="menu" aria-label="添加组件">
                  <div className="add-pop__title">添加到面板</div>
                  <div className="add-pop__list">
                    {registry.map((def) => (
                      <button
                        key={def.id}
                        type="button"
                        className="add-pop__item"
                        onClick={() => handleAdd(def.id, def.name, def.defaultSize.w >= 3 ? 2 : 1)}
                      >
                        <span className="add-pop__name">{def.name}</span>
                        <small>{def.defaultSize.w >= 3 ? '整行' : '半宽'}</small>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </section>
          </div>
        </div>
      </div>

      {menu && (
        <ContextMenu x={menu.x} y={menu.y} entries={menuEntries} onClose={() => setMenu(null)} />
      )}

      {folder && (
        <GridOverlay
          key={folder.id}
          folder={folder}
          openMode={openMode}
          onClose={() => setOpenFolderId(null)}
          onDissolve={() => dissolve(folder.id)}
          onRename={(name) => renameHomeFolder(folder.id, name)}
          onRemoveApp={(appId) => {
            const moved = folder.apps.find((app) => app.id === appId);
            removeAppFromHomeFolder(folder.id, appId);
            const after = useLayoutStore.getState().doc;
            if (!after.apps.some((item) => item.id === folder.id && item.kind === 'folder')) {
              setOpenFolderId(null);
            }
            toast(`已移出「${moved?.name ?? '应用'}」到桌面图标`, {
              tone: 'info',
              action: { label: '撤销', onClick: () => undo() },
            });
          }}
          onReorder={(from, to) => reorderFolderApp(folder.id, from, to)}
          onLaunch={(name, path) => {
            void api
              .invoke('apps:launch', path)
              .then((ok) => {
                if (!ok) toast(`打开「${name}」失败：文件可能已被移动或删除`, { tone: 'error' });
              })
              .catch(() => toast('打开失败：无法与主进程通信', { tone: 'error' }));
          }}
        />
      )}

      {allAppsOpen && (
        <AllApps
          items={doc.apps}
          onClose={() => setAllAppsOpen(false)}
          onLaunch={launch}
          onOpenFolder={(id) => setOpenFolderId(id)}
        />
      )}
      {addAppOpen && <AddAppPanel onClose={() => setAddAppOpen(false)} />}
    </>
  );
}
