import { useRef, useState } from 'react';
import type { MediaKey } from '@shared/ipc';
import { api } from '@/bridge/api';
import type { WidgetProps } from '@/core/registry/types';
import { useSettingsStore } from '@/core/settings/store';
import { WALLPAPERS, wallpaperOf } from '@/core/theme/wallpapers';
import { toast } from '@/ui/toast';
import '../shared/tool.css';
import './actions.css';

type ActionKind = 'url' | 'path' | 'system';

interface QuickAction {
  id: string;
  label: string;
  kind: ActionKind;
  target: string;
}

const SYSTEM_ACTIONS: Array<{ value: string; label: string; hint: string }> = [
  { value: 'lock', label: '锁屏', hint: 'Win+L 同款，立即锁定当前会话' },
  { value: 'sleep', label: '睡眠', hint: '让电脑进入睡眠' },
  { value: 'recycle', label: '打开回收站', hint: '打开 Windows 回收站' },
  { value: 'taskmgr', label: '任务管理器', hint: '打开任务管理器' },
  { value: 'settings', label: 'Windows 设置', hint: '打开系统设置' },
  { value: 'next-wallpaper', label: '下一张汐云壁纸', hint: '在预设壁纸之间轮换' },
  { value: 'media:playpause', label: '播放 / 暂停', hint: '发送系统媒体播放暂停键' },
  { value: 'media:next', label: '下一首', hint: '发送系统媒体下一首' },
  { value: 'media:prev', label: '上一首', hint: '发送系统媒体上一首' },
  { value: 'media:mute', label: '静音', hint: '发送系统静音键' },
  { value: 'media:volup', label: '音量 +', hint: '发送系统音量加键' },
  { value: 'media:voldown', label: '音量 -', hint: '发送系统音量减键' },
];

const WALLPAPER_IDS = WALLPAPERS.map((item) => item.id);

interface QuickActionsSettings {
  actions?: QuickAction[];
}

let seq = 0;
function nextId(): string {
  seq += 1;
  return `act_${Date.now().toString(36)}_${seq.toString(36)}`;
}

