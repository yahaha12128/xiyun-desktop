import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '@/bridge/api';
import type { RecordItem, RecordRegionEvent, RecordState } from '@shared/ipc';
import { toast } from '@/ui/toast';
import { Frame, copyText, dataUrlToBase64, fileToDataUrl, formatBytes, type PluginViewProps } from './PluginKit';
import './toolsNew.css';

type Mode = 'full' | 'region' | 'gif';

const MODES: Array<{ id: Mode; label: string; desc: string }> = [
  { id: 'full', label: '全屏录制', desc: '录制整个主屏幕（带系统声音）' },
  { id: 'region', label: '区域录屏', desc: '先框选屏幕区域，只录制选中的部分' },
  { id: 'gif', label: '录制 GIF', desc: '先框选屏幕区域，录制后自动转成 GIF（最长建议 15 秒内）' },
];

function timestamp(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}

function pickMime(): string {
  if (typeof MediaRecorder === 'undefined') return 'video/webm';
  for (const mime of ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm']) {
    try {
      if (MediaRecorder.isTypeSupported(mime)) return mime;
    } catch {
      /* ignore */
    }
  }
  return 'video/webm';
}

function errorText(err: unknown): string {
  const message = err instanceof Error ? err.message : '';
  if (/NotAllowed|denied|Permission/i.test(message)) return '你取消了屏幕共享，或系统拒绝了屏幕捕获';
  if (/NotReadable|NotFound/i.test(message)) return '没有找到可录制的屏幕';
  return '录屏启动失败：系统没有提供可录制的屏幕';
}

