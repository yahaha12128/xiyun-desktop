import { useEffect, useMemo, useState } from 'react';
import { Frame, copyText, type PluginViewProps } from './PluginKit';
import './toolsNew.css';

interface UnitDef {
  names: string[];
  factor?: number;
  temp?: 'C' | 'F' | 'K';
}

interface UnitCategory {
  id: string;
  label: string;
  units: UnitDef[];
}

const u = (names: string, factor: number): UnitDef => ({ names: names.split('|'), factor });
const t = (temp: 'C' | 'F' | 'K', names: string): UnitDef => ({ names: names.split('|'), temp });

const CATEGORIES: UnitCategory[] = [
  {
    id: 'len',
    label: '长度',
    units: [
      u('mm|毫米', 0.001),
      u('cm|厘米|公分', 0.01),
      u('dm|分米', 0.1),
      u('m|米|公尺', 1),
      u('km|千米|公里', 1000),
      u('inch|in|英寸', 0.0254),
      u('ft|英尺', 0.3048),
      u('yd|码', 0.9144),
      u('mile|mi|英里', 1609.344),
      u('里|华里', 500),
      u('尺', 1 / 3),
      u('寸', 1 / 30),
    ],
  },
  {
    id: 'area',
    label: '面积',
    units: [
      u('cm²|cm2|平方厘米', 0.0001),
      u('m²|m2|平方米|平米', 1),
      u('km²|km2|平方千米|平方公里', 1000000),
      u('公顷|ha', 10000),
      u('亩', 2000 / 3),
      u('ft²|ft2|平方英尺', 0.09290304),
      u('in²|in2|平方英寸', 0.00064516),
      u('acre|英亩', 4046.8564224),
    ],
  },
  {
    id: 'volume',
    label: '体积',
    units: [
      u('mL|ml|毫升', 0.001),
      u('L|升', 1),
      u('cm³|cm3|立方厘米', 0.001),
      u('m³|m3|立方米', 1000),
      u('gallon|加仑(美)', 3.785411784),
      u('pint|品脱(美)', 0.473176473),
      u('fl oz|液量盎司(美)', 0.0295735295625),
    ],
  },
  {
    id: 'mass',
    label: '质量',
    units: [
      u('mg|毫克', 0.000001),
      u('g|克', 0.001),
      u('kg|千克|公斤', 1),
      u('吨|t', 1000),
      u('斤', 0.5),
      u('两', 0.05),
      u('lb|磅', 0.45359237),
      u('oz|盎司', 0.028349523125),
    ],
  },
  {
    id: 'temp',
    label: '温度',
    units: [t('C', '°C|℃|c|摄氏|摄氏度'), t('F', '°F|℉|f|华氏|华氏度'), t('K', 'K|k|开尔文')],
  },
  {
    id: 'time',
    label: '时间',
    units: [
      u('ms|毫秒', 0.001),
      u('s|秒', 1),
      u('min|分钟', 60),
      u('h|小时', 3600),
      u('d|天|日', 86400),
      u('week|周|星期', 604800),
      u('年|yr|year', 31557600),
    ],
  },
  {
    id: 'speed',
    label: '速度',
    units: [
      u('m/s|米/秒', 1),
      u('km/h|公里/小时|kmh', 1 / 3.6),
      u('mph|英里/小时', 0.44704),
      u('knot|节', 0.514444444),
      u('马赫|Mach', 340.3),
    ],
  },
  {
    id: 'data',
    label: '数据',
    units: [
      u('B|字节', 1),
      u('KB|kb', 1024),
      u('MB|mb', 1024 ** 2),
      u('GB|gb', 1024 ** 3),
      u('TB|tb', 1024 ** 4),
      u('PB|pb', 1024 ** 5),
    ],
  },
  {
    id: 'pressure',
    label: '压力',
    units: [
      u('Pa|帕', 1),
      u('kPa|千帕', 1000),
      u('MPa|兆帕', 1000000),
      u('bar|巴', 100000),
      u('atm|标准大气压', 101325),
      u('psi|磅力/平方英寸', 6894.757293168),
      u('mmHg|毫米汞柱', 133.322387415),
    ],
  },
  {
    id: 'energy',
    label: '能量',
    units: [
      u('J|焦', 1),
      u('kJ|千焦', 1000),
      u('cal|卡', 4.184),
      u('kcal|千卡|大卡', 4184),
      u('Wh|瓦时', 3600),
      u('kWh|度|千瓦时', 3600000),
      u('BTU|英热单位', 1055.05585262),
    ],
  },
];

const DEFAULT_FROM = 'cm';
const DEFAULT_TO = 'm';
const DEFAULT_PAIRS: Record<string, [string, string]> = {
  len: ['cm', 'm'],
  area: ['m²', 'cm²'],
  volume: ['L', 'mL'],
  mass: ['kg', 'g'],
  temp: ['°C', '°F'],
  time: ['h', 'min'],
  speed: ['km/h', 'm/s'],
  data: ['MB', 'GB'],
  pressure: ['kPa', 'bar'],
  energy: ['kcal', 'kJ'],
};
const PAIR_HINT: Record<string, string> = {
  cm: 'm',
  m: 'cm',
  mm: 'cm',
  km: 'm',
  inch: 'cm',
  ft: 'm',
  kg: 'g',
  g: 'kg',
  '℃': '℉',
  '°C': '°F',
  '°F': '°C',
  '℉': '℃',
  L: 'mL',
  mL: 'L',
  s: 'min',
  min: 's',
  h: 'min',
  'MB': 'GB',
  GB: 'MB',
  'm²': 'cm²',
  'm2': 'cm2',
};

