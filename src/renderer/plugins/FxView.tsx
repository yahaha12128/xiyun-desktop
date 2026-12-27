import { useEffect, useMemo, useState } from 'react';
import { api } from '@/bridge/api';
import type { FxRatesResult } from '@shared/ipc';
import { Frame, copyText, type PluginViewProps } from './PluginKit';
import './toolsNew.css';

const CURRENCIES: Array<[string, string]> = [
  ['CNY', '人民币'],
  ['USD', '美元'],
  ['EUR', '欧元'],
  ['JPY', '日元'],
  ['HKD', '港币'],
  ['GBP', '英镑'],
  ['KRW', '韩元'],
  ['TWD', '新台币'],
  ['SGD', '新加坡元'],
  ['AUD', '澳元'],
  ['CAD', '加元'],
  ['CHF', '瑞士法郎'],
  ['THB', '泰铢'],
  ['MYR', '马来西亚林吉特'],
  ['RUB', '卢布'],
  ['INR', '印度卢比'],
  ['AED', '阿联酋迪拉姆'],
  ['NZD', '新西兰元'],
  ['IDR', '印尼盾'],
  ['PHP', '菲律宾比索'],
  ['VND', '越南盾'],
  ['TRY', '土耳其里拉'],
  ['BRL', '巴西雷亚尔'],
  ['ZAR', '南非兰特'],
  ['SEK', '瑞典克朗'],
  ['NOK', '挪威克朗'],
  ['DKK', '丹麦克朗'],
  ['PLN', '波兰兹罗提'],
  ['MXN', '墨西哥比索'],
  ['SAR', '沙特里亚尔'],
];

function fmt(value: number): string {
  if (!Number.isFinite(value)) return '—';
  if (Math.abs(value) >= 1e12) return value.toExponential(4);
  return String(Number(value.toPrecision(10)));
}

/** 汇率换算：优先拉取实时汇率（缓存 6 小时），断网可手动输入汇率 */
export function FxView({ close }: PluginViewProps) {
  const [fx, setFx] = useState<FxRatesResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [amount, setAmount] = useState('100');
  const [from, setFrom] = useState('USD');
  const [to, setTo] = useState('CNY');
  const [manualRate, setManualRate] = useState('');

  const load = async () => {
    setLoading(true);
    try {
      setFx(await api.invoke('fx:rates'));
    } catch {
      setFx({ ok: false, base: 'USD', rates: {}, error: '获取汇率失败' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const available = useMemo(() => {
    const rates = fx?.rates ?? {};
    return CURRENCIES.filter(([code]) => code === 'USD' || typeof rates[code] === 'number');
  }, [fx]);

  const rate = useMemo(() => {
    if (fx?.ok && fx.rates) {
      const fromRate = from === 'USD' ? 1 : fx.rates[from];
      const toRate = to === 'USD' ? 1 : fx.rates[to];
      if (typeof fromRate === 'number' && typeof toRate === 'number' && fromRate > 0) return toRate / fromRate;
    }
    const manual = Number(manualRate);
    return Number.isFinite(manual) && manual > 0 ? manual : null;
  }, [fx, from, to, manualRate]);

  const numericAmount = Number(amount.replace(/,/g, ''));
  const result = rate !== null && Number.isFinite(numericAmount) ? numericAmount * rate : null;

  return (
    <Frame title="汇率换算" hint="实时汇率，断网可手动输入" onBack={close}>
      <div className="fx-card">
        <div className="fx-row">
          <input
            className="unit-value fx-amount"
            value={amount}
            inputMode="decimal"
            onChange={(event) => setAmount(event.target.value)}
            aria-label="金额"
          />
          <select className="unit-unit unit-select" value={from} onChange={(event) => setFrom(event.target.value)} aria-label="源货币">
            {available.map(([code, name]) => <option key={code} value={code}>{code} · {name}</option>)}
          </select>
        </div>
        <div className="fx-eq"><span>=</span><button type="button" className="tool__btn" onClick={() => { setFrom(to); setTo(from); }}>⇄ 交换</button></div>
        <div className="fx-row">
          <div className="unit-result fx-result">{result === null ? '—' : fmt(result)}</div>
          <select className="unit-unit unit-select" value={to} onChange={(event) => setTo(event.target.value)} aria-label="目标货币">
            {available.map(([code, name]) => <option key={code} value={code}>{code} · {name}</option>)}
          </select>
        </div>
      </div>
      <div className="plugin-toolbar">
        <button type="button" className="tool__btn" onClick={() => void load()} disabled={loading}>{loading ? '获取中…' : '刷新汇率'}</button>
        {result !== null && (
          <button type="button" className="tool__btn" onClick={() => void copyText(`${fmt(result)} ${to}`)}>复制结果</button>
        )}
        {fx?.ok && <span className="plugin-chip">1 {from} = {fmt(rate ?? 0)} {to}</span>}
      </div>
      {fx?.ok && fx.updated && (
        <p className="plugin-note">汇率更新时间：{fx.updated}{fx.cached ? '（缓存）' : ''}</p>
      )}
      {fx?.error && (
        <>
          <p className="plugin-error">实时汇率获取失败：{fx.error}。可以在下面手动输入汇率。</p>
          <div className="plugin-row">
            <span className="plugin-note">手动汇率：1 {from} =</span>
            <input className="tool__input fx-manual" value={manualRate} onChange={(event) => setManualRate(event.target.value)} placeholder="例如 7.10" />
            <span className="plugin-note">{to}</span>
          </div>
        </>
      )}
      {!fx && loading && <p className="plugin-note">正在获取实时汇率…</p>}
    </Frame>
  );
}