/** 录屏工具：全屏 / 区域 / GIF；保存到 D 盘默认目录（可更改），录完在下方预览、播放、删除 */
export function RecordingView({ close }: PluginViewProps) {
  const [mode, setMode] = useState<Mode>('full');
  const [state, setState] = useState<RecordState | null>(null);
  const [recording, setRecording] = useState(false);
  const [starting, setStarting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [error, setError] = useState('');

  const modeRef = useRef<Mode>('full');
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const cropRef = useRef<{ video: HTMLVideoElement; canvas: HTMLCanvasElement; raf: number; stream: MediaStream } | null>(null);
  const pendingRegionRef = useRef(false);
  const videoRefs = useRef<Record<string, HTMLVideoElement | null>>({});

  useEffect(() => {
    modeRef.current = mode;
    if (!recording && !starting && !saving) setError('');
  }, [mode, recording, starting, saving]);

  const clearTimer = () => {
    if (timerRef.current) window.clearInterval(timerRef.current);
    timerRef.current = null;
  };

  const stopCrop = () => {
    const crop = cropRef.current;
    if (!crop) return;
    cropRef.current = null;
    cancelAnimationFrame(crop.raf);
    try {
      crop.video.pause();
      crop.video.srcObject = null;
    } catch {
      /* ignore */
    }
    crop.stream.getVideoTracks().forEach((track) => track.stop());
  };

  const cleanupStream = () => {
    stopCrop();
    stopStreamTracks(streamRef.current);
    streamRef.current = null;
  };

  const stopStreamTracks = (stream: MediaStream | null) => {
    stream?.getTracks().forEach((track) => {
      try {
        track.stop();
      } catch {
        /* ignore */
      }
    });
  };

  const beginRecording = useCallback(async (recMode: Mode, region: RecordRegionEvent | null, stream: MediaStream) => {
    let recordStream = stream;
    let stopCropFn: (() => void) | null = null;

    if ((recMode === 'region' || recMode === 'gif') && region) {
      const video = document.createElement('video');
      video.muted = true;
      video.playsInline = true;
      video.srcObject = stream;
      await new Promise<void>((resolve, reject) => {
        let settled = false;
        const finish = () => {
          if (settled) return;
          settled = true;
          resolve();
        };
        video.onloadedmetadata = finish;
        video.onplaying = finish;
        const timer = window.setTimeout(finish, 1800);
        video.play().catch(() => {
          window.clearTimeout(timer);
          if (!settled) {
            settled = true;
            reject(new Error('无法读取屏幕画面'));
          }
        });
      });
      const vw = video.videoWidth;
      const vh = video.videoHeight;
      if (!vw || !vh) throw new Error('没有拿到屏幕画面');
      const dw = region.displayWidth || vw;
      const dh = region.displayHeight || vh;
      const sx = Math.max(0, Math.min(vw - 1, Math.round((region.x || 0) * (vw / dw))));
      const sy = Math.max(0, Math.min(vh - 1, Math.round((region.y || 0) * (vh / dh))));
      const sw = Math.max(2, Math.min(vw - sx, Math.round((region.w || 1) * (vw / dw))));
      const sh = Math.max(2, Math.min(vh - sy, Math.round((region.h || 1) * (vh / dh))));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(2, Math.floor(sw / 2) * 2);
      canvas.height = Math.max(2, Math.floor(sh / 2) * 2);
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('区域录制画布初始化失败');
      let raf = 0;
      const draw = () => {
        try {
          if (video.readyState >= 2) ctx.drawImage(video, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
        } catch {
          /* ignore */
        }
        raf = requestAnimationFrame(draw);
      };
      draw();
      const canvasStream = canvas.captureStream(30);
      stream.getAudioTracks().forEach((track) => canvasStream.addTrack(track));
      cropRef.current = { video, canvas, raf, stream: canvasStream };
      recordStream = canvasStream;
      stopCropFn = () => {
        cancelAnimationFrame(raf);
        stopCrop();
      };
    }

    const mime = pickMime();
    const recorder = new MediaRecorder(recordStream, { mimeType: mime });
    recorderRef.current = recorder;
    chunksRef.current = [];

    recorder.ondataavailable = (event) => {
      if (event.data && event.data.size > 0) chunksRef.current.push(event.data);
    };
    recorder.onerror = () => {
      setRecording(false);
      setError('录制过程出错，已停止');
      cleanupStream();
    };
    recorder.onstop = () => {
      void (async () => {
        clearTimer();
        setRecording(false);
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'video/webm' });
        chunksRef.current = [];
        stopCropFn?.();
        setSaving(true);
        try {
          const dataUrl = await fileToDataUrl(blob);
          const baseName = `fudao-rec-${timestamp()}.webm`;
          const result = await api.invoke('record:save', {
            name: baseName,
            dataBase64: dataUrlToBase64(dataUrl),
            kind: recMode === 'gif' ? 'gif' : 'video',
          });
          if (result.ok && result.state) {
            setState(result.state);
            toast(recMode === 'gif' ? 'GIF 已生成' : '录屏已保存', { tone: 'success' });
          } else {
            setError(result.error || '保存失败');
          }
        } catch (err) {
          setError(err instanceof Error ? err.message : '保存失败');
        } finally {
          setSaving(false);
          stopStreamTracks(stream);
          streamRef.current = null;
          stopCrop();
        }
      })();
    };

    const videoTrack = stream.getVideoTracks()[0];
    videoTrack?.addEventListener('ended', () => {
      if (recorder.state !== 'inactive') recorder.stop();
    });

    recorder.start(250);
    setRecording(true);
    setStarting(false);
    setSeconds(0);
    timerRef.current = window.setInterval(() => setSeconds((value) => value + 1), 1000);
  }, []);

  useEffect(() => {
    void api.invoke('record:list').then((next) => {
      if (next?.dir) setState(next);
    }).catch(() => undefined);
    const off = api.onRecordRegion((event) => {
      if (!pendingRegionRef.current) return;
      pendingRegionRef.current = false;
      const stream = streamRef.current;
      if (event.cancelled || !stream) {
        cleanupStream();
        setStarting(false);
        if (event.cancelled) setError('已取消区域选择');
        return;
      }
      const recMode: Mode = modeRef.current === 'gif' ? 'gif' : 'region';
      void beginRecording(recMode, event, stream).catch((err) => {
        cleanupStream();
        setStarting(false);
        setError(errorText(err));
      });
    });
    return () => {
      off();
      if (timerRef.current) window.clearInterval(timerRef.current);
      if (recorderRef.current && recorderRef.current.state !== 'inactive') {
        try {
          recorderRef.current.stop();
        } catch {
          /* ignore */
        }
      }
      stopCrop();
      stopStreamTracks(streamRef.current);
      streamRef.current = null;
    };
  }, [beginRecording]);

  const acquireStream = async (): Promise<MediaStream> => {
    if (!navigator.mediaDevices?.getDisplayMedia) throw new Error('当前环境不支持屏幕录制');
    const stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true });
    streamRef.current = stream;
    return stream;
  };

  const start = async () => {
    if (recording || starting || saving) return;
    setError('');
    try {
      if (mode === 'region' || mode === 'gif') {
        setStarting(true);
        const stream = await acquireStream();
        pendingRegionRef.current = true;
        const ok = await api.invoke('record:select-region');
        if (!ok) {
          pendingRegionRef.current = false;
          cleanupStream();
          setStarting(false);
          setError('无法打开区域选择，请重试');
        }
        return;
      }
      setStarting(true);
      const stream = await acquireStream();
      await beginRecording(mode, null, stream);
    } catch (err) {
      cleanupStream();
      setStarting(false);
      setError(errorText(err));
    }
  };

  const stop = () => {
    const recorder = recorderRef.current;
    if (recorder && recorder.state !== 'inactive') recorder.stop();
  };

  const chooseDir = async () => {
    try {
      const next = await api.invoke('record:set-dir', {});
      if (next?.dir) {
        setState(next);
        toast(`录屏保存位置已改为 ${next.dir}`, { tone: 'success' });
      }
    } catch {
      toast('修改保存位置失败', { tone: 'error' });
    }
  };

  const remove = async (item: RecordItem) => {
    try {
      const next = await api.invoke('record:delete', { name: item.name });
      if (next) setState(next);
    } catch {
      toast('删除失败', { tone: 'error' });
    }
  };

  const play = (item: RecordItem) => {
    const video = videoRefs.current[item.name];
    if (video) void video.play().catch(() => undefined);
  };

  const activeMode = MODES.find((item) => item.id === mode) ?? MODES[0];
  const clock = `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;

  return (
    <Frame title="录屏" hint="全屏 / 区域录制为 WebM 视频，或直接录成 GIF；文件自动保存到下方目录" onBack={close}>
      <div className="rec-modes" role="tablist" aria-label="录制方式">
        {MODES.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={mode === item.id}
            className={`rec-mode${mode === item.id ? ' is-active' : ''}`}
            disabled={recording || starting || saving}
            onClick={() => setMode(item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>
      <p className="plugin-note">{activeMode.desc}</p>

      <div className="rec-bar">
        <button type="button" className="tool__btn btn--primary" onClick={() => void start()} disabled={recording || starting || saving}>
          {starting ? (mode === 'region' || mode === 'gif' ? '请在屏幕上框选…' : '准备中…') : '开始录制'}
        </button>
        <button type="button" className="tool__btn" onClick={stop} disabled={!recording}>停止</button>
        {recording && <span className="plugin-chip rec-dot"><i /> {clock}</span>}
        {saving && <span className="plugin-chip">正在保存…</span>}
      </div>

      <div className="rec-savepath">
        <span className="rec-savepath__label">保存到</span>
        <span className="rec-savepath__dir" title={state?.dir || ''}>{state?.dir || '…'}</span>
        <button type="button" className="tool__btn" onClick={() => void chooseDir()} disabled={recording || starting || saving}>更改位置</button>
        <button
          type="button"
          className="tool__btn"
          disabled={!state?.dir}
          onClick={() => {
            if (state?.dir) void api.invoke('dir:open', state.dir).catch(() => undefined);
          }}
        >
          打开文件夹
        </button>
      </div>

      {error && <p className="plugin-error">{error}</p>}
      <div className="rec-list-head">
        <b>录制好的视频 / GIF</b>
        <button type="button" className="tool__btn" onClick={() => { void api.invoke('record:list').then((next) => { if (next) setState(next); }).catch(() => undefined); }}>
          刷新
        </button>
      </div>
      {(!state || state.items.length === 0) && <p className="plugin-note">还没有录制的文件。开始录制并停止后会自动出现在这里。</p>}
      <div className="rec-list">
        {(state?.items || []).map((item) => (
          <div key={item.name} className="rec-item">
            <div className="rec-item__media">
              {item.kind === 'gif' ? (
                <img src={item.url} alt={item.name} />
              ) : (
                <video
                  ref={(node) => { videoRefs.current[item.name] = node; }}
                  src={item.url}
                  controls
                  preload="metadata"
                  playsInline
                />
              )}
            </div>
            <div className="rec-item__info">
              <b title={item.name}>{item.name}</b>
              <small>{item.kind === 'gif' ? 'GIF' : '视频'} · {formatBytes(item.size)} · {new Date(item.createdAt).toLocaleString()}</small>
              <div className="rec-item__actions">
                {item.kind !== 'gif' && (
                  <button type="button" className="tool__btn" onClick={() => play(item)}>播放</button>
                )}
                <button type="button" className="tool__btn" onClick={() => void copyText(item.path)}>复制路径</button>
                <button type="button" className="tool__btn rec-delete" onClick={() => void remove(item)} disabled={recording}>删除</button>
              </div>
            </div>
          </div>
        ))}
      </div>
    </Frame>
  );
}
