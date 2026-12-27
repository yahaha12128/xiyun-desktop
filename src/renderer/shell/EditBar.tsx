import { useEffect, useRef, useState } from 'react';
import { api } from '@/bridge/api';
import { useDataStore } from '@/bridge/data';
import { useLayoutStore } from '@/core/layout/store';
import { registry } from '@/core/registry';
import { ConfirmButton } from '@/ui/ConfirmButton';
import { toast } from '@/ui/toast';

/** 整理模式工具条：只在进入整理模式后出现，浮在面板顶部 */
export function EditBar() {
  const editMode = useLayoutStore((s) => s.editMode);
  const setEditMode = useLayoutStore((s) => s.setEditMode);
  const undoCount = useLayoutStore((s) => s.undoStack.length);
  const undo = useLayoutStore((s) => s.undo);
  const resetLayout = useLayoutStore((s) => s.resetLayout);
  const addWidget = useLayoutStore((s) => s.addWidget);

  const [open, setOpen] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!editMode) setOpen(false);
  }, [editMode]);

  useEffect(() => {
    if (!open) return undefined;
    const onDown = (event: PointerEvent) => {
      if (!(event.target instanceof Node)) return;
      if (rootRef.current && !rootRef.current.contains(event.target)) {
        setOpen(false);
      }
    };
    window.addEventListener('pointerdown', onDown);
    return () => window.removeEventListener('pointerdown', onDown);
  }, [open]);

  if (!editMode) return null;

  const handleAdd = (type: string, name: string, span: number) => {
    addWidget(type, span);
    setOpen(false);
    toast(`已添加「${name}」`, { tone: 'success' });
  };

  const syncDesktop = () => {
    if (syncing) return;
    setSyncing(true);
    void api
      .invoke('apps:rescan')
      .then(async () => {
        await new Promise((resolve) => setTimeout(resolve, 160));
        useLayoutStore.getState().syncDesktop(useDataStore.getState().snapshot.apps);
        toast('已同步桌面与文件', { tone: 'success' });
      })
      .catch(() => toast('同步失败：无法与主进程通信', { tone: 'error' }))
      .finally(() => setSyncing(false));
  };

  return (
    <div className="editbar" data-interactive ref={rootRef} title="拖动卡片排序；拖到图标上合并九宫格；「整行 / 半宽」切换卡片宽度">
      <span className="editbar__title">整理</span>
      <button
        type="button"
        className={`btn btn--ghost${open ? ' is-on' : ''}`}
        aria-expanded={open}
        title="添加组件"
        onClick={() => setOpen((v) => !v)}
      >
        ＋组件
      </button>
      <button type="button" className="btn btn--ghost" title="重新同步桌面图标与文件" onClick={syncDesktop} disabled={syncing}>
        {syncing ? '同步中' : '同步'}
      </button>
      <button type="button" className="btn btn--ghost" title="撤销上一步" onClick={undo} disabled={undoCount === 0}>
        撤销{undoCount > 0 ? ` ${undoCount}` : ''}
      </button>
      <ConfirmButton
        label="重置"
        confirmLabel="确认？"
        title="恢复默认布局（可撤销）"
        className="btn btn--ghost"
        onConfirm={resetLayout}
      />
      <span className="editbar__spacer" />
      <button type="button" className="btn btn--primary" onClick={() => setEditMode(false)}>
        完成
      </button>

      {open && (
        <div className="palette">
          <div className="palette__title">添加到面板（待办 / 日历进「今天」，其余进「工具」）</div>
          <div className="palette__list">
            {registry.map((def) => (
              <button
                key={def.id}
                type="button"
                className="palette__item"
                onClick={() => handleAdd(def.id, def.name, def.defaultSize.w >= 3 ? 2 : 1)}
              >
                <span>{def.name}</span>
                <small>{def.defaultSize.w >= 3 ? '整行' : '半宽'}</small>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
