import { useEffect, useRef, useState } from 'react';
import { api } from '@/bridge/api';
import { Frame, copyText, type PluginViewProps } from './PluginKit';
import './toolsNew.css';

/** OCR 截图识字：复用自由截图 overlay，框选松手后识别，文字显示在下方 */
export function OcrShotView({ close }: PluginViewProps) {
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const busyRef = useRef(false);

  useEffect(() => {
    const off = api.onOcrShot((event) => {
      busyRef.current = false;
      setBusy(false);
      if (event.cancelled) return;
      if (event.ok) {
        const nextText = event.text || '';
        setText(nextText);
        setCopied(false);
        setError(nextText ? '' : '没有识别到文字，换个清晰一点或大一点的区域试试');
        if (nextText) {
          void api.invoke('clipboard:write', nextText).then((ok) => {
            if (ok) setCopied(true);
          }).catch(() => undefined);
        }
      } else {
        setError(event.error || '识别失败，请重试');
      }
    });
    return () => {
      off();
    };
  }, []);

  const capture = async () => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setError('');
    setCopied(false);
    try {
      const ok = await api.invoke('ocr:shot');
      if (!ok) {
        busyRef.current = false;
        setBusy(false);
        setError('截图启动失败，请再试一次');
      }
    } catch {
      busyRef.current = false;
      setBusy(false);
      setError('截图启动失败，请再试一次');
    }
  };

  return (
    <Frame title="OCR 截图识字" hint="和截图工具一样：自由框选屏幕区域，识别结果显示在下方" onBack={close}>
      <div className="plugin-toolbar">
        <button type="button" className="tool__btn btn--primary" onClick={() => void capture()} disabled={busy}>
          {busy ? '识别中…' : '截图识字'}
        </button>
        {text && (
          <>
            <button
              type="button"
              className="tool__btn"
              onClick={() => {
                void copyText(text).then(() => setCopied(true));
              }}
            >
              {copied ? '已复制' : '复制文字'}
            </button>
            <button type="button" className="tool__btn" onClick={() => { setText(''); setError(''); setCopied(false); }}>
              清空
            </button>
          </>
        )}
      </div>
      <p className="plugin-note">按下「截图识字」后，在屏幕任意位置按住拖动选区域，松手后自动识别；Esc 或右键取消。</p>
      {error && <p className="plugin-error">{error}</p>}
      <div className="ocr-text-box">
        {text ? <pre className="ocr-text">{text}</pre> : <div className="ocr-empty">识别到的文字会显示在这里</div>}
      </div>
    </Frame>
  );
}
