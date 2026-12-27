import { useEffect, useRef, useState } from 'react';
import type { SystemAction } from '@shared/ipc';
import { api } from '@/bridge/api';
import type { WidgetProps } from '@/core/registry/types';
import { useOutsideDismiss } from '@/ui/useOutsideDismiss';
import { toast } from '@/ui/toast';
import './quick.css';

export type ActionId =
  | 'lock'
  | 'sleep'
  | 'restart'
  | 'shutdown'
  | 'taskmgr'
  | 'settings'
  | 'recycle';

interface ActionDef {
  id: ActionId;
  label: string;
  hint: string;
  /** 危险动作：需要点两次确认 */
  danger?: boolean;
  confirmLabel?: string;
  failMessage: string;
  doneMessage?: string;
}

const ACTIONS: ActionDef[] = [
  { id: 'lock', label: '锁屏', hint: '立即锁定 Windows', failMessage: '锁屏失败', doneMessage: '已锁定屏幕' },
  {
    id: 'sleep',
    label: '睡眠',
    hint: '让电脑进入睡眠（需再点一次确认）',
    danger: true,
    confirmLabel: '确认睡眠',
    failMessage: '进入睡眠失败',
    doneMessage: '已进入睡眠',
  },
  {
    id: 'restart',
    label: '重启',
    hint: '重新启动电脑（需再点一次确认）',
    danger: true,
    confirmLabel: '确认重启',
    failMessage: '重启指令发送失败',
    doneMessage: '已发送重启指令',
  },
  {
    id: 'shutdown',
    label: '关机',
    hint: '立即关机（需再点一次确认）',
    danger: true,
    confirmLabel: '确认关机',
    failMessage: '关机指令发送失败',
    doneMessage: '已发送关机指令',
  },
  { id: 'taskmgr', label: '任务管理器', hint: '打开 Windows 任务管理器', failMessage: '打开任务管理器失败' },
  { id: 'settings', label: '系统设置', hint: '打开 Windows 设置', failMessage: '打开系统设置失败' },
  { id: 'recycle', label: '回收站', hint: '打开回收站', failMessage: '打开回收站失败' },
];

const DEFAULT_ENABLED: ActionId[] = ['lock', 'sleep', 'restart', 'shutdown'];
const ARM_MS = 3200;
/** 本机没有亮度设备时记住结果，之后窗口 focus 不再反复起 PowerShell 去 WMI 白跑一次 */
let brightnessUnsupported = false;
/** 上一次探测音量 / 亮度 / 主题的时间：窗口 focus 很频繁，8 秒内不重复起三个 PowerShell */
let lastProbeAt = 0;
const PROBE_THROTTLE_MS = 8000;

export interface QuickSettings {
  enabled?: ActionId[];
}

function VolumeIcon({ muted }: { muted: boolean }) {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 9.6h3.1L11.6 6v12L7.1 14.4H4z" />
      {muted ? (
        <path d="M15.4 9.4l4.6 5.2M20 9.4l-4.6 5.2" />
      ) : (
        <>
          <path d="M14.6 9.2a4 4 0 0 1 0 5.6" />
          <path d="M17.2 6.8a7.4 7.4 0 0 1 0 10.4" />
        </>
      )}
    </svg>
  );
}

function BrightnessIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="4.2" />
      <path d="M12 2.8v2M12 19.2v2M2.8 12h2M19.2 12h2M5.5 5.5l1.4 1.4M17.1 17.1l1.4 1.4M18.5 5.5l-1.4 1.4M6.9 17.1l-1.4 1.4" />
    </svg>
  );
}

function ThemeIcon({ dark }: { dark: boolean }) {
  return (
    <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {dark ? (
        <path d="M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5z" />
      ) : (
        <>
          <circle cx="12" cy="12" r="4.2" />
          <path d="M12 2.8v2M12 19.2v2M2.8 12h2M19.2 12h2M5.5 5.5l1.4 1.4M17.1 17.1l1.4 1.4M18.5 5.5l-1.4 1.4M6.9 17.1l-1.4 1.4" />
        </>
      )}
    </svg>
  );
}

function ToolboxIcon() {
  return (
    <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="3.5" y="7.5" width="17" height="12" rx="2.4" />
      <path d="M8.8 7.5V6a2 2 0 0 1 2-2h2.4a2 2 0 0 1 2 2v1.5M3.5 12.2h17M10.2 12.2v2.2h3.6v-2.2" />
    </svg>
  );
}

