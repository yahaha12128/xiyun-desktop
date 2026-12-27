import { useMemo, useState } from 'react';
import { Frame, type PluginViewProps } from './PluginKit';
import './toolsNew.css';

const ZODIAC = ['鼠', '牛', '虎', '兔', '龙', '蛇', '马', '羊', '猴', '鸡', '狗', '猪'];

function constellation(month: number, day: number): string {
  const edges: Array<[number, number, string]> = [[1, 20, '摩羯座'], [2, 19, '水瓶座'], [3, 21, '双鱼座'], [4, 20, '白羊座'], [5, 21, '金牛座'], [6, 22, '双子座'], [7, 23, '巨蟹座'], [8, 23, '狮子座'], [9, 23, '处女座'], [10, 24, '天秤座'], [11, 23, '天蝎座'], [12, 22, '射手座'], [12, 32, '摩羯座']];
  for (const [m, d, name] of edges) {
    if (month < m || (month === m && day <= d)) return name;
  }
  return '摩羯座';
}

function parseDate(value: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!m) return null;
  const date = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  if (Number.isNaN(date.getTime())) return null;
  return date;
}

function formatDate(date: Date): string {
  return `${date.getFullYear()}年${date.getMonth() + 1}月${date.getDate()}日`;
}

/** 年龄计算器：周岁、月日、总天数、下次生日、生肖、星座 */
export function AgeView({ close }: PluginViewProps) {
  const [birth, setBirth] = useState('');
  const result = useMemo(() => {
    const dob = parseDate(birth);
    if (!dob) return { error: birth ? '请输入有效日期' : '' };
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    if (dob > today) return { error: '出生日期不能晚于今天' };
    if (dob.getFullYear() < 1900) return { error: '请选择 1900 年之后的日期' };
    let years = today.getFullYear() - dob.getFullYear();
    let months = today.getMonth() - dob.getMonth();
    let days = today.getDate() - dob.getDate();
    if (days < 0) {
      months -= 1;
      const prevMonthDays = new Date(today.getFullYear(), today.getMonth(), 0).getDate();
      days += prevMonthDays;
    }
    if (months < 0) {
      years -= 1;
      months += 12;
    }
    const totalDays = Math.floor((today.getTime() - dob.getTime()) / 86400000);
    let next = new Date(today.getFullYear(), dob.getMonth(), dob.getDate());
    if (next < today) next = new Date(today.getFullYear() + 1, dob.getMonth(), dob.getDate());
    const nextDays = Math.round((next.getTime() - today.getTime()) / 86400000);
    return {
      error: '',
      years,
      months,
      days,
      totalDays,
      totalWeeks: Math.floor(totalDays / 7),
      nextBirthday: formatDate(next),
      nextWeekday: ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'][next.getDay()],
      nextDays,
      zodiac: ZODIAC[((dob.getFullYear() - 4) % 12 + 12) % 12],
      sign: constellation(dob.getMonth() + 1, dob.getDate()),
      born: formatDate(dob),
    };
  }, [birth]);

  return (
    <Frame title="年龄计算器" onBack={close}>
      <div className="fx-card">
        <label className="pwd-row">
          <span className="pwd-row__label">出生日期</span>
          <input className="unit-value age-date" type="date" value={birth} max={new Date().toISOString().slice(0, 10)} onChange={(event) => setBirth(event.target.value)} aria-label="出生日期" />
        </label>
        {result.error && <p className="plugin-error">{result.error}</p>}
        {!birth && <p className="plugin-note">选择出生日期后，自动计算周岁、已过天数、下次生日、生肖和星座。</p>}
        {birth && !result.error && (
          <>
            <div className="age-main">
              <div><b>{result.years}</b><span>周岁</span></div>
              <div><b>{result.months}</b><span>个月</span></div>
              <div><b>{result.days}</b><span>天</span></div>
            </div>
            <div className="age-grid">
              <div><span>出生日期</span><b>{result.born}</b></div>
              <div><span>已过天数</span><b>{result.totalDays} 天（约 {result.totalWeeks} 周）</b></div>
              <div><span>下次生日</span><b>{result.nextBirthday}（{result.nextWeekday}）</b></div>
              <div><span>距离下次生日</span><b>{result.nextDays} 天</b></div>
              <div><span>生肖（按公历年份）</span><b>{result.zodiac}</b></div>
              <div><span>星座</span><b>{result.sign}</b></div>
            </div>
          </>
        )}
      </div>
      <p className="plugin-note">按公历生日计算；生肖按公历年份估算，春节前后的精确生肖请以农历为准。</p>
    </Frame>
  );
}