/** 快捷指令：自定义网址 / 本地路径按钮 */
export function QuickActions({ instance, updateSettings }: WidgetProps<QuickActionsSettings>) {
  const settings = instance.settings as QuickActionsSettings;
  const actions = settings.actions ?? [];
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const [adding, setAdding] = useState(false);
  const [label, setLabel] = useState('');
  const [target, setTarget] = useState('');
  const [kind, setKind] = useState<ActionKind>('url');

  const runSystem = (action: QuickAction) => {
    const value = action.target;
    if (value === 'next-wallpaper') {
      const store = useSettingsStore.getState();
      // 有自定义壁纸时把「自定义」也排进轮换末尾，免得切走后找不回原来的自定义图
      const ids: Array<(typeof WALLPAPER_IDS)[number] | 'custom'> = [...WALLPAPER_IDS];
      if (store.wallpaperCustom) ids.push('custom');
      const current = store.wallpaper === 'custom' ? ids.length - 1 : ids.indexOf(store.wallpaper as never);
      const next = ids[(current + 1) % ids.length];
      if (next === 'custom') {
        store.setWallpaper('custom');
        toast('壁纸已切回「自定义壁纸」', { tone: 'success' });
      } else {
        store.setWallpaper(next);
        toast(`壁纸已切到「${wallpaperOf(next).name}」`, { tone: 'success' });
      }
      return;
    }
    const payload = value.startsWith('media:')
      ? { action: 'media', key: value.slice(6) as MediaKey }
      : { action: value };
    void api
      .invoke('system:action', payload as never)
      .then((ok) => {
        if (!ok) toast(`执行「${action.label}」失败`, { tone: 'error' });
      })
      .catch(() => toast('执行失败：无法与主进程通信', { tone: 'error' }));
  };

  const run = (action: QuickAction) => {
    if (action.kind === 'system') {
      runSystem(action);
      return;
    }
    if (action.kind === 'url') {
      const raw = action.target.trim();
      const url = /^[a-z][a-z0-9+.-]*:\/\//i.test(raw) ? raw : `https://${raw}`;
      void api
        .invoke('shell:open-external', url)
        .then((ok) => {
          if (!ok) toast('链接无效或打开失败', { tone: 'error' });
        })
        .catch(() => toast('打开失败：无法与主进程通信', { tone: 'error' }));
      return;
    }
    void api
      .invoke('apps:launch', action.target)
      .then((ok) => {
        if (!ok) toast(`打开「${action.label}」失败：路径可能已失效`, { tone: 'error' });
      })
      .catch(() => toast('打开失败：无法与主进程通信', { tone: 'error' }));
  };

  const save = () => {
    const cleanTarget = target.trim();
    if (!cleanTarget) return;
    const systemDef = kind === 'system' ? SYSTEM_ACTIONS.find((item) => item.value === cleanTarget) : undefined;
    const cleanLabel = (
      label.trim() || systemDef?.label || cleanTarget.replace(/^https?:\/\//i, '')
    ).slice(0, 16);
    updateSettings({
      actions: [
        ...(settingsRef.current.actions ?? []),
        { id: nextId(), label: cleanLabel, kind, target: cleanTarget },
      ].slice(0, 24),
    });
    setLabel('');
    setTarget('');
    setAdding(false);
  };

  const remove = (id: string) => {
    updateSettings({ actions: (settingsRef.current.actions ?? []).filter((item) => item.id !== id) });
  };

  return (
    <div className="tool qa">
      <div className="tool__head">
        <span className="tool__spacer" />
        <button
          type="button"
          className="tool__icon-btn"
          title={adding ? '收起' : '添加快捷指令'}
          aria-label="添加快捷指令"
          onClick={() => setAdding((value) => !value)}
        >
          {adding ? '×' : '＋'}
        </button>
      </div>
      {adding ? (
        <div className="qa__form">
          <div className="tool__row">
            <select
              className="tool__input qa__kind"
              value={kind}
              aria-label="类型"
              onChange={(event) => {
                setKind(event.target.value as ActionKind);
                setTarget('');
              }}
            >
              <option value="url">网址</option>
              <option value="path">文件 / 文件夹</option>
              <option value="system">系统操作</option>
            </select>
            <input
              className="tool__input"
              value={label}
              placeholder="显示名称"
              maxLength={16}
              onChange={(event) => setLabel(event.target.value)}
            />
          </div>
          <div className="tool__row">
            {kind === 'system' ? (
              <select
                className="tool__input"
                value={target}
                aria-label="系统操作"
                title={SYSTEM_ACTIONS.find((item) => item.value === target)?.hint}
                onChange={(event) => setTarget(event.target.value)}
              >
                <option value="">选择系统操作…</option>
                {SYSTEM_ACTIONS.map((item) => (
                  <option key={item.value} value={item.value}>
                    {item.label}
                  </option>
                ))}
              </select>
            ) : (
              <input
                className="tool__input"
                value={target}
                placeholder={kind === 'url' ? '例如 github.com' : '例如 D:\\work 或某个 exe'}
                spellCheck={false}
                onChange={(event) => setTarget(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') save();
                  if (event.key === 'Escape') setAdding(false);
                }}
              />
            )}
            <button type="button" className="tool__btn" disabled={!target.trim()} onClick={save}>
              保存
            </button>
          </div>
        </div>
      ) : actions.length === 0 ? (
        <p className="tool__empty">点右上角 ＋ 添加网址、文件夹或系统操作（锁屏 / 睡眠 / 回收站 / 媒体键…）</p>
      ) : (
        <div className="tool__body scroll-thin">
          <div className="qa__grid">
            {actions.map((action) => (
              <div key={action.id} className="qa__item">
                <button
                  type="button"
                  className="qa__btn"
                  title={action.target}
                  onClick={() => run(action)}
                >
                  <span className="qa__glyph" aria-hidden="true">
                    {action.kind === 'system' ? '⚙' : action.kind === 'url' ? '↗' : '▸'}
                  </span>
                  <span className="qa__label">{action.label}</span>
                </button>
                <button
                  type="button"
                  className="qa__del"
                  aria-label={`删除快捷指令 ${action.label}`}
                  title="删除"
                  onClick={() => remove(action.id)}
                >
                  ×
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