function ActionIcon({ id }: { id: ActionId }) {
  const common = {
    viewBox: '0 0 24 24',
    width: 17,
    height: 17,
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.8,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    'aria-hidden': true,
  };
  switch (id) {
    case 'lock':
      return (
        <svg {...common}>
          <rect x="5" y="10.5" width="14" height="9.5" rx="2.2" />
          <path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" />
        </svg>
      );
    case 'sleep':
      return (
        <svg {...common}>
          <path d="M19.5 14.2A7.6 7.6 0 0 1 9.8 4.5a7.8 7.8 0 1 0 9.7 9.7z" />
        </svg>
      );
    case 'restart':
      return (
        <svg {...common}>
          <path d="M19.2 12a7.2 7.2 0 1 1-2.2-5.2" />
          <path d="M19.6 4.6v4.2h-4.2" />
        </svg>
      );
    case 'shutdown':
      return (
        <svg {...common}>
          <path d="M12 3.6v8" />
          <path d="M7.4 6.6a7.4 7.4 0 1 0 9.2 0" />
        </svg>
      );
    case 'taskmgr':
      return (
        <svg {...common}>
          <path d="M4 19V9M9.5 19V5M15 19v-7M20 19v-4" />
        </svg>
      );
    case 'settings':
      return (
        <svg {...common}>
          <path d="M4 7h8M18 7h2M4 12h2M12 12h8M4 17h10" />
          <circle cx="15" cy="7" r="2" />
          <circle cx="9" cy="12" r="2" />
          <circle cx="17" cy="17" r="2" />
        </svg>
      );
    case 'recycle':
      return (
        <svg {...common}>
          <path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l.9 12.5h9.2L17.5 7M10 11v5M14 11v5" />
        </svg>
      );
    default:
      return null;
  }
}