function norm(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, ' ');
}

function findUnit(category: UnitCategory, typed: string): { def: UnitDef; label: string } | null {
  const key = norm(typed);
  if (!key) return null;
  for (const def of category.units) {
    for (const alias of def.names) {
      if (norm(alias) === key) return { def, label: alias };
    }
  }
  return null;
}

function toBase(value: number, def: UnitDef): number {
  if (def.temp) {
    if (def.temp === 'C') return value;
    if (def.temp === 'F') return ((value - 32) * 5) / 9;
    return value - 273.15;
  }
  return value * (def.factor ?? 1);
}

function fromBase(value: number, def: UnitDef): number {
  if (def.temp) {
    if (def.temp === 'C') return value;
    if (def.temp === 'F') return (value * 9) / 5 + 32;
    return value + 273.15;
  }
  return value / (def.factor ?? 1);
}

function fmt(value: number): string {
  if (!Number.isFinite(value)) return '—';
  if (value === 0) return '0';
  if (Math.abs(value) >= 1e12 || Math.abs(value) < 1e-9) return value.toExponential(6).replace(/\.?0+e/, 'e');
  const rounded = Number(value.toPrecision(12));
  return String(rounded);
}

/** 单位换算：两边单位都可下拉选择或手动输入，数字即时换算 */
export function UnitConvertView({ close }: PluginViewProps) {
  const [categoryId, setCategoryId] = useState('len');
  const [raw, setRaw] = useState('100');
  const [from, setFrom] = useState(DEFAULT_FROM);
  const [to, setTo] = useState(DEFAULT_TO);
  const category = CATEGORIES.find((item) => item.id === categoryId) ?? CATEGORIES[0];

  useEffect(() => {
    const pair = DEFAULT_PAIRS[categoryId];
    setFrom(pair ? pair[0] : category.units[0].names[0]);
    setTo(pair ? pair[1] : category.units[1]?.names[0] || category.units[0].names[0]);
  }, [categoryId, category]);

  const result = useMemo(() => {
    const value = Number(raw.replace(/,/g, '').trim());
    if (raw.trim() === '' || !Number.isFinite(value)) return { num: '', error: '' };
    const a = findUnit(category, from);
    const b = findUnit(category, to);
    if (!a) return { num: '', error: from.trim() ? `未找到单位：${from}` : '请选择或输入源单位' };
    if (!b) return { num: '', error: to.trim() ? `未找到单位：${to}` : '请选择或输入目标单位' };
    return { num: fmt(fromBase(toBase(value, a.def), b.def)), error: '' };
  }, [category, from, to, raw]);

  const swap = () => {
    setFrom(to);
    setTo(from);
  };

  return (
    <Frame title="单位换算" hint="两边单位都可以下拉选择或手动输入，输入数字后即时换算" onBack={close}>
      <div className="unit-cat">
        <label>
          类型
          <select value={categoryId} onChange={(event) => setCategoryId(event.target.value)}>
            {CATEGORIES.map((item) => (
              <option key={item.id} value={item.id}>{item.label}</option>
            ))}
          </select>
        </label>
      </div>
      <div className="unit-convert">
        <div className="unit-side">
          <input
            className="unit-value"
            type="text"
            inputMode="decimal"
            value={raw}
            onChange={(event) => setRaw(event.target.value)}
            aria-label="数值"
            placeholder="输入数值"
          />
          <select
            className="unit-unit unit-select"
            value={from}
            onChange={(event) => setFrom(event.target.value)}
            aria-label="源单位"
          >
            {category.units.map((def) => (
              <option key={def.names[0]} value={def.names[0]}>
                {def.names[0]}{def.names[1] ? ` · ${def.names.slice(1).join(' / ')}` : ''}
              </option>
            ))}
          </select>
        </div>
        <span className="unit-eq">=</span>
        <div className="unit-side">
          <div className="unit-result" aria-live="polite">{result.num || '—'}</div>
          <select
            className="unit-unit unit-select"
            value={to}
            onChange={(event) => setTo(event.target.value)}
            aria-label="目标单位"
          >
            {category.units.map((def) => (
              <option key={def.names[0]} value={def.names[0]}>
                {def.names[0]}{def.names[1] ? ` · ${def.names.slice(1).join(' / ')}` : ''}
              </option>
            ))}
          </select>
        </div>
        <button type="button" className="tool__btn unit-swap" onClick={swap} title="交换单位">⇄</button>
      </div>
      {result.error && <p className="plugin-error">{result.error}</p>}
      {result.num && (
        <div className="unit-footer">
          <span className="plugin-chip">{raw.trim()} {from} = {result.num} {to}</span>
          <button type="button" className="tool__btn" onClick={() => void copyText(`${result.num} ${to}`)}>
            复制结果
          </button>
        </div>
      )}
      <p className="plugin-note">当前类别共 {category.units.length} 个单位，两边下拉框都可任选；输入数字后自动换算。</p>
    </Frame>
  );
}
