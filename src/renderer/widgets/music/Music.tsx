import { useEffect, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent, ReactNode } from 'react';
import type { MediaKey, SystemMediaState } from '@shared/ipc';
import { api } from '@/bridge/api';
import type { WidgetProps } from '@/core/registry/types';
import { MiniPanel } from '@/ui/MiniPanel';
import { toast } from '@/ui/toast';
import { useOutsideDismiss } from '@/ui/useOutsideDismiss';
import './music.css';

function Glyph({ name, size = 16 }: { name: MediaKey | 'playpause' | 'play' | 'pause'; size?: number }): ReactNode {
  const common = {
    viewBox: '0 0 24 24',
    width: size,
    height: size,
    'aria-hidden': true,
  };
  switch (name) {
    case 'prev':
      return (
        <svg {...common}>
          <path d="M18.5 5.5v13l-9-6.5zM6 5h2.6v14H6z" fill="currentColor" />
        </svg>
      );
    case 'next':
      return (
        <svg {...common}>
          <path d="M5.5 5.5v13l9-6.5zM15.4 5H18v14h-2.6z" fill="currentColor" />
        </svg>
      );
    case 'playpause':
      return (
        <svg {...common}>
          <path d="M5 5.5h2.4v13H5zM9.2 5.5h2.4v13H9.2z" fill="currentColor" />
          <path d="M13.4 5.5v13l6.6-6.5z" fill="currentColor" />
        </svg>
      );
    case 'play':
      return (
        <svg {...common}>
          <path d="M7.5 5v14l11.5-7z" fill="currentColor" />
        </svg>
      );
    case 'pause':
      return (
        <svg {...common}>
          <path d="M6.5 5h4v14h-4zM13.5 5h4v14h-4z" fill="currentColor" />
        </svg>
      );
    case 'mute':
      return (
        <svg {...common}>
          <path d="M3.5 9.5h3.2L11 6v12l-4.3-3.5H3.5z" fill="currentColor" />
          <path
            d="M15 9.5l5 5M20 9.5l-5 5"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
        </svg>
      );
    case 'voldown':
      return (
        <svg {...common}>
          <path d="M3.5 9.5h3.2L11 6v12l-4.3-3.5H3.5z" fill="currentColor" />
          <path d="M14.5 12h5.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      );
    case 'volup':
      return (
        <svg {...common}>
          <path d="M3.5 9.5h3.2L11 6v12l-4.3-3.5H3.5z" fill="currentColor" />
          <path
            d="M14.5 12h5.5M17.25 9.25v5.5"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
        </svg>
      );
    default:
      return null;
  }
}

const HINT = '用系统媒体键控制正在播放的音乐（网易云 / QQ 音乐 / Spotify / 浏览器）';

/** 来源应用的可读名称（SMTC 给的是 AUMID） */
function appLabel(app: string): string {
  const base = app.split(/[\\/]/).pop() ?? app;
  return base.replace(/\.exe$/i, '');
}

function formatTime(sec: number): string {
  const total = Math.max(0, Math.round(sec));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export interface MusicSettings {
  /** 是否显示下方说明文字（点击后的“已发送”反馈始终显示） */
  showHint?: boolean;
}

export function Music({ instance, updateSettings }: WidgetProps<MusicSettings>) {
  const settings = instance.settings as MusicSettings;
  const showHint = settings.showHint !== false;
  const [feedback, setFeedback] = useState('');
  const [cfgOpen, setCfgOpen] = useState(false);
  const [media, setMedia] = useState<SystemMediaState | null>(null);
  const [position, setPosition] = useState(0);
  const [seeking, setSeeking] = useState(false);
  const [art, setArt] = useState<string | null>(null);
  const artKeyRef = useRef('');
  const rootRef = useRef<HTMLDivElement>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const timerRef = useRef<number | null>(null);
  const lastQueryRef = useRef(0);
  const refreshTimersRef = useRef<number[]>([]);

  useOutsideDismiss(cfgOpen, rootRef, () => setCfgOpen(false));

  const refreshMedia = (force = false) => {
    if (api.kind !== 'electron') return;
    if (!force && document.hidden) return;
    const now = Date.now();
    // 窗口 focus / 定时轮询都会触发：10 秒内不重复起 PowerShell
    if (!force && now - lastQueryRef.current < 10_000) return;
    lastQueryRef.current = now;
    void api
      .invoke('system:media-info')
      .then((state) => {
        setMedia(state);
        setPosition(state.positionSec ?? 0);
      })
      .catch(() => undefined);
  };

  useEffect(() => {
    refreshMedia(true);
    const onFocus = () => refreshMedia();
    window.addEventListener('focus', onFocus);
    // 面板隐藏（document.hidden）时轮询自动跳过；可见时 15 秒刷新一次
    const poll = window.setInterval(() => {
      if (!document.hidden && !document.querySelector('[data-panel-collapsed="true"]')) refreshMedia();
    }, 15_000);
    return () => {
      window.removeEventListener('focus', onFocus);
      window.clearInterval(poll);
      for (const timer of refreshTimersRef.current) window.clearTimeout(timer);
      refreshTimersRef.current = [];
    };
  }, []);

  useEffect(
    () => () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    },
    [],
  );

  const send = (key: MediaKey, label: string) => {
    void api
      .invoke('system:action', { action: 'media', key })
      .then((ok) => {
        if (!ok) {
          toast('发送系统媒体键失败', { tone: 'error' });
          return;
        }
        setFeedback(`已发送 · ${label}`);
        if (timerRef.current !== null) window.clearTimeout(timerRef.current);
        timerRef.current = window.setTimeout(() => {
          timerRef.current = null;
          setFeedback('');
        }, 1600);
        // 媒体键发出后系统状态会稍晚变化：补两次刷新拿到新的播放状态 / 歌名
        for (const delay of [500, 1400]) {
          const timer = window.setTimeout(() => refreshMedia(true), delay);
          refreshTimersRef.current.push(timer);
        }
      })
      .catch(() => toast('无法与主进程通信', { tone: 'error' }));
  };

  // 播放中时本地每秒推进进度条，下一次 SMTC 刷新会校正；拖动时不推进
  useEffect(() => {
    if (!media?.hasSession || !media.playing || seeking) return undefined;
    const timer = window.setInterval(() => {
      setPosition((prev) => {
        const duration = media.durationSec ?? 0;
        const next = prev + 1;
        return duration > 0 ? Math.min(duration, next) : next;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [media?.hasSession, media?.playing, media?.durationSec, seeking]);

  // 切歌时取系统媒体缩略图（真实专辑封面）；拿不到就回退到动态主题封面
  const trackKey = media?.hasSession && media.title ? `${media.title}|${media.artist}` : '';
  useEffect(() => {
    if (!trackKey) {
      artKeyRef.current = '';
      setArt(null);
      return undefined;
    }
    if (artKeyRef.current === trackKey) return undefined;
    artKeyRef.current = trackKey;
    setArt(null);
    if (api.kind !== 'electron') return undefined;
    let alive = true;
    let retry: number | null = null;
    const load = (attempt: number) => {
      void api
        .invoke('system:media-art')
        .then((url) => {
          if (!alive) return;
          if (url) {
            setArt(url);
            return;
          }
          // 有些播放器切歌后要过一两秒才把封面挂到 SMTC 上，失败时再试两次
          if (attempt < 2) {
            retry = window.setTimeout(() => load(attempt + 1), 2600);
          }
        })
        .catch(() => undefined);
    };
    load(0);
    return () => {
      alive = false;
      if (retry !== null) window.clearTimeout(retry);
    };
  }, [trackKey]);

  const hasTrack = !!media?.hasSession && !!media.title;
  const playing = hasTrack && media?.playing;
  const duration = hasTrack ? media?.durationSec ?? 0 : 0;
  const progress = duration > 0 ? Math.max(0, Math.min(100, (position / duration) * 100)) : 0;

  const hueOfTitle = (title: string) => {
    let sum = 0;
    for (let i = 0; i < title.length; i += 1) sum = (sum * 31 + title.charCodeAt(i)) % 360;
    return sum;
  };

  const commitSeek = (seconds: number) => {
    if (api.kind !== 'electron') return;
    void api
      .invoke('system:media-seek', seconds)
      .then((ok) => {
        if (!ok) toast('这个播放器不支持拖动进度', { tone: 'error' });
        refreshMedia(true);
      })
      .catch(() => undefined);
  };

  const seekFromX = (clientX: number): number => {
    const rect = barRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0 || duration <= 0) return position;
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    const next = ratio * duration;
    setPosition(next);
    return next;
  };

  const onBarPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!hasTrack || duration <= 0) return;
    event.preventDefault();
    setSeeking(true);
    let target = seekFromX(event.clientX);
    const onMove = (ev: PointerEvent) => {
      target = seekFromX(ev.clientX);
    };
    const finish = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', finish);
      window.removeEventListener('pointercancel', finish);
      setSeeking(false);
      commitSeek(target);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', finish);
    window.addEventListener('pointercancel', finish);
  };

  return (
    <div className="music" ref={rootRef}>
      <div
        className={`music__art${art ? ' has-art' : ''}`}
        aria-hidden="true"
        style={hasTrack && !art ? ({ ['--art-hue' as string]: `${hueOfTitle(media?.title ?? '')}deg` }) : undefined}
      >
        {art ? (
          <img className="music__art-img" src={art} alt="" draggable={false} />
        ) : (
          <>
            {hasTrack && <span className="music__art-char">{media?.title?.trim().charAt(0)}</span>}
            <div className={`music__bars${media?.hasSession && !playing ? ' is-paused' : ''}`}>
              <i />
              <i />
              <i />
              <i />
              <i />
            </div>
          </>
        )}
      </div>

      <div className="music__body">
        <div className="music__head">
          <span className="music__spacer" />
          <button
            type="button"
            className="pop-gear"
            aria-label="音乐控制选项"
            aria-expanded={cfgOpen}
            title="显示选项"
            onClick={() => setCfgOpen((v) => !v)}
          >
            ⚙
          </button>
        </div>
        {cfgOpen && (
          <MiniPanel title="显示选项">
            <label className="pop-check">
              <input
                type="checkbox"
                checked={showHint}
                onChange={(event) => updateSettings({ showHint: event.target.checked })}
              />
              <span>显示说明文字</span>
            </label>
          </MiniPanel>
        )}
        {hasTrack ? (
          <div className="music__now" data-media-title={media?.title} aria-live="polite">
            <span className="music__now-title" title={media?.title}>
              {media?.title}
            </span>
            <span className="music__now-artist" title={media?.artist || appLabel(media?.app ?? '')}>
              {media?.artist || appLabel(media?.app ?? '') || '正在播放'}
            </span>
          </div>
        ) : (
          (feedback || showHint) && (
            <div className="music__hint" title={HINT}>
              {feedback || HINT}
            </div>
          )
        )}
        {feedback && hasTrack && <div className="music__feedback">{feedback}</div>}
        {hasTrack && duration > 0 && (
          <div className="music__progress" data-media-progress>
            <div
              ref={barRef}
              className="music__bar"
              role="slider"
              tabIndex={0}
              aria-label="播放进度"
              aria-valuemin={0}
              aria-valuemax={Math.round(duration)}
              aria-valuenow={Math.round(position)}
              onPointerDown={onBarPointerDown}
              onKeyDown={(event) => {
                if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
                event.preventDefault();
                const delta = event.key === 'ArrowLeft' ? -5 : 5;
                const next = Math.max(0, Math.min(duration, position + delta));
                setPosition(next);
                commitSeek(next);
              }}
            >
              <i style={{ width: `${progress}%` }} />
              <span className="music__bar-thumb" style={{ left: `${progress}%` }} />
            </div>
            <div className="music__times">
              <span>{formatTime(position)}</span>
              <span>{formatTime(duration)}</span>
            </div>
          </div>
        )}

        <div className="music__controls">
          <button
            type="button"
            className="music__btn"
            title="上一首"
            aria-label="上一首"
            onClick={() => send('prev', '上一首')}
          >
            <Glyph name="prev" />
          </button>
          <button
            type="button"
            className="music__btn music__btn--main"
            title={hasTrack ? (playing ? '暂停' : '播放') : '播放 / 暂停'}
            aria-label={hasTrack ? (playing ? '暂停' : '播放') : '播放或暂停'}
            onClick={() => send('playpause', '播放 / 暂停')}
          >
            {hasTrack ? (
              <Glyph name={playing ? 'pause' : 'play'} size={17} />
            ) : (
              <Glyph name="playpause" size={17} />
            )}
          </button>
          <button
            type="button"
            className="music__btn"
            title="下一首"
            aria-label="下一首"
            onClick={() => send('next', '下一首')}
          >
            <Glyph name="next" />
          </button>
          <span className="music__sep" aria-hidden="true" />
          <button
            type="button"
            className="music__btn music__btn--sm"
            title="音量 −"
            aria-label="音量减小"
            onClick={() => send('voldown', '音量 −')}
          >
            <Glyph name="voldown" size={15} />
          </button>
          <button
            type="button"
            className="music__btn music__btn--sm"
            title="静音"
            aria-label="静音"
            onClick={() => send('mute', '静音')}
          >
            <Glyph name="mute" size={15} />
          </button>
          <button
            type="button"
            className="music__btn music__btn--sm"
            title="音量 ＋"
            aria-label="音量增大"
            onClick={() => send('volup', '音量 ＋')}
          >
            <Glyph name="volup" size={15} />
          </button>
        </div>
      </div>
    </div>
  );
}
