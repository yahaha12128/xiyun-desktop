import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactElement } from 'react';
import { createPortal } from 'react-dom';
import { useFocusTrap } from '@/ui/useFocusTrap';
import { api } from '@/bridge/api';
import { TranslateView } from './TranslateView';
import { RecordingView } from './RecordingView';
import { OcrShotView } from './OcrShotView';
import { CalculatorView } from './CalculatorView';
import { UnitConvertView } from './UnitConvertView';
import { PdfToolsView } from './PdfToolsView';
import { InvoiceView } from './InvoiceView';
import { DocCompareView } from './DocCompareView';
import { ScanEnhanceView } from './ScanEnhanceView';
import { LanView } from './FileViews';
import { QrView } from './ToolsViews';
import { PasswordView } from './PasswordView';
import { FxView } from './FxView';
import { PdfStampView } from './PdfStampView';
import { PdfToWordView } from './PdfToWordView';
import { ImagesToPdfView } from './ImagesToPdfView';
import { InputTestView } from './InputTestView';
import { RmbView } from './RmbView';
import { AgeView } from './AgeView';
import { SynonymView } from './SynonymView';
import { TimerView } from './TimerView';
import { HoroscopeView } from './HoroscopeView';
import { PluginIcon } from './PluginIcon';
import { toast } from '@/ui/toast';
import './plugins.css';

interface PluginDef {
  id: string;
  name: string;
  icon: string;
  desc: string;
  hint?: string;
  ready?: boolean;
  render?: (close: () => void) => ReactElement;
}

const PLUGINS: PluginDef[] = [
  { id: 'shot', name: '截图', icon: '截', desc: '自由框选屏幕，松手自动复制到剪贴板' },
  { id: 'translate', name: '翻译', icon: '译', desc: '截图翻译 / 实时翻译 / 手动翻译（中英日韩法）', render: (close) => <TranslateView close={close} /> },
  { id: 'record', name: '录屏', icon: '录', desc: '全屏录制 / 区域录屏 / 录制 GIF，自动保存在本地', render: (close) => <RecordingView close={close} /> },
  { id: 'ocr', name: 'OCR 截图识字', icon: '字', desc: '自由截取屏幕区域并转换成文字', render: (close) => <OcrShotView close={close} /> },
  { id: 'calc', name: '计算器', icon: '算', desc: '点选式计算，不需要输入框，实时出结果', render: (close) => <CalculatorView close={close} /> },
  { id: 'unit', name: '单位换算', icon: '换', desc: '自由选择或输入单位，自动换算', render: (close) => <UnitConvertView close={close} /> },
  { id: 'pdf', name: 'PDF 工具', icon: 'P', desc: '合并、拆分、转图片', render: (close) => <PdfToolsView close={close} /> },
  { id: 'invoice', name: '发票 / 票据整理', icon: '票', desc: '图片 / PDF 发票识别字段并导出 CSV', render: (close) => <InvoiceView close={close} /> },
  { id: 'diff', name: '文档对比', icon: '对', desc: '两份文本 / PDF 按行对比差异', render: (close) => <DocCompareView close={close} /> },
  { id: 'scan', name: '扫描件增强', icon: '扫', desc: '自动色阶、黑白文档、旋转、合并导出 PDF', render: (close) => <ScanEnhanceView close={close} /> },
  { id: 'lan', name: '局域网快传', icon: '传', desc: '手机扫码传文件到电脑', render: (close) => <LanView close={close} /> },
  { id: 'qr', name: '二维码生成与识别', icon: '码', desc: '生成二维码 / 识别图片里的二维码', render: (close) => <QrView close={close} /> },
  { id: 'passwords', name: '密码生成器', icon: '密', desc: '生成强密码并自动存储、双备份', render: (close) => <PasswordView close={close} /> },
  { id: 'fx', name: '汇率换算', icon: '汇', desc: '实时汇率，断网可手动输入', render: (close) => <FxView close={close} /> },
  { id: 'pdfstamp', name: 'PDF 盖章', icon: '章', desc: '上传透明印章 PNG，定位后盖章导出', render: (close) => <PdfStampView close={close} /> },
  { id: 'pdf2word', name: 'PDF 转 Word', icon: 'W', desc: '本地 pdf2docx 转为可编辑 Word', render: (close) => <PdfToWordView close={close} /> },
  { id: 'img2pdf', name: '图片转 PDF', icon: '图', desc: '多图排序、纸张/方向/边距，合并 PDF', render: (close) => <ImagesToPdfView close={close} /> },
  { id: 'inputtest', name: '键盘 / 手柄测试', icon: '键', desc: '按键可视化 + Gamepad 手柄测试', render: (close) => <InputTestView close={close} /> },
  { id: 'rmb', name: '数字转人民币大写', icon: '¥', desc: '金额转财务大写', render: (close) => <RmbView close={close} /> },
  { id: 'age', name: '年龄计算器', icon: '龄', desc: '周岁、天数、下次生日、生肖、星座', render: (close) => <AgeView close={close} /> },
  { id: 'synonym', name: '同义词查询', icon: '词', desc: '本地同义词词库，离线查询', render: (close) => <SynonymView close={close} /> },
  { id: 'timer', name: '计时器及秒表', icon: '时', desc: '倒计时 / 秒表 / 计次', render: (close) => <TimerView close={close} /> },
  { id: 'horoscope', name: '星座运势测算', icon: '星', desc: '每日星座运势（娱乐）', render: (close) => <HoroscopeView close={close} /> },
];

