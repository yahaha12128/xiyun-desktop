import { useEffect, useRef, useState } from 'react';
import type { CSSProperties, PointerEvent as ReactPointerEvent } from 'react';
import type { LiveLine } from '@shared/ipc';
import { api } from '@/bridge/api';
import './live.css';

const FONT_LABELS = ['小号字体', '中号字体', '大号字体'];
const FONT_SIZES = [
  { orig: '13px', trans: '18px' },
  { orig: '15px', trans: '22px' },
  { orig: '18px', trans: '27px' },
];

/** 屏幕正下方的实时双语字幕（参考豆包：顶栏工具条 + 原文/译文成段滚动 + 收起只留最新一段 + 可拖动） */
export function LiveApp() {
  const [lines, setLines] = useState<LiveLine[]>([]);
  const [target, setTarget] = useState('中文');
  const [showOriginal, setShowOriginal] = useState(true);
  const [fontIndex, setFontIndex] = useState(1);
  const [collapsed, setCollapsed] = useState(false);
  const bodyRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{ screenX: number; screenY: number; winX: number; winY: number } | null>(null);

  useEffect(() => {
    let alive = true;
    void Promise.all([api.invoke('translate:live-meta'), api.invoke('translate:live-state')])
      .then(([meta, state]) => {
        if (!alive) return;
        if (meta?.target) setTarget(meta.target);
        if (Array.isArray(state)) setLines(state);
      })
      .catch(() => undefined);
    const off = api.onLiveEvent((event) => {
      if (event.type === 'clear') {
        setLines([]);
        return;
      }
      setLines((prev) => {
        const existing = prev.find((line) => line.id === event.line.id);
        if (existing) {
          return prev.map((line) =>
            line.id === event.line.id
              ? { ...line, original: event.line.original, translated: event.line.translated || line.translated }
              : line,
          );
        }
        return [...prev, event.line].slice(-10);
      });
    });
    return () => {
      alive = false;
      off();
    };
  }, []);

  // 让窗口刚好包住面板：只占字幕区域，其余屏幕仍可正常点击；高度随内容/收起/字号变化
  useEffect(() => {
    const panel = panelRef.current;
    const toolbar = panel?.querySelector<HTMLElement>('.live-toolbar');
    const body = bodyRef.current;
    if (!panel || !toolbar || !body) return;
    const screenW = window.screen.availWidth || 1920;
    const width = collapsed ? Math.min(580, Math.max(360, Math.floor(screenW * 0.94))) : Math.min(1180, Math.max(360, Math.floor(screenW * 0.94)));
    const style = window.getComputedStyle(body);
    const padding = (parseFloat(style.paddingTop) || 0) + (parseFloat(style.paddingBottom) || 0);
    const contentHeight = Array.from(body.children).reduce((sum, child) => sum + child.getBoundingClientRect().height, 0);
    const height = Math.min(480, Math.max(56, Math.ceil(toolbar.offsetHeight + padding + contentHeight + 2)));
    void api.invoke('translate:live-resize', { width, height }).catch(() => undefined);
  }, [lines, showOriginal, collapsed, fontIndex]);

  useEffect(() => {
    const body = bodyRef.current;
    if (body) body.scrollTop = body.scrollHeight;
  }, [lines, showOriginal, collapsed, fontIndex]);

  const onToolbarPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    const targetEl = event.target instanceof Element ? event.target : null;
    if (targetEl?.closest('button')) return;
    dragRef.current = {
      screenX: event.screenX,
      screenY: event.screenY,
      winX: window.screenX,
      winY: window.screenY,
    };
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      /* ignore */
    }
  };

  const onToolbarPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag) return;
    const x = drag.winX + (event.screenX - drag.screenX);
    const y = drag.winY + (event.screenY - drag.screenY);
    void api.invoke('translate:live-move', { x, y }).catch(() => undefined);
  };

  const onToolbarPointerEnd = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!dragRef.current) return;
    dragRef.current = null;
    try {
      event.currentTarget.releasePointerCapture(event.pointerId);
    } catch {
      /* ignore */
    }
  };

  const sizes = FONT_SIZES[fontIndex];
  const rootStyle = {
    '--live-orig': sizes.orig,
    '--live-trans': sizes.trans,
  } as CSSProperties;
  const visibleLines = collapsed ? lines.slice(-1) : lines;

  return (
    <div className="live-root" style={rootStyle}>
      <div ref={panelRef} className={`live-panel${collapsed ? ' is-collapsed' : ''}`}>
        <div
          className="live-toolbar"
          onPointerDown={onToolbarPointerDown}
          onPointerMove={onToolbarPointerMove}
          onPointerUp={onToolbarPointerEnd}
          onPointerCancel={onToolbarPointerEnd}
        >
          <span className="live-target">
            <i className="live-target__icon" />
            翻译为：{target}
            <span className="live-target__arrow">▾</span>
          </span>
          <button type="button" className="live-tool" onClick={() => setShowOriginal((value) => !value)}>
            {showOriginal ? '关闭原文' : '显示原文'}
          </button>
          <button type="button" className="live-tool" onClick={() => setFontIndex((index) => (index + 1) % 3)}>
            {FONT_LABELS[fontIndex]} ▾
          </button>
          <button type="button" className="live-tool" onClick={() => setCollapsed((value) => !value)}>
            {collapsed ? '展开字幕' : '收起字幕'}
          </button>
          <span className="live-toolbar__spacer" />
          <button
            type="button"
            className="live-close"
            aria-label="关闭实时翻译"
            title="关闭实时翻译"
            onClick={() => {
              void api.invoke('translate:live-close').catch(() => undefined);
            }}
          >
            ×
          </button>
        </div>
        <div className={`live-body scroll-thin${collapsed ? ' is-collapsed' : ''}`} ref={bodyRef}>
          {visibleLines.length === 0 && <div className="live-empty">正在聆听电脑声音…</div>}
          {visibleLines.map((line) => (
            <div key={line.id} className="live-entry">
              {showOriginal && <div className="live-orig">{line.original}</div>}
              <div className={`live-trans${line.translated ? '' : ' is-pending'}`}>{line.translated || '···'}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
