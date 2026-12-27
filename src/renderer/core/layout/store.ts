import { create } from 'zustand';
import {
  parseLayout,
  type AppInfo,
  type HomeItem,
  type LayoutDoc,
  type WidgetInstance,
  type WidgetSection,
} from '@shared/schema';
import { api } from '@/bridge/api';
import { useDataStore } from '@/bridge/data';
import {
  appsOf,
  autoGroupHomeItems,
  type AutoGroupResult,
  buildInitialHomeApps,
  detachAppFromFolder,
  folderNameError,
  mergeHomeItems,
  moveBeside,
  moveById,
  renameFolderInList,
  reorderFolderApps,
  syncHomeApps,
  toAppRef,
} from '../home/model';
import { createDefaultLayout, defaultSectionFor, groupWidgets, newId } from './defaults';

const HISTORY_LIMIT = 20;

let saveTimer: ReturnType<typeof setTimeout> | null = null;
let initPromise: Promise<void> | null = null;

function scheduleSave(doc: LayoutDoc): void {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    saveTimer = null;
    void api.invoke('layout:save', doc);
  }, 350);
}

/** 立刻把等待中的保存落盘（关窗 / 刷新前调用，避免最后一次修改丢失） */
export function flushLayoutSave(): void {
  if (!saveTimer) return;
  clearTimeout(saveTimer);
  saveTimer = null;
  const doc = useLayoutStore.getState().doc;
  void api.invoke('layout:save', doc);
}

export interface SyncResult {
  changed: boolean;
  added: number;
  removed: number;
}

export interface AddWidgetResult {
  id: string;
  section: WidgetSection;
}

export interface LayoutState {
  doc: LayoutDoc;
  loaded: boolean;
  editMode: boolean;
  undoStack: LayoutDoc[];
  init: () => Promise<void>;
  setEditMode: (value: boolean) => void;
  undo: () => void;
  updateWidgetSettings: (id: string, patch: Record<string, unknown>) => void;
  /** 往流里添加组件：todo / calendar 进「今天」，其余进「工具」 */
  addWidget: (type: string, span?: number) => AddWidgetResult;
  removeWidget: (id: string) => void;
  setWidgetSpan: (id: string, span: number) => void;
  /** 把卡片移动到另一张卡片之前 / 之后（同段内拖动排序；跨段时一并改归属） */
  moveWidgetBeside: (id: string, targetId: string, side: 'before' | 'after') => void;
  replaceLayout: (doc: LayoutDoc) => void;
  resetLayout: () => void;
  /** 首次拿到桌面同步结果后整理手边图标：系统应用收进九宫格，桌面项单个呈现 */
  seedApps: (apps: AppInfo[]) => void;
  /** 按当前桌面同步结果重新整理手边图标（保留组件） */
  rebuildHomeApps: (apps: AppInfo[]) => void;
  /** 与桌面保持同步：新增的桌面项追加到末尾，已删除的移除，其余保持不动 */
  syncDesktop: (apps: AppInfo[]) => SyncResult;
  /** 把图标移动到指定下标（流式网格里的拖动排序） */
  moveHomeItem: (id: string, toIndex: number) => boolean;
  moveHomeBeside: (id: string, targetId: string, side: 'before' | 'after') => boolean;
  mergeHome: (draggedId: string, targetId: string) => boolean;
  /** 按类型把顶层散落图标自动收进九宫格（可撤销） */
  autoGroupHome: () => AutoGroupResult;
  removeHomeItem: (id: string) => void;
  /** 手动添加应用 / 文件（手动项不随桌面同步删除），返回实际新增数量 */
  addManualApps: (apps: AppInfo[]) => number;
  dissolveHomeFolder: (folderId: string) => void;
  renameHomeFolder: (folderId: string, name: string) => string | null;
  removeAppFromHomeFolder: (folderId: string, appId: string) => void;
  reorderFolderApp: (folderId: string, from: number, to: number) => void;
}

