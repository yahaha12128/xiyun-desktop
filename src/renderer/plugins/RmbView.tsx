import { useMemo, useState } from 'react';
import { Frame, copyText, type PluginViewProps } from './PluginKit';
import './toolsNew.css';

const DIGITS = '零壹贰叁肆伍陆柒捌玖';
const BIG_UNITS = ['', '万', '亿', '万亿'];
const POS_UNITS = ['', '拾', '佰', '仟'];

function fourToChinese(value: number): string {
  let out = '';
  let zero = false;
  for (let pos = 3; pos >= 0; pos -= 1) {
    const digit = Math.floor(value / 10 ** pos) % 10;
    if (digit === 0) {
      if (out) zero = true;
      continue;
    }
    if (zero) {
      out += '零';
      zero = false;
    }
    out += DIGITS[digit] + POS_UNITS[pos];
  }
  return out;
}

function integerToChinese(value: number): string {
  if (value === 0) return '零';
  const groups: number[] = [];
  let n = value;
  while (n > 0) {
    groups.push(n % 10000);
    n = Math.floor(n / 10000);
  }
  let out = '';
  for (let i = groups.length - 1; i >= 0; i -= 1) {
    const group = groups[i];
    if (group === 0) {
      if (out && !out.endsWith('零')) out += '零';
      continue;
    }
    if (out && (group < 1000 || groups[i + 1] === 0) && !out.endsWith('零')) out += '零';
    out += fourToChinese(group) + BIG_UNITS[i];
  }
  return out.replace(/零+$/g, '') || '零';
}

export function numberToRmb(raw: string): { text: string; error?: string } {
  const cleaned = raw.replace(/[,，\s¥￥元]/g, '').trim();
  if (!cleaned) return { text: '' };
  if (!/^-?\d+(\.\d{0,2})?$/.test(cleaned)) return { text: '', error: '请输入金额，最多两位小数' };
  const negative = cleaned.startsWith('-');
  const value = Number(cleaned.replace(/^-/, ''));
  if (!Number.isFinite(value)) return { text: '', error: '金额格式不正确' };
  if (value > 999999999999.99) return { text: '', error: '金额太大（最多 9999 亿）' };
  const yuan = Math.floor(value);
  const cents = Math.round((value - yuan) * 100);
  const jiao = Math.floor(cents / 10);
  const fen = cents % 10;
  let out = '人民币' + integerToChinese(yuan) + '元';
  if (jiao === 0 && fen === 0) out += '整';
  else {
    if (jiao > 0) out += DIGITS[jiao] + '角';
    else out += '零';
    if (fen > 0) out += DIGITS[fen] + '分';
  }
  return { text: (negative ? '负' : '') + out };
}

/** 数字转人民币大写 */
export function RmbView({ close }: PluginViewProps) {
  const [amount, setAmount] = useState('1234.56');
  const result = useMemo(() => numberToRmb(amount), [amount]);
  const examples = ['1234.56', '100', '100000.05', '888888888.88'];

  return (
    <Frame title="数字转人民币大写" onBack={close}>
      <div className="fx-card">
        <label className="pwd-row">
          <span className="pwd-row__label">金额（元）</span>
          <input
            className="unit-value"
            value={amount}
            inputMode="decimal"
            onChange={(event) => setAmount(event.target.value)}
            placeholder="例如 1234.56"
            aria-label="金额"
          />
        </label>
        <div className="rmb-result">{result.text || '—'}</div>
        <div className="plugin-toolbar">
          {result.text && <button type="button" className="tool__btn" onClick={() => void copyText(result.text)}>复制大写</button>}
          {examples.map((item) => (
            <button key={item} type="button" className="tool__btn" onClick={() => setAmount(item)}>{item}</button>
          ))}
        </div>
        {result.error && <p className="plugin-error">{result.error}</p>}
      </div>
      <p className="plugin-note">按人民币财务大写规范：元、角、分、整；支持负数和最多 9999 亿。</p>
    </Frame>
  );
}