/** 控制中心：音量 / 亮度 / 系统深浅色 + 锁屏·睡眠·重启·关机与常用系统入口 */
export function Quick({ instance, updateSettings }: WidgetProps<QuickSettings>) {
  const settings = instance.settings as QuickSettings;
  const enabled = settings.enabled ?? DEFAULT_ENABLED;

  const [volume, setVolume] = useState(60);
  const [muted, setMuted] = useState(false);
  const [audioOk, setAudioOk] = useState(true);
  const [brightness, setBrightness] = useState(70);
  const [brightnessOk, setBrightnessOk] = useState(false);
  const [dark, setDark] = useState(false);
  const [themeOk, setThemeOk] = useState(false);
  const [armed, setArmed] = useState<ActionId | null>(null);
  const [armLeft, setArmLeft] = useState(0);
  const [cfgOpen, setCfgOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const armTimer = useRef<number | null>(null);
  const armTick = useRef<number | null>(null);
  const volTimer = useRef<number | null>(null);
  const pendingVol = useRef<number | null>(null);
  const pendingUnmute = useRef(false);
  const briTimer = useRef<number | null>(null);
  const pendingBri = useRef<number | null>(null);

  useOutsideDismiss(cfgOpen, rootRef, () => setCfgOpen(false));

  const applyAudio = (state: { ok: boolean; volume: number; muted: boolean }) => {
    setAudioOk(state.ok);
    if (state.ok) {
      setVolume(state.volume);
      setMuted(state.muted);
    }
  };

  const refreshAudio = () => {
    void api
      .invoke('system:audio', { op: 'get' })
      .then(applyAudio)
      .catch(() => setAudioOk(false));
  };

  const refreshBrightness = (force = false) => {
    if (brightnessUnsupported && !force) return;
    void api
      .invoke('system:brightness', { op: 'get' })
      .then((state) => {
        brightnessUnsupported = !state.ok;
        setBrightnessOk(state.ok);
        if (state.ok) setBrightness(state.level);
      })
      .catch(() => setBrightnessOk(false));
  };

  const refreshTheme = () => {
    void api
      .invoke('system:theme', { op: 'get' })
      .then((state) => {
        setThemeOk(state.ok);
        if (state.ok) setDark(state.dark);
      })
      .catch(() => setThemeOk(false));
  };

  const refreshAll = (force = false) => {
    if (api.kind !== 'electron') return;
    if (!force && document.hidden) return;
    const now = Date.now();
    if (!force && now - lastProbeAt < PROBE_THROTTLE_MS) return;
    lastProbeAt = now;
    refreshAudio();
    refreshBrightness(force);
    refreshTheme();
  };

  useEffect(() => {
    refreshAll(true);
    const onFocus = () => refreshAll();
    const onVisible = () => {
      if (!document.hidden) refreshAll();
    };
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onVisible);
      if (armTimer.current) window.clearTimeout(armTimer.current);
      if (armTick.current) window.clearInterval(armTick.current);
      // 卸载前把还在防抖里的音量 / 亮度改动发出去，避免松手后立刻切页丢失
      if (volTimer.current && pendingVol.current !== null) {
        window.clearTimeout(volTimer.current);
        const target = pendingVol.current;
        pendingVol.current = null;
        void api
          .invoke('system:audio', {
            op: 'set',
            volume: target,
            ...(pendingUnmute.current ? { muted: false } : {}),
          })
          .catch(() => undefined);
      }
      if (briTimer.current && pendingBri.current !== null) {
        window.clearTimeout(briTimer.current);
        const target = pendingBri.current;
        pendingBri.current = null;
        void api.invoke('system:brightness', { op: 'set', level: target }).catch(() => undefined);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const pushVolume = (value: number, unmute = false) => {
    pendingVol.current = value;
    if (unmute) pendingUnmute.current = true;
    if (volTimer.current) window.clearTimeout(volTimer.current);
    volTimer.current = window.setTimeout(() => {
      volTimer.current = null;
      const target = pendingVol.current;
      const wantUnmute = pendingUnmute.current;
      pendingVol.current = null;
      pendingUnmute.current = false;
      if (target === null) return;
      void api
        .invoke('system:audio', { op: 'set', volume: target, ...(wantUnmute ? { muted: false } : {}) })
        // 拖动时以本地滑块为准：回包只更新“可用”状态，避免慢请求把滑块拽回旧值
        .then((state) => setAudioOk(state.ok))
        .catch(() => setAudioOk(false));
    }, 160);
  };

  const onVolumeChange = (value: number) => {
    const next = Math.max(0, Math.min(100, Math.round(value)));
    setVolume(next);
    if (muted) {
      setMuted(false);
      pushVolume(next, true);
      return;
    }
    pushVolume(next);
  };

  const toggleMute = () => {
    setMuted((prev) => !prev);
    void api
      .invoke('system:audio', { op: 'toggle-mute' })
      .then((state) => {
        applyAudio(state);
        if (!state.ok) toast('系统音量不可用：没有找到可调节的音频设备', { tone: 'error' });
      })
      .catch(() => {
        setAudioOk(false);
        toast('无法调节系统音量', { tone: 'error' });
      });
  };

  const pushBrightness = (value: number) => {
    pendingBri.current = value;
    if (briTimer.current) window.clearTimeout(briTimer.current);
    briTimer.current = window.setTimeout(() => {
      briTimer.current = null;
      const target = pendingBri.current;
      pendingBri.current = null;
      if (target === null) return;
      void api
        .invoke('system:brightness', { op: 'set', level: target })
        .then((state) => {
          setBrightnessOk(state.ok);
          if (state.ok) setBrightness(state.level);
        })
        .catch(() => setBrightnessOk(false));
    }, 140);
  };

  const onBrightnessChange = (value: number) => {
    const next = Math.max(0, Math.min(100, Math.round(value)));
    setBrightness(next);
    pushBrightness(next);
  };

  const toggleTheme = () => {
    void api
      .invoke('system:theme', { op: 'set', dark: !dark })
      .then((state) => {
        if (!state.ok) {
          toast('无法切换系统主题', { tone: 'error' });
          return;
        }
        setThemeOk(true);
        setDark(state.dark);
        toast(state.dark ? '已切换为深色模式' : '已切换为浅色模式', { tone: 'info' });
      })
      .catch(() => toast('无法切换系统主题', { tone: 'error' }));
  };

  const clearArm = () => {
    if (armTimer.current) {
      window.clearTimeout(armTimer.current);
      armTimer.current = null;
    }
    if (armTick.current) {
      window.clearInterval(armTick.current);
      armTick.current = null;
    }
    setArmed(null);
  };

  const runAction = (action: ActionDef) => {
    if (action.danger && armed !== action.id) {
      setArmed(action.id);
      setArmLeft(Math.ceil(ARM_MS / 1000));
      if (armTimer.current) window.clearTimeout(armTimer.current);
      if (armTick.current) window.clearInterval(armTick.current);
      armTick.current = window.setInterval(() => {
        setArmLeft((prev) => (prev > 1 ? prev - 1 : 1));
      }, 1000);
      armTimer.current = window.setTimeout(() => {
        armTimer.current = null;
        if (armTick.current) window.clearInterval(armTick.current);
        armTick.current = null;
        setArmed(null);
      }, ARM_MS);
      return;
    }
    clearArm();
    const payload: SystemAction = { action: action.id };
    void api
      .invoke('system:action', payload)
      .then((ok) => {
        if (!ok) toast(action.failMessage, { tone: 'error' });
        else if (action.doneMessage) toast(action.doneMessage, { tone: 'success' });
      })
      .catch(() => toast('无法与主进程通信', { tone: 'error' }));
  };

  const toggleEnabled = (id: ActionId) => {
    const has = enabled.includes(id);
    if (has && enabled.length <= 1) {
      toast('至少保留一个快捷动作', { tone: 'info' });
      return;
    }
    const next = has ? enabled.filter((item) => item !== id) : [...enabled, id];
    updateSettings({ enabled: next });
  };

  const tiles = ACTIONS.filter((item) => enabled.includes(item.id));

  return (
    <div className="cc" ref={rootRef}>
      <div className="cc__head">
        <span className="cc__spacer" />
        <button
          type="button"
          className="pop-gear"
          aria-label="选择快捷动作"
          aria-expanded={cfgOpen}
          title="选择快捷动作"
          onClick={() => setCfgOpen((v) => !v)}
        >
          ⚙
        </button>
      </div>

      <div className={`cc__volume${muted ? ' is-muted' : ''}${audioOk ? '' : ' is-error'}`}>
        <button
          type="button"
          className={`cc__mute${muted ? ' is-on' : ''}`}
          data-mute
          aria-pressed={muted}
          aria-label={muted ? '取消静音' : '静音'}
          title={muted ? '取消静音' : '静音'}
          onClick={toggleMute}
        >
          <VolumeIcon muted={muted} />
        </button>
        <input
          className="cc__slider"
          type="range"
          min={0}
          max={100}
          step={1}
          value={volume}
          aria-label="系统音量"
          title={`音量 ${volume}%`}
          style={{ ['--val' as string]: `${volume}%` }}
          onChange={(event) => onVolumeChange(Number(event.target.value))}
        />
        <span className="cc__pct">{audioOk ? (muted ? '静音' : `${volume}%`) : '—'}</span>
      </div>

      <div className={`cc__volume cc__brightness${brightnessOk ? '' : ' is-disabled'}`}>
        <span className="cc__mute" aria-hidden="true">
          <BrightnessIcon />
        </span>
        <input
          className="cc__slider"
          type="range"
          min={0}
          max={100}
          step={1}
          value={brightness}
          disabled={!brightnessOk}
          aria-label="屏幕亮度"
          title={brightnessOk ? `亮度 ${brightness}%` : '当前设备不支持调节屏幕亮度'}
          style={{ ['--val' as string]: `${brightness}%` }}
          onChange={(event) => onBrightnessChange(Number(event.target.value))}
        />
        <span className="cc__pct">{brightnessOk ? `${brightness}%` : '不可用'}</span>
      </div>

      <div className="cc__grid">
        {tiles.map((action) => {
          const isArmed = armed === action.id;
          return (
            <button
              key={action.id}
              type="button"
              className={`cc__tile${action.danger ? ' cc__tile--danger' : ''}${isArmed ? ' is-armed' : ''}`}
              data-action={action.id}
              title={action.hint}
              onClick={() => runAction(action)}
            >
              <span className="cc__tile-icon">
                <ActionIcon id={action.id} />
              </span>
              <span className="cc__tile-label">
                {isArmed ? `${action.confirmLabel ?? action.label} ${armLeft}s` : action.label}
              </span>
            </button>
          );
        })}
        {themeOk && (
          <button
            type="button"
            className="cc__tile cc__tile--full"
            data-action="theme"
            title="切换系统深浅色"
            onClick={toggleTheme}
          >
            <span className="cc__tile-icon">
              <ThemeIcon dark={dark} />
            </span>
            <span className="cc__tile-label">{dark ? '深色模式' : '浅色模式'}</span>
          </button>
        )}
        <button
          type="button"
          className="cc__tile cc__tile--full"
          data-action="toolbox"
          title="打开工具箱"
          onClick={() => window.dispatchEvent(new CustomEvent('fudao:open-plugin', { detail: '' }))}
        >
          <span className="cc__tile-icon">
            <ToolboxIcon />
          </span>
          <span className="cc__tile-label">工具箱</span>
        </button>
      </div>

      {cfgOpen && (
        <div className="cc__panel" role="dialog" aria-label="选择快捷动作">
          <div className="cc__panel-title">显示在控制中心的动作</div>
          {ACTIONS.map((item) => {
            const on = enabled.includes(item.id);
            return (
              <button
                key={item.id}
                type="button"
                className={`cc__option${on ? ' is-on' : ''}`}
                aria-pressed={on}
                onClick={() => toggleEnabled(item.id)}
              >
                <span className="cc__option-icon">
                  <ActionIcon id={item.id} />
                </span>
                <span className="cc__option-label">{item.label}</span>
                <span className="cc__option-check">{on ? '✓' : ''}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
