import { useEffect, useRef, useState } from 'react';
import type { DragEvent as ReactDragEvent } from 'react';
import { api } from '@/bridge/api';
import { useIconStore } from '@/core/apps/icons';
import { useLayoutStore } from '@/core/layout/store';
import type { WidgetProps } from '@/core/registry/types';
import { AppIcon } from '@/home/Tile';
import { toast } from '@/ui/toast';
import '../shared/tool.css';
import './filetray.css';

interface TrayFile {
  id: string;
  name: string;
  path: string;
  isDir?: boolean;
}

interface FileTraySettings {
  files?: TrayFile[];
}

let seq = 0;
function nextId(): string {
  seq += 1;
  return `tray_${Date.now().toString(36)}_${seq.toString(36)}`;
}

/** 文件暂存区：拖入或选择文件 / 文件夹，点击打开，随时移除 */
export function FileTray({ instance, updateSettings }: WidgetProps<FileTraySettings>) {
  const settings = instance.settings as FileTraySettings;
  const files = settings.files ?? [];
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const [dragOver, setDragOver] = useState(false);
  const editMode = useLayoutStore((s) => s.editMode);

  const addPaths = (paths: string[]) => {
    const unique = [...new Set(paths.filter(Boolean))].slice(0, 30);
    if (!unique.length) return;
    void api
      .invoke('files:info', unique)
      .then(async (entries) => {
        if (!entries.length) {
          toast('没有可暂存的文件（路径不存在或不是文件）', { tone: 'error' });
          return;
        }
        const icons = await api.invoke('apps:icons', entries.map((entry) => entry.path)).catch(() => ({}));
        for (const [path, icon] of Object.entries(icons)) {
          if (icon) useIconStore.getState().setIcon(path, icon);
        }
        const current = settingsRef.current.files ?? [];
        const existing = new Set(current.map((item) => item.path.toLowerCase()));
        const fresh = entries
          .filter((entry) => !existing.has(entry.path.toLowerCase()))
          .map((entry) => ({
            id: nextId(),
            name: entry.name,
            path: entry.path,
            isDir: entry.isDir,
          }));
        if (!fresh.length) {
          toast('这些文件已经在暂存区里了', { tone: 'info' });
          return;
        }
        updateSettings({ files: [...fresh, ...current].slice(0, 30) });
        toast(`已暂存 ${fresh.length} 个项目`, { tone: 'success' });
      })
      .catch(() => toast('读取文件失败', { tone: 'error' }));
  };

  // 启动后补一下已暂存文件缺失的图标（布局里只存路径）
  useEffect(() => {
    const missing = files.map((item) => item.path).filter((path) => !useIconStore.getState().icons[path]);
    if (!missing.length) return;
    let alive = true;
    void api
      .invoke('apps:icons', missing)
      .then((record) => {
        if (!alive) return;
        for (const [path, icon] of Object.entries(record)) {
          if (icon) useIconStore.getState().setIcon(path, icon);
        }
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const pick = () => {
    void api
      .invoke('files:pick')
      .then((entries) => addPaths(entries.map((entry) => entry.path)))
      .catch(() => toast('选择文件失败', { tone: 'error' }));
  };

  const onDrop = (event: ReactDragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragOver(false);
    const paths = Array.from(event.dataTransfer.files)
      .map((file) => api.pathForFile?.(file) ?? '')
      .filter(Boolean);
    addPaths(paths);
  };

  const open = (item: TrayFile) => {
    void api
      .invoke('apps:launch', item.path)
      .then((ok) => {
        if (!ok) toast(`打开「${item.name}」失败：文件可能已被移动或删除`, { tone: 'error' });
      })
      .catch(() => toast('打开失败：无法与主进程通信', { tone: 'error' }));
  };

  const reveal = (item: TrayFile) => {
    void api.invoke('apps:reveal', item.path).catch(() => undefined);
  };

  const remove = (id: string) => {
    updateSettings({ files: (settingsRef.current.files ?? []).filter((item) => item.id !== id) });
  };

  return (
    <div
      className={`tool filetray${dragOver ? ' is-dragover' : ''}`}
      onDragOver={(event) => {
        if (Array.from(event.dataTransfer.types).includes('Files')) {
          event.preventDefault();
          event.dataTransfer.dropEffect = 'copy';
          if (!dragOver) setDragOver(true);
        }
      }}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragOver(false);
      }}
      onDrop={onDrop}
    >
      <div className="tool__head">
        <span className="tool__spacer" />
        <button type="button" className="tool__btn" title="选择文件暂存" onClick={pick}>
          ＋ 添加
        </button>
      </div>
      <div className="tool__body scroll-thin">
        {files.length === 0 ? (
          <p className="tool__empty">
            {dragOver ? '松手放到这里' : '把文件 / 文件夹拖到这里，或点「＋ 添加」临时放一放'}
          </p>
        ) : (
          files.map((item) => (
            <div
              key={item.id}
              className="tray__row"
              draggable={!editMode}
              onDragStart={(event) => {
                // HTML5 拖拽只用来通知主进程发起系统原生文件拖拽，可拖到资源管理器 / 聊天窗口
                event.preventDefault();
                event.stopPropagation();
                void api.invoke('files:start-drag', item.path).catch(() => undefined);
              }}
            >
              {!editMode && (
                <span className="tray__grip" aria-hidden="true" title="拖到其他窗口或桌面可直接发送">
                  ⠿
                </span>
              )}
              <button
                type="button"
                className="tray__main"
                title={`${item.path}\n点击打开；按住 ⠿ 可拖到其他窗口`}
                onClick={() => open(item)}
              >
                <AppIcon name={item.name} path={item.path} kind={item.isDir ? 'dir' : 'file'} />
                <span className="tray__name">{item.name}</span>
              </button>
              <button
                type="button"
                className="tool__icon-btn"
                title="在资源管理器中显示"
                aria-label="在资源管理器中显示"
                onClick={() => reveal(item)}
              >
                ⌖
              </button>
              <button
                type="button"
                className="tool__icon-btn"
                title="移出暂存区"
                aria-label="移出暂存区"
                onClick={() => remove(item.id)}
              >
                ×
              </button>
            </div>
          ))
        )}
      </div>
      {dragOver && <div className="tray__hint">松手暂存</div>}
    </div>
  );
}
