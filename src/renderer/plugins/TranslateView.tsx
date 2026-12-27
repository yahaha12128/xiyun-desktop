import { useCallback, useEffect, useRef, useState } from 'react';
import type { KeyboardEvent as ReactKeyboardEvent } from 'react';
import { api } from '@/bridge/api';
import { useSettingsStore } from '@/core/settings/store';
import { Frame, copyText, type PluginViewProps } from './PluginKit';
import { toast } from '@/ui/toast';
import './translate.css';

type LangId = 'zh-CN' | 'en' | 'ja' | 'ko' | 'fr';
type LiveState = 'idle' | 'starting' | 'live' | 'stopping';

interface LangDef {
  id: LangId;
  name: string;
  short: string;
  speech: string;
  whisper: string;
}

const LANGS: LangDef[] = [
  { id: 'zh-CN', name: '中文', short: '中', speech: 'zh-CN', whisper: 'zh' },
  { id: 'en', name: 'English', short: 'EN', speech: 'en-US', whisper: 'en' },
  { id: 'ja', name: '日本語', short: '日', speech: 'ja-JP', whisper: 'ja' },
  { id: 'ko', name: '한국어', short: '한', speech: 'ko-KR', whisper: 'ko' },
  { id: 'fr', name: 'Français', short: 'FR', speech: 'fr-FR', whisper: 'fr' },
];

function langOf(id: string): LangDef {
  return LANGS.find((item) => item.id === id) || LANGS[1];
}

function encodeWavBase64(chunks: Float32Array[], sampleRate: number): string {
  const total = chunks.reduce((sum, chunk) => sum + chunk.length, 0);
  const data = new Int16Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    for (let i = 0; i < chunk.length; i += 1) {
      const s = Math.max(-1, Math.min(1, chunk[i]));
      data[offset] = s < 0 ? s * 0x8000 : s * 0x7fff;
      offset += 1;
    }
  }
  const buffer = new ArrayBuffer(44 + data.length * 2);
  const view = new DataView(buffer);
  const writeText = (at: number, text: string) => {
    for (let i = 0; i < text.length; i += 1) view.setUint8(at + i, text.charCodeAt(i));
  };
  writeText(0, 'RIFF');
  view.setUint32(4, 36 + data.length * 2, true);
  writeText(8, 'WAVE');
  writeText(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeText(36, 'data');
  view.setUint32(40, data.length * 2, true);
  new Int16Array(buffer, 44).set(data);
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const step = 0x8000;
  for (let i = 0; i < bytes.length; i += step) {
    binary += String.fromCharCode(...bytes.subarray(i, i + step));
  }
  return btoa(binary);
}

interface LiveSession {
  stream: MediaStream;
  ctx: AudioContext;
  source: MediaStreamAudioSourceNode;
  processor: ScriptProcessorNode;
  pre: Float32Array[];
  seg: Float32Array[] | null;
  lastVoice: number;
  stop: () => void;
}

