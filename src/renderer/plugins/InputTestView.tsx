import { useEffect, useRef, useState } from 'react';
import { Frame, type PluginViewProps } from './PluginKit';
import './toolsNew.css';

interface GamepadSnapshot {
  index: number;
  id: string;
  mapping: string;
  connected: boolean;
  buttons: number[];
  axes: number[];
}

/** 键盘 / 手柄测试：按键可视化 + 浏览器 Gamepad API */
export function InputTestView({ close }: PluginViewProps) {
  const [tab, setTab] = useState<'keyboard' | 'gamepad'>('keyboard');
  const [pressed, setPressed] = useState<string[]>([]);
  const [lastKey, setLastKey] = useState<{ key: string; code: string; keyCode: number } | null>(null);
  const [history, setHistory] = useState<string[]>([]);
  const [pads, setPads] = useState<GamepadSnapshot[]>([]);
  const [padNote, setPadNote] = useState('');
  const padTimer = useRef<number | null>(null);

  useEffect(() => {
    const down = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && /INPUT|TEXTAREA|SELECT/.test(target.tagName)) return;
      const label = event.key === ' ' ? 'Space' : event.key;
      setLastKey({ key: label, code: event.code, keyCode: event.keyCode });
      setPressed((prev) => (prev.includes(label) ? prev : [...prev, label].slice(-12)));
      setHistory((prev) => [`${label}${event.code ? ` (${event.code})` : ''}`, ...prev].slice(0, 40));
      if (!event.ctrlKey && !event.altKey && !event.metaKey && event.key !== 'F5' && event.key !== 'F12') event.preventDefault();
    };
    const up = (event: KeyboardEvent) => {
      const label = event.key === ' ' ? 'Space' : event.key;
      setPressed((prev) => prev.filter((item) => item !== label));
    };
    window.addEventListener('keydown', down, true);
    window.addEventListener('keyup', up, true);
    const onBlur = () => setPressed([]);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', down, true);
      window.removeEventListener('keyup', up, true);
      window.removeEventListener('blur', onBlur);
    };
  }, []);

  const pollPads = () => {
    if (typeof navigator === 'undefined' || !navigator.getGamepads) {
      setPadNote('当前环境不支持 Gamepad API');
      return;
    }
    const list = Array.from(navigator.getGamepads()).filter((p): p is Gamepad => !!p);
    setPads(list.map((p) => ({
      index: p.index,
      id: p.id,
      mapping: p.mapping,
      connected: p.connected,
      buttons: p.buttons.map((b) => Number(b.value.toFixed(2))),
      axes: p.axes.map((a) => Number(a.toFixed(2))),
    })));
    setPadNote(list.length ? '' : '未检测到手柄。插上 USB / 蓝牙手柄后按任意按键唤醒。');
  };

  useEffect(() => {
    if (tab !== 'gamepad') return undefined;
    pollPads();
    const onConnect = () => pollPads();
    window.addEventListener('gamepadconnected', onConnect);
    window.addEventListener('gamepaddisconnected', onConnect);
    padTimer.current = window.setInterval(pollPads, 80);
    return () => {
      if (padTimer.current) window.clearInterval(padTimer.current);
      window.removeEventListener('gamepadconnected', onConnect);
      window.removeEventListener('gamepaddisconnected', onConnect);
    };
  }, [tab]);

  return (
    <Frame title="键盘 / 手柄测试" onBack={close}>
      <div className="plugin-toolbar">
        <button type="button" className={`tool__btn${tab === 'keyboard' ? ' is-active' : ''}`} onClick={() => setTab('keyboard')}>键盘测试</button>
        <button type="button" className={`tool__btn${tab === 'gamepad' ? ' is-active' : ''}`} onClick={() => setTab('gamepad')}>手柄测试</button>
      </div>
      {tab === 'keyboard' ? (
        <div className="input-card">
          <p className="plugin-note">点击本区域后按任意按键，可测试键盘按键是否正常；支持同时按多个键。</p>
          <div className="input-last">
            {lastKey ? (
              <>
                <b>{lastKey.key}</b>
                <span>code: {lastKey.code || '—'} · keyCode: {lastKey.keyCode}</span>
              </>
            ) : <span>等待按键…</span>}
          </div>
          <div className="keyboard-pressed">
            {pressed.length === 0 ? <span className="input-empty">当前没有按下的按键</span> : pressed.map((key) => <kbd key={key}>{key}</kbd>)}
          </div>
          <div className="plugin-toolbar">
            <button type="button" className="tool__btn" onClick={() => { setHistory([]); setLastKey(null); setPressed([]); }}>清空记录</button>
          </div>
          {history.length > 0 && (
            <div className="input-history scroll-thin">
              {history.map((item, index) => <span key={`${item}-${index}`} className="plugin-chip">{item}</span>)}
            </div>
          )}
        </div>
      ) : (
        <div className="input-card">
          {padNote && <p className="plugin-note">{padNote}</p>}
          {pads.map((pad) => (
            <div key={pad.index} className="pad-card">
              <div className="pad-title"><b>手柄 {pad.index}</b><small>{pad.id}</small><span className="plugin-chip">{pad.connected ? '已连接' : '已断开'}</span></div>
              <div className="pad-buttons">
                {pad.buttons.map((value, index) => (
                  <span key={index} className={`pad-btn${value > 0.1 ? ' is-active' : ''}`} title={`按钮 ${index}`}>
                    {index}<small>{value > 0 ? value.toFixed(2) : ''}</small>
                  </span>
                ))}
              </div>
              <div className="pad-axes">
                {pad.axes.map((value, index) => (
                  <div key={index} className="pad-axis"><span>轴 {index}</span><div><i style={{ left: `${((Math.max(-1, Math.min(1, value)) + 1) / 2) * 100}%` }} /></div><b>{value.toFixed(2)}</b></div>
                ))}
              </div>
            </div>
          ))}
          {!pads.length && <p className="plugin-note">没有检测到手柄。连接 USB 或蓝牙手柄，按下任意键后会自动出现；部分手柄需要切换到 XInput 模式。</p>}
        </div>
      )}
    </Frame>
  );
}
