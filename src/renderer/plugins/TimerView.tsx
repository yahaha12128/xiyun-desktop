import { useEffect, useRef, useState } from 'react';
import { Frame, copyText, type PluginViewProps } from './PluginKit';
import './toolsNew.css';

function fmtClock(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return h > 0 ? `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function fmtStopwatch(ms: number): string {
  const centis = Math.floor((ms % 1000) / 10);
  const total = Math.floor(ms / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return `${h > 0 ? String(h).padStart(2, '0') + ':' : ''}${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(centis).padStart(2, '0')}`;
}

export function TimerView({ close }: PluginViewProps) {
  const [tab, setTab] = useState<'timer' | 'stopwatch'>('timer');
  const [minutes, setMinutes] = useState(5);
  const [seconds, setSeconds] = useState(0);
  const [remaining, setRemaining] = useState(5 * 60000);
  const [timerRunning, setTimerRunning] = useState(false);
  const [finished, setFinished] = useState(false);
  const timerEndRef = useRef(0);
  const timerRafRef = useRef(0);

  const [elapsed, setElapsed] = useState(0);
  const [swRunning, setSwRunning] = useState(false);
  const [laps, setLaps] = useState<number[]>([]);
  const swStartRef = useRef(0);
  const swBaseRef = useRef(0);
  const swRafRef = useRef(0);

  const totalMs = Math.max(0, (Number(minutes) || 0) * 60000 + (Number(seconds) || 0) * 1000);

  useEffect(() => {
    if (!timerRunning) return undefined;
    let raf = 0;
    const tick = () => {
      const left = Math.max(0, timerEndRef.current - Date.now());
      setRemaining(left);
      if (left <= 0) {
        setTimerRunning(false);
        setFinished(true);
        return;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    timerRafRef.current = raf;
    return () => cancelAnimationFrame(raf);
  }, [timerRunning]);

  useEffect(() => {
    if (!swRunning) return undefined;
    let raf = 0;
    const tick = () => {
      setElapsed(swBaseRef.current + (performance.now() - swStartRef.current));
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    swRafRef.current = raf;
    return () => cancelAnimationFrame(raf);
  }, [swRunning]);

  useEffect(() => () => {
    cancelAnimationFrame(timerRafRef.current);
    cancelAnimationFrame(swRafRef.current);
  }, []);

  const startTimer = () => {
    if (timerRunning) return;
    const duration = remaining > 0 ? remaining : totalMs;
    if (duration <= 0) return;
    setFinished(false);
    setRemaining(duration);
    timerEndRef.current = Date.now() + duration;
    setTimerRunning(true);
  };
  const pauseTimer = () => {
    if (!timerRunning) return;
    const left = Math.max(0, timerEndRef.current - Date.now());
    setTimerRunning(false);
    setRemaining(left);
  };
  const resetTimer = () => {
    setTimerRunning(false);
    setFinished(false);
    setRemaining(totalMs);
  };
  const applyPreset = (mins: number, secs = 0) => {
    setTimerRunning(false);
    setFinished(false);
    setMinutes(mins);
    setSeconds(secs);
    setRemaining((mins * 60 + secs) * 1000);
  };

  const startSw = () => {
    if (swRunning) return;
    swStartRef.current = performance.now();
    setSwRunning(true);
  };
  const pauseSw = () => {
    if (!swRunning) return;
    swBaseRef.current += performance.now() - swStartRef.current;
    setSwRunning(false);
  };
  const resetSw = () => {
    setSwRunning(false);
    swBaseRef.current = 0;
    setElapsed(0);
    setLaps([]);
  };
  const lap = () => {
    if (!swRunning) return;
    const now = swBaseRef.current + (performance.now() - swStartRef.current);
    setLaps((prev) => [now, ...prev]);
  };

  return (
    <Frame title="计时器及秒表" onBack={close}>
      <div className="plugin-toolbar">
        <button type="button" className={`tool__btn${tab === 'timer' ? ' is-active' : ''}`} onClick={() => setTab('timer')}>计时器</button>
        <button type="button" className={`tool__btn${tab === 'stopwatch' ? ' is-active' : ''}`} onClick={() => setTab('stopwatch')}>秒表</button>
      </div>
      {tab === 'timer' ? (
        <div className="timer-card">
          <div className={`timer-display${finished ? ' is-finished' : ''}`}>{fmtClock(remaining)}</div>
          {finished && <div className="timer-finished">时间到</div>}
          <div className="timer-inputs">
            <label>分 <input type="number" min={0} max={999} value={minutes} disabled={timerRunning} onChange={(e) => { const v = Math.max(0, Math.min(999, Number(e.target.value) || 0)); setMinutes(v); if (!timerRunning) { setFinished(false); setRemaining(v * 60000 + (Number(seconds) || 0) * 1000); } }} /></label>
            <label>秒 <input type="number" min={0} max={59} value={seconds} disabled={timerRunning} onChange={(e) => { const v = Math.max(0, Math.min(59, Number(e.target.value) || 0)); setSeconds(v); if (!timerRunning) { setFinished(false); setRemaining((Number(minutes) || 0) * 60000 + v * 1000); } }} /></label>
          </div>
          <div className="plugin-toolbar timer-presets">
            {[1, 3, 5, 10, 15, 25].map((mins) => <button key={mins} type="button" className="tool__btn" onClick={() => applyPreset(mins)}>{mins} 分钟</button>)}
          </div>
          <div className="plugin-toolbar">
            <button type="button" className="tool__btn btn--primary" onClick={startTimer} disabled={timerRunning || totalMs <= 0}>开始</button>
            <button type="button" className="tool__btn" onClick={pauseTimer} disabled={!timerRunning}>暂停</button>
            <button type="button" className="tool__btn" onClick={resetTimer}>重置</button>
            <button type="button" className="tool__btn" onClick={() => void copyText(fmtClock(remaining))}>复制剩余时间</button>
          </div>
          <p className="plugin-note">默认不发出声音，结束时显示「时间到」。</p>
        </div>
      ) : (
        <div className="timer-card">
          <div className="timer-display stopwatch-display">{fmtStopwatch(elapsed)}</div>
          <div className="plugin-toolbar">
            {!swRunning ? (
              <button type="button" className="tool__btn btn--primary" onClick={startSw}>{elapsed > 0 ? '继续' : '开始'}</button>
            ) : (
              <button type="button" className="tool__btn" onClick={pauseSw}>暂停</button>
            )}
            <button type="button" className="tool__btn" onClick={lap} disabled={!swRunning}>计次</button>
            <button type="button" className="tool__btn" onClick={resetSw}>归零</button>
            <button type="button" className="tool__btn" onClick={() => void copyText(fmtStopwatch(elapsed))}>复制</button>
          </div>
          {laps.length > 0 && (
            <div className="sw-laps scroll-thin">
              {laps.map((item, index) => (
                <div key={`${item}-${index}`} className="sw-lap">
                  <span>第 {laps.length - index} 次</span>
                  <b>{fmtStopwatch(item)}</b>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </Frame>
  );
}
