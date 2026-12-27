import { useCallback, useMemo, useState } from 'react';
import { Frame, copyText, type PluginViewProps } from './PluginKit';
import './toolsNew.css';

type CalcButton = { label: string; key: string; kind?: 'op' | 'fn' | 'eq' | 'zero' };

const BUTTONS: CalcButton[] = [
  { label: 'C', key: 'C', kind: 'fn' },
  { label: '⌫', key: 'back', kind: 'fn' },
  { label: '%', key: '%', kind: 'fn' },
  { label: '÷', key: '÷', kind: 'op' },
  { label: '7', key: '7' },
  { label: '8', key: '8' },
  { label: '9', key: '9' },
  { label: '×', key: '×', kind: 'op' },
  { label: '4', key: '4' },
  { label: '5', key: '5' },
  { label: '6', key: '6' },
  { label: '−', key: '-', kind: 'op' },
  { label: '1', key: '1' },
  { label: '2', key: '2' },
  { label: '3', key: '3' },
  { label: '+', key: '+', kind: 'op' },
  { label: '±', key: '±', kind: 'fn' },
  { label: '0', key: '0' },
  { label: '.', key: '.' },
  { label: '=', key: '=', kind: 'eq' },
];

function formatNumber(value: number): string {
  if (!Number.isFinite(value)) return '错误';
  if (Math.abs(value) >= 1e12) return value.toExponential(6).replace(/\.?0+e/, 'e');
  return String(Math.round(value * 1e10) / 1e10);
}

/** 只接受按钮产生的安全表达式，使用受限字符校验后求值 */
function evaluateExpression(expr: string): number | null {
  let text = expr.trim();
  if (!text) return null;
  while (/[+\-*/×÷.]$/.test(text)) text = text.slice(0, -1);
  if (!text) return null;
  const cleaned = text
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .replace(/(\d+(?:\.\d+)?)%/g, '($1/100)');
  if (!/^[\d+\-*/().\s]+$/.test(cleaned)) return null;
  try {
    // 按钮输入受控，不含任意文本
    const result = new Function(`"use strict"; return (${cleaned});`)() as unknown;
    if (typeof result === 'number' && Number.isFinite(result)) return result;
    return null;
  } catch {
    return null;
  }
}

/** 点选式计算器：没有输入框，点按钮实时计算 */
export function CalculatorView({ close }: PluginViewProps) {
  const [expr, setExpr] = useState('');
  const [justEvaluated, setJustEvaluated] = useState(false);
  const [error, setError] = useState('');
  const [history, setHistory] = useState<string[]>([]);

  const preview = useMemo(() => {
    if (!expr) return '';
    const value = evaluateExpression(expr.replace(/[+\-*/×÷]+$/, ''));
    return value === null ? '' : formatNumber(value);
  }, [expr]);

  const press = useCallback(
    (btn: CalcButton) => {
      setError('');
      const key = btn.key;
      if (key === 'C') {
        setExpr('');
        setJustEvaluated(false);
        return;
      }
      if (key === 'back') {
        setExpr((value) => value.slice(0, -1));
        setJustEvaluated(false);
        return;
      }
      if (key === '=') {
        const value = evaluateExpression(expr);
        if (value === null) {
          setError('算式还没写完整');
          return;
        }
        const result = formatNumber(value);
        setHistory((prev) => [`${expr} = ${result}`, ...prev].slice(0, 6));
        setExpr(result);
        setJustEvaluated(true);
        return;
      }
      if (key === '±') {
        if (!expr) return;
        if (expr.startsWith('-(') && expr.endsWith(')')) setExpr(expr.slice(2, -1));
        else if (expr.startsWith('-')) setExpr(expr.slice(1));
        else setExpr(`-(${expr})`);
        setJustEvaluated(false);
        return;
      }
      if (key === '%') {
        setExpr((value) => (value && /[\d)]$/.test(value) ? value + '%' : value));
        setJustEvaluated(false);
        return;
      }
      if (btn.kind === 'op') {
        if (justEvaluated) {
          setExpr((value) => value + key);
          setJustEvaluated(false);
          return;
        }
        setExpr((value) => {
          if (!value) return key === '-' ? '-' : '';
          if (/[+\-*/×÷]$/.test(value)) return value.slice(0, -1) + (key === '-' && /[×÷]$/.test(value) ? key : key);
          return value + key;
        });
        return;
      }
      // 数字 / 小数点
      if (justEvaluated) {
        setExpr(key === '.' ? '0.' : key);
        setJustEvaluated(false);
        return;
      }
      setExpr((value) => {
        if (key === '.') {
          const lastNumber = value.split(/[+\-*/×÷()%]/).pop() ?? '';
          if (lastNumber.includes('.')) return value;
          return value === '' || /[+\-*/×÷]$/.test(value) ? value + '0.' : value + '.';
        }
        return value + key;
      });
    },
    [expr, justEvaluated],
  );

  const copyResult = () => {
    if (preview) void copyText(preview);
  };

  return (
    <Frame title="计算器" hint="点选按钮实时计算，不需要输入框" onBack={close}>
      <div className="calc">
        <div className="calc-top">
          <button type="button" className="calc-copy" onClick={copyResult} title="复制结果" disabled={!preview}>
            复制结果
          </button>
        </div>
        <div className="calc-display">
          <div className="calc-expr" aria-live="polite">{expr || '0'}</div>
          <div className="calc-preview">
            {error ? error : preview && preview !== expr ? `= ${preview}` : ' '}
          </div>
        </div>
        <div className="calc-grid">
          {BUTTONS.map((btn) => (
            <button
              key={btn.key}
              type="button"
              className={`calc-key${btn.kind ? ` calc-key--${btn.kind}` : ''}`}
              onClick={() => press(btn)}
            >
              {btn.label}
            </button>
          ))}
        </div>
        {history.length > 0 && (
          <div className="calc-history">
            <span className="calc-history__title">最近</span>
            {history.map((item, index) => (
              <button
                key={`${item}-${index}`}
                type="button"
                className="calc-history__item"
                onClick={() => {
                  setExpr(item.split(' = ').pop() || '');
                  setJustEvaluated(true);
                  setError('');
                }}
              >
                {item}
              </button>
            ))}
          </div>
        )}
      </div>
    </Frame>
  );
}