export function PluginCenter({ onClose, initialPlugin }: { onClose: () => void; initialPlugin?: string }) {
  const [activeId, setActiveId] = useState<string | null>(
    initialPlugin && PLUGINS.some((item) => item.id === initialPlugin && item.ready !== false) ? initialPlugin : null,
  );
  const [flipOrigin, setFlipOrigin] = useState({ x: 0, y: 0 });
  const [query, setQuery] = useState('');
  const panelRef = useRef<HTMLDivElement>(null);
  const flipFromRef = useRef<{ x: number; y: number; width: number; height: number } | null>(null);
  useFocusTrap(panelRef, { initialFocus: activeId ? '.plugin-view__back' : '.plugin-search input' });

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        if (activeId) setActiveId(null);
        else onClose();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [activeId, onClose]);

  useEffect(() => {
    if (initialPlugin && PLUGINS.some((item) => item.id === initialPlugin && item.ready !== false)) {
      setActiveId(initialPlugin);
    }
  }, [initialPlugin]);

  const active = PLUGINS.find((item) => item.id === activeId) ?? null;
  const finishTool = () => {
    setActiveId(null);
  };
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? PLUGINS.filter((item) => `${item.name} ${item.desc}`.toLowerCase().includes(q)) : PLUGINS;
  }, [query]);

  useEffect(() => {
    if (!activeId || !flipFromRef.current) return undefined;
    const from = flipFromRef.current;
    flipFromRef.current = null;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined;
    const el = panelRef.current?.querySelector<HTMLElement>('.plugin-flip');
    if (!el) return undefined;
    const to = el.getBoundingClientRect();
    if (!to.width || !to.height) return undefined;
    const dx = from.x + from.width / 2 - (to.x + to.width / 2);
    const dy = from.y + from.height / 2 - (to.y + to.height / 2);
    const sx = Math.max(0.1, from.width / to.width);
    const sy = Math.max(0.1, from.height / to.height);
    el.style.animation = 'none';
    const animation = el.animate(
      [
        { transform: `translate(${dx}px, ${dy}px) scale(${sx}, ${sy})`, opacity: 0.55 },
        { transform: 'translate(0, 0) scale(1, 1)', opacity: 1 },
      ],
      { duration: 320, easing: 'cubic-bezier(0.05, 0.7, 0.1, 1)', fill: 'both' },
    );
    return () => {
      try {
        animation.cancel();
      } catch {
        /* ignore */
      }
    };
  }, [activeId]);

  return createPortal(
    <div
      className="overlay-backdrop plugin-backdrop"
      data-modal
      data-interactive
      onPointerDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="plugin-panel" ref={panelRef} role="dialog" aria-modal="true" aria-label="工具箱">
        <header className="plugin-head">
          <div className="plugin-head__text">
            <div className="plugin-head__title">
              工具箱
            </div>
          </div>
          <button type="button" className="plugin-head__close" aria-label="关闭工具箱" title="关闭 (Esc)" onClick={onClose}>
            ×
          </button>
        </header>
        {active && active.render ? (
          <div
            className="plugin-flip"
            style={{ transformOrigin: `${flipOrigin.x}px ${flipOrigin.y}px` } as CSSProperties}
          >
            {active.render(finishTool)}
          </div>
        ) : (
          <>
            <label className="plugin-search">
              <span aria-hidden="true">⌕</span>
              <input value={query} placeholder="搜索工具…" aria-label="搜索工具" onChange={(event) => setQuery(event.target.value)} />
              {query && <button type="button" onClick={() => setQuery('')} aria-label="清空搜索">×</button>}
            </label>
            <div className="plugin-grid scroll-thin">
              {filtered.map((plugin, index) => (
                <button
                  key={plugin.id}
                  type="button"
                  className={`plugin-card${plugin.ready === false ? ' is-pending' : ''}`}
                  data-plugin={plugin.id}
                  style={{ '--i': index } as CSSProperties}
                  onPointerMove={(event) => {
                    const rect = event.currentTarget.getBoundingClientRect();
                    event.currentTarget.style.setProperty('--mx', `${event.clientX - rect.left}px`);
                    event.currentTarget.style.setProperty('--my', `${event.clientY - rect.top}px`);
                  }}
                  disabled={plugin.ready === false}
                  title={plugin.ready === false ? '下一批接入' : plugin.name}
                  onClick={(event) => {
                    if (plugin.id === 'shot') {
                      void api.invoke('shot:overlay').then((ok) => { if (!ok) toast('截图启动失败，请再试一次', { tone: 'error' }); }).catch(() => toast('截图启动失败，请再试一次', { tone: 'error' }));
                      return;
                    }
                    if (!plugin.render) return;
                    const panel = panelRef.current?.getBoundingClientRect();
                    const card = event.currentTarget.getBoundingClientRect();
                    flipFromRef.current = { x: card.left, y: card.top, width: card.width, height: card.height };
                    setFlipOrigin({
                      x: card.left + card.width / 2 - (panel?.left ?? 0),
                      y: card.top + card.height / 2 - (panel?.top ?? 0),
                    });
                    setActiveId(plugin.id);
                  }}
                >
                  <span className="plugin-card__icon" aria-hidden="true"><PluginIcon id={plugin.id} /></span>
                  <b className="plugin-card__name">{plugin.name}</b>
                </button>
              ))}
              {filtered.length === 0 && <p className="plugin-empty">没有匹配的工具</p>}
            </div>
          </>
        )}
      </div>
    </div>,
    document.querySelector('.panel') ?? document.body,
  );
}