export const useLayoutStore = create<LayoutState>((set, get) => {
  const commit = (next: LayoutDoc, pushUndo = true) => {
    const prev = get().doc;
    const undoStack = pushUndo
      ? [...get().undoStack, prev].slice(-HISTORY_LIMIT)
      : get().undoStack;
    set({ doc: next, undoStack });
    scheduleSave(next);
  };

  const updateWidgets = (next: WidgetInstance[], pushUndo = true) => {
    const { doc } = get();
    commit({ ...doc, widgets: groupWidgets(next) }, pushUndo);
  };

  return {
    doc: createDefaultLayout(),
    loaded: false,
    editMode: false,
    undoStack: [],

    init: () => {
      if (initPromise) return initPromise;
      initPromise = (async () => {
        let next: LayoutDoc | null = null;
        let raw: unknown = null;
        try {
          raw = await api.invoke('layout:load');
          next = parseLayout(raw);
        } catch {
          next = null;
        }
        if (next) {
          set({ doc: next, loaded: true });
          if (raw && typeof raw === 'object' && (raw as { version?: number }).version !== next.version) {
            scheduleSave(next);
          }
        } else {
          // 已有布局文件但校验不过：先备份原文件，再用默认布局启动，避免直接覆盖用户数据
          if (raw !== null && raw !== undefined) {
            try {
              await api.invoke('layout:backup-corrupt');
            } catch {
              /* 备份失败也继续启动 */
            }
          }
          const fresh = createDefaultLayout();
          set({ doc: fresh, loaded: true });
          scheduleSave(fresh);
        }
      })();
      return initPromise;
    },

    setEditMode: (value) => {
      if (get().editMode === value) return;
      set({ editMode: value });
      if (!value) set({ undoStack: [] });
    },

    undo: () => {
      const stack = get().undoStack;
      if (!stack.length) return;
      const prev = stack[stack.length - 1];
      set({ doc: prev, undoStack: stack.slice(0, -1) });
      scheduleSave(prev);
    },

    updateWidgetSettings: (id, patch) => {
      const { doc } = get();
      const widgets = doc.widgets.map((item) =>
        item.id === id ? { ...item, settings: { ...item.settings, ...patch } } : item,
      );
      commit({ ...doc, widgets }, false);
    },

    addWidget: (type, span = 1) => {
      const { doc } = get();
      const section: WidgetSection = defaultSectionFor(type);
      const widget: WidgetInstance = {
        id: newId(type),
        type,
        section,
        span: Math.max(1, Math.min(2, Math.round(span))),
        settings: {},
      };
      commit({ ...doc, widgets: groupWidgets([...doc.widgets, widget]) });
      return { id: widget.id, section };
    },

    removeWidget: (id) => {
      const { doc } = get();
      if (!doc.widgets.some((w) => w.id === id)) return;
      commit({ ...doc, widgets: doc.widgets.filter((w) => w.id !== id) });
    },

    setWidgetSpan: (id, span) => {
      const { doc } = get();
      const current = doc.widgets.find((w) => w.id === id);
      const nextSpan = Math.max(1, Math.min(2, Math.round(span)));
      if (!current || current.span === nextSpan) return;
      updateWidgets(doc.widgets.map((w) => (w.id === id ? { ...w, span: nextSpan } : w)));
    },

    moveWidgetBeside: (id, targetId, side) => {
      const { doc } = get();
      const current = doc.widgets.find((w) => w.id === id);
      const target = doc.widgets.find((w) => w.id === targetId);
      if (!current || !target || id === targetId) return;
      if (current.section === target.section) {
        const next = moveBeside(doc.widgets, id, targetId, side);
        if (next === doc.widgets) return;
        updateWidgets(next);
        return;
      }
      // 跨段：先按目标所在段调整归属，再插到目标旁边
      const moved: WidgetInstance = { ...current, section: target.section };
      const rest = doc.widgets.filter((w) => w.id !== id);
      const targetIndex = rest.findIndex((w) => w.id === targetId);
      const insertAt = side === 'before' ? targetIndex : targetIndex + 1;
      const next = rest.slice();
      next.splice(insertAt, 0, moved);
      updateWidgets(next);
    },

    replaceLayout: (doc) => {
      commit({ ...doc, widgets: groupWidgets(doc.widgets) });
    },

    resetLayout: () => {
      const fresh = createDefaultLayout();
      const apps = useDataStore.getState().snapshot.apps;
      if (apps.length) {
        fresh.apps = buildInitialHomeApps(apps).items;
        fresh.appsSeeded = true;
      }
      commit(fresh);
    },

    seedApps: (apps) => {
      const { doc } = get();
      if (doc.appsSeeded || doc.apps.length > 0 || !apps.length) return;
      const { items } = buildInitialHomeApps(apps);
      commit({ ...doc, apps: items, appsSeeded: true }, false);
    },

    rebuildHomeApps: (apps) => {
      const { doc } = get();
      const { items } = buildInitialHomeApps(apps);
      commit({ ...doc, apps: items, appsSeeded: true });
    },

    syncDesktop: (apps) => {
      const { doc, loaded } = get();
      if (!loaded || !apps.length) return { changed: false, added: 0, removed: 0 };
      if (!doc.appsSeeded && doc.apps.length === 0) {
        const { items } = buildInitialHomeApps(apps);
        commit({ ...doc, apps: items, appsSeeded: true }, false);
        const added = apps.filter((a) => (a.type ?? 'shortcut') !== 'system').length;
        return { changed: true, added, removed: 0 };
      }
      const result = syncHomeApps(doc.apps, apps);
      if (result.changed) {
        commit({ ...doc, apps: result.items, appsSeeded: true }, false);
      } else if (!doc.appsSeeded) {
        commit({ ...doc, appsSeeded: true }, false);
      }
      return { changed: result.changed, added: result.added, removed: result.removed };
    },

    moveHomeItem: (id, toIndex) => {
      const { doc } = get();
      const current = doc.apps.find((a) => a.id === id);
      if (!current) return false;
      if (toIndex < 0 || toIndex >= doc.apps.length) return false;
      const next = moveById(doc.apps, id, toIndex);
      if (next === doc.apps) return true;
      commit({ ...doc, apps: next });
      return true;
    },

    moveHomeBeside: (id, targetId, side) => {
      const { doc } = get();
      const next = moveBeside(doc.apps, id, targetId, side);
      if (next === doc.apps) return false;
      commit({ ...doc, apps: next });
      return true;
    },

    autoGroupHome: () => {
      const { doc } = get();
      const result = autoGroupHomeItems(doc.apps);
      if (result.moved > 0) commit({ ...doc, apps: result.items });
      return result;
    },

    mergeHome: (draggedId, targetId) => {
      const { doc } = get();
      const merged = mergeHomeItems(doc.apps, draggedId, targetId);
      if (!merged) return false;
      commit({ ...doc, apps: merged });
      return true;
    },

    removeHomeItem: (id) => {
      const { doc } = get();
      if (!doc.apps.some((a) => a.id === id)) return;
      commit({ ...doc, apps: doc.apps.filter((a) => a.id !== id) });
    },

    addManualApps: (incoming) => {
      const { doc } = get();
      const existing = new Set(
        doc.apps.flatMap((item) => appsOf(item)).map((app) => app.path.toLowerCase()),
      );
      const added: HomeItem[] = [];
      for (const app of incoming) {
        if (!app.path || existing.has(app.path.toLowerCase())) continue;
        if (added.length + doc.apps.length >= 200) break;
        existing.add(app.path.toLowerCase());
        added.push({ kind: 'app', ...toAppRef(app), manual: true });
      }
      if (!added.length) return 0;
      commit({ ...doc, apps: [...doc.apps, ...added] });
      return added.length;
    },

    dissolveHomeFolder: (folderId) => {
      const { doc } = get();
      const folder = doc.apps.find((a) => a.id === folderId && a.kind === 'folder');
      if (!folder || folder.kind !== 'folder') return;
      const members: HomeItem[] = folder.apps.map((app) => ({ kind: 'app', ...app }));
      commit({
        ...doc,
        apps: doc.apps.flatMap((item) => (item.id === folderId ? members : [item])),
      });
    },

    renameHomeFolder: (folderId, name) => {
      const { doc } = get();
      const trimmed = name.trim();
      const error = folderNameError(doc.apps, folderId, trimmed);
      if (error) return error;
      const current = doc.apps.find((a) => a.id === folderId);
      if (!current || current.kind !== 'folder') return '九宫格不存在';
      if (current.name === trimmed) return null;
      commit({ ...doc, apps: renameFolderInList(doc.apps, folderId, trimmed) });
      return null;
    },

    removeAppFromHomeFolder: (folderId, appId) => {
      const { doc } = get();
      const folder = doc.apps.find((a) => a.id === folderId && a.kind === 'folder');
      if (!folder || folder.kind !== 'folder') return;
      if (!folder.apps.some((a) => a.id === appId)) return;
      commit({ ...doc, apps: detachAppFromFolder(doc.apps, folderId, appId) });
    },

    reorderFolderApp: (folderId, from, to) => {
      const { doc } = get();
      commit({ ...doc, apps: reorderFolderApps(doc.apps, folderId, from, to) }, false);
    },
  };
});

/** 仅用于测试与调试：重置 store 到初始状态 */
export function resetLayoutStoreForTest(): void {
  initPromise = null;
  if (saveTimer) {
    clearTimeout(saveTimer);
    saveTimer = null;
  }
  useLayoutStore.setState({
    doc: createDefaultLayout(),
    loaded: false,
    editMode: false,
    undoStack: [],
  });
}