export function TranslateView({ close }: PluginViewProps) {
  const [from, setFrom] = useState<LangId>('en');
  const [to, setTo] = useState<LangId>('zh-CN');
  const [input, setInput] = useState('');
  const [output, setOutput] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [ocrBusy, setOcrBusy] = useState(false);
  const [liveState, setLiveState] = useState<LiveState>('idle');
  const inputRef = useRef('');
  const fromRef = useRef<LangId>('en');
  const toRef = useRef<LangId>('zh-CN');
  const reqRef = useRef(0);
  const liveRef = useRef<LiveSession | null>(null);
  const liveIdRef = useRef(0);

  inputRef.current = input;
  fromRef.current = from;
  toRef.current = to;

  const translateOne = useCallback(async (rawText: string, src: LangId, dst: LangId): Promise<string> => {
    const text = rawText.trim().slice(0, 5000);
    if (!text) return '';
    if (src === dst) return text;
    const st = useSettingsStore.getState();
    if (st.aiBaseUrl.trim() && st.aiModel.trim() && st.aiKey.trim()) {
      const res = await api
        .invoke('ai:complete', {
          baseUrl: st.aiBaseUrl,
          model: st.aiModel,
          apiKey: st.aiKey,
          messages: [
            {
              role: 'system',
              content:
                'You are a professional translator fluent in Chinese, English, Japanese, Korean and French. Translate accurately, keep the original tone, formatting and line breaks. Output ONLY the translation, no explanations, no quotes, no notes.',
            },
            { role: 'user', content: `Translate from ${langOf(src).name} to ${langOf(dst).name}:\n\n${text}` },
          ],
        })
        .catch(() => ({ ok: false, text: '' }));
      if (res.ok && res.text.trim()) return res.text.trim();
    }
    const res = await api.invoke('translate:text', { text, from: src, to: dst });
    if (!res.ok || !res.text.trim()) throw new Error(res.error || '翻译失败');
    return res.text.trim();
  }, []);

  const translateLines = useCallback(
    async (rawLines: string[], src: LangId, dst: LangId): Promise<string[]> => {
      const lines = rawLines.map((line) => line.trim());
      if (!lines.length) return [];
      const st = useSettingsStore.getState();
      if (st.aiBaseUrl.trim() && st.aiModel.trim() && st.aiKey.trim()) {
        const res = await api
          .invoke('ai:complete', {
            baseUrl: st.aiBaseUrl,
            model: st.aiModel,
            apiKey: st.aiKey,
            messages: [
              {
                role: 'system',
                content:
                  'You are a professional translator. The user sends a JSON array of lines. Translate every line from the source language to the target language. Return ONLY a JSON array of strings with exactly the same number of items and the same order. No markdown, no explanations.',
              },
              { role: 'user', content: `From ${langOf(src).name} to ${langOf(dst).name}:\n${JSON.stringify(lines)}` },
            ],
          })
          .catch(() => ({ ok: false, text: '' }));
        if (res.ok && res.text.trim()) {
          let text = res.text.trim();
          text = text.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '');
          const match = text.match(/\[[\s\S]*\]/);
          if (match) {
            try {
              const arr = JSON.parse(match[0]) as unknown;
              if (Array.isArray(arr) && arr.length === lines.length) {
                return arr.map((item) => String(item ?? '').trim());
              }
            } catch {
              /* fall through */
            }
          }
        }
      }
      return Promise.all(
        lines.map(async (line) => {
          try {
            return await translateOne(line, src, dst);
          } catch {
            return line;
          }
        }),
      );
    },
    [translateOne],
  );

  const translate = useCallback(
    async (rawText?: string, fromCode?: LangId, toCode?: LangId) => {
      const text = (rawText ?? inputRef.current).trim().slice(0, 5000);
      if (!text) return;
      const src = fromCode ?? fromRef.current;
      const dst = toCode ?? toRef.current;
      const my = ++reqRef.current;
      setBusy(true);
      setError('');
      try {
        const translated = await translateOne(text, src, dst);
        if (reqRef.current === my) setOutput(translated);
      } catch (err) {
        if (reqRef.current === my) {
          setOutput('');
          setError(err instanceof Error ? err.message : '翻译失败');
        }
      } finally {
        if (reqRef.current === my) setBusy(false);
      }
    },
    [translateOne],
  );

  useEffect(() => {
    return api.onTranslateShot((event) => {
      setOcrBusy(false);
      if (event.cancelled) return;
      if (!event.ok) {
        setError(event.error || '没有识别到文字');
        return;
      }
      let lines = (event.lines ?? []).filter((line) => line.text.trim());
      if (!lines.length && event.text?.trim()) {
        lines = [{ text: event.text.trim(), x: 0, y: 0, w: 0, h: 0 }];
      }
      if (!lines.length || !event.image) {
        setError('没有识别到文字，换个清晰一点或大一点的区域试试');
        return;
      }
      const shotImage = event.image as string;
      const text = lines.map((line) => line.text.trim()).join('\n');
      setInput(text);
      setOutput('');
      const my = ++reqRef.current;
      setBusy(true);
      setError('');
      void (async () => {
        try {
          const src = fromRef.current;
          const dst = toRef.current;
          const outs = await translateLines(
            lines.map((line) => line.text),
            src,
            dst,
          );
          if (reqRef.current !== my) return;
          setOutput(outs.join('\n'));
          const imgW = event.width || 1;
          const imgH = event.height || 1;
          const cssW = event.cssWidth || imgW;
          const cssH = event.cssHeight || imgH;
          const sx = cssW / imgW;
          const sy = cssH / imgH;
          const scaled = lines.map((line, index) => ({
            text: line.text,
            x: line.x * sx,
            y: line.y * sy,
            w: line.w * sx,
            h: line.h * sy,
            translated: outs[index] || line.text,
          }));
          const opened = await api
            .invoke('translate:result-open', {
              image: shotImage,
              x: event.screenX ?? 0,
              y: event.screenY ?? 0,
              w: cssW,
              h: cssH,
              lines: scaled,
            })
            .catch(() => false);
          if (!opened) setError('截图译文层打开失败');
        } catch (err) {
          if (reqRef.current === my) setError(err instanceof Error ? err.message : '翻译失败');
        } finally {
          if (reqRef.current === my) setBusy(false);
        }
      })();
    });
  }, [translateLines]);

  const stopLive = useCallback(() => {
    const session = liveRef.current;
    if (!session) return;
    liveRef.current = null;
    setLiveState('stopping');
    session.stop();
    void api.invoke('translate:live-stop').catch(() => undefined);
    setLiveState('idle');
  }, []);

  useEffect(() => {
    return api.onLiveClosed(() => {
      const session = liveRef.current;
      liveRef.current = null;
      if (session) session.stop();
      setLiveState('idle');
    });
  }, []);

  useEffect(() => {
    return () => {
      reqRef.current += 1;
      const session = liveRef.current;
      liveRef.current = null;
      if (session) {
        session.stop();
        void api.invoke('translate:live-stop').catch(() => undefined);
      }
      try {
        window.speechSynthesis?.cancel();
      } catch {
        /* ignore */
      }
    };
  }, []);

  const handleLiveSegment = useCallback(
    async (chunks: Float32Array[], sampleRate: number) => {
      if (chunks.reduce((sum, chunk) => sum + chunk.length, 0) < sampleRate * 0.35) return;
      const id = ++liveIdRef.current;
      try {
        const audioBase64 = encodeWavBase64(chunks, sampleRate);
        const res = await api.invoke('translate:live-audio', {
          audioBase64,
          lang: langOf(fromRef.current).whisper,
        });
        if (!res.ok) return;
        const original = res.text.trim();
        if (!original) return;
        void api.invoke('translate:live-show', { id, original, translated: '' }).catch(() => undefined);
        const translated = await translateOne(original, fromRef.current, toRef.current).catch(() => '');
        if (translated) {
          void api.invoke('translate:live-show', { id, original, translated }).catch(() => undefined);
        }
      } catch {
        /* ignore single segment failure */
      }
    },
    [translateOne],
  );

  const startLive = async () => {
    if (liveState !== 'idle') return;
    setError('');
    setLiveState('starting');
    let stream: MediaStream | null = null;
    try {
      // 必须在点击手势内先申请系统音频（否则等待模型加载后用户激活已过期）
      stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true });
      const audioTracks = stream.getAudioTracks();
      stream.getVideoTracks().forEach((track) => track.stop());
      if (!audioTracks.length) throw new Error('没有捕获到电脑声音，请先播放视频 / 音乐');
      const ok = await api.invoke('translate:live-start', { target: langOf(toRef.current).name });
      if (!ok) throw new Error('本地语音模型启动失败');
      const audioOnly = new MediaStream(audioTracks);
      const AudioCtor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtor) throw new Error('当前环境不支持音频处理');
      let ctx: AudioContext;
      try {
        ctx = new AudioCtor({ sampleRate: 16000 });
      } catch {
        ctx = new AudioCtor();
      }
      if (ctx.state === 'suspended') await ctx.resume();
      const source = ctx.createMediaStreamSource(audioOnly);
      const processor = ctx.createScriptProcessor(4096, 1, 1);
      const sampleRate = ctx.sampleRate;
      const session: LiveSession = {
        stream: audioOnly,
        ctx,
        source,
        processor,
        pre: [],
        seg: null,
        lastVoice: 0,
        stop: () => {
          try {
            processor.onaudioprocess = null;
            processor.disconnect();
            source.disconnect();
            audioOnly.getTracks().forEach((track) => track.stop());
            void ctx.close();
          } catch {
            /* ignore */
          }
        },
      };
      processor.onaudioprocess = (event) => {
        const data = new Float32Array(event.inputBuffer.getChannelData(0));
        let sum = 0;
        for (let i = 0; i < data.length; i += 1) sum += data[i] * data[i];
        const rms = Math.sqrt(sum / data.length);
        const now = performance.now();
        if (!session.seg) {
          session.pre.push(data);
          if (session.pre.length > 3) session.pre.shift();
          if (rms > 0.012) {
            session.seg = session.pre.slice();
            session.pre = [];
            session.lastVoice = now;
          }
          return;
        }
        session.seg.push(data);
        if (rms > 0.008) session.lastVoice = now;
        const duration = (session.seg.length * data.length) / sampleRate;
        if ((now - session.lastVoice > 650 && duration > 0.8) || duration > 4.5) {
          const finished = session.seg;
          session.seg = null;
          void handleLiveSegment(finished, sampleRate);
        }
      };
      source.connect(processor);
      processor.connect(ctx.destination);
      audioTracks[0].addEventListener('ended', () => stopLive());
      liveRef.current = session;
      setLiveState('live');
    } catch (err) {
      stream?.getTracks().forEach((track) => track.stop());
      liveRef.current = null;
      setLiveState('idle');
      setError(err instanceof Error ? err.message : '实时翻译启动失败');
      void api.invoke('translate:live-stop').catch(() => undefined);
    }
  };

  const shotTranslate = async () => {
    if (ocrBusy) return;
    setError('');
    setOcrBusy(true);
    try {
      const ok = await api.invoke('translate:ocr-shot', { lang: fromRef.current });
      if (!ok) {
        setOcrBusy(false);
        setError('截图翻译启动失败，请再试一次');
      }
    } catch {
      setOcrBusy(false);
      setError('截图翻译启动失败，请再试一次');
    }
  };

  const swap = () => {
    const nextFrom = to;
    const nextTo = from;
    setFrom(nextFrom);
    setTo(nextTo);
    if (output.trim()) {
      setInput(output);
      setOutput('');
    }
  };

  const changeFrom = (value: LangId) => {
    if (value === to) setTo(from);
    setFrom(value);
  };

  const changeTo = (value: LangId) => {
    if (value === from) setFrom(to);
    setTo(value);
  };

  const clearAll = () => {
    setInput('');
    setOutput('');
    setError('');
  };

  const speak = () => {
    if (!output.trim()) return;
    try {
      const synth = window.speechSynthesis;
      if (!synth) {
        toast('系统不支持语音朗读', { tone: 'info' });
        return;
      }
      synth.cancel();
      const utter = new SpeechSynthesisUtterance(output);
      utter.lang = langOf(to).speech;
      const voices = synth.getVoices();
      const match =
        voices.find((voice) => voice.lang.toLowerCase().startsWith(langOf(to).speech.toLowerCase())) ||
        voices.find((voice) => voice.lang.toLowerCase().startsWith(to === 'zh-CN' ? 'zh' : to));
      if (match) utter.voice = match;
      synth.speak(utter);
    } catch {
      toast('朗读失败', { tone: 'error' });
    }
  };

  const onInputKeyDown = (event: ReactKeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      void translate();
    }
  };

  const fromName = langOf(from).name;
  const toName = langOf(to).name;

  return (
    <Frame title="翻译" hint="截图翻译 · 实时双语字幕 · 中 / 英 / 日 / 韩 / 法" onBack={close}>
      <div className="tr-langbar">
        <select className="tr-lang" value={from} aria-label="源语言" onChange={(event) => changeFrom(event.target.value as LangId)}>
          {LANGS.map((lang) => (
            <option key={lang.id} value={lang.id}>{lang.name}</option>
          ))}
        </select>
        <button type="button" className="tr-swap" title="交换语言" aria-label="交换语言" onClick={swap}>⇄</button>
        <select className="tr-lang" value={to} aria-label="目标语言" onChange={(event) => changeTo(event.target.value as LangId)}>
          {LANGS.map((lang) => (
            <option key={lang.id} value={lang.id}>{lang.name}</option>
          ))}
        </select>
      </div>

      <div className="tr-capture-row">
        <button type="button" className="tr-capture" onClick={() => void shotTranslate()} disabled={ocrBusy}>
          <b>⌗</b>
          <span>{ocrBusy ? '在屏幕上框选…' : '截图翻译'}</span>
        </button>
        <button
          type="button"
          className={`tr-capture tr-live${liveState === 'live' ? ' is-live' : ''}`}
          onClick={() => {
            if (liveState === 'live') stopLive();
            else void startLive();
          }}
          disabled={liveState === 'starting' || liveState === 'stopping'}
        >
          <b>{liveState === 'live' ? '■' : '▶'}</b>
          <span>
            {liveState === 'live'
              ? '停止实时翻译'
              : liveState === 'starting'
                ? '正在加载模型…'
                : liveState === 'stopping'
                  ? '停止中…'
                  : '实时翻译'}
          </span>
        </button>
      </div>
      {liveState === 'live' && (
        <p className="tr-hint tr-hint--live">
          <i />正在聆听电脑内视频/音乐的声音 · 字幕实时显示在屏幕正下方
        </p>
      )}
      {liveState === 'starting' && <p className="tr-hint">正在加载本地语音模型（首次约 10 秒）…</p>}
      {ocrBusy && <p className="tr-hint">拖动框选屏幕上的文字，识别后在截图上原文下方显示译文</p>}

      <div className="tr-source">
        <div className="tr-source__head">
          <span>{fromName}</span>
          <span>{input.length}/5000</span>
        </div>
        <textarea
          className="tr-textarea"
          rows={5}
          value={input}
          placeholder={`粘贴或输入${fromName}文字…`}
          spellCheck={false}
          onChange={(event) => setInput(event.target.value.slice(0, 5000))}
          onKeyDown={onInputKeyDown}
        />
      </div>

      <div className="tr-toolbar">
        <button type="button" className="btn btn--primary tr-translate" onClick={() => void translate()} disabled={busy || !input.trim()}>
          {busy ? '翻译中…' : '翻译'}
        </button>
        <button type="button" className="tool__btn" onClick={clearAll} disabled={!input && !output}>清空</button>
        <span className="tr-spacer" />
        <span className="tr-tip">Ctrl+Enter</span>
      </div>

      {error && <p className="plugin-error">{error}</p>}

      <div className="tr-result">
        <div className="tr-result__head">
          <span>{toName}</span>
          <div className="tr-result__actions">
            <button type="button" onClick={speak} disabled={!output} title="朗读译文" aria-label="朗读译文">🔊</button>
            <button type="button" onClick={() => void copyText(output)} disabled={!output}>复制</button>
          </div>
        </div>
        <div className={`tr-result__text${output ? '' : ' is-empty'}`}>{output || '翻译结果会显示在这里'}</div>
      </div>
    </Frame>
  );
}
