import { useMemo, useState } from 'react';
import { Frame, type PluginViewProps } from './PluginKit';
import './toolsNew.css';

const SIGNS = ['白羊座', '金牛座', '双子座', '巨蟹座', '狮子座', '处女座', '天秤座', '天蝎座', '射手座', '摩羯座', '水瓶座', '双鱼座'];
const COLORS = ['珊瑚红', '薄荷绿', '浅金', '雾蓝', '奶白', '紫色', '橙色', '樱花粉', '墨绿', '银灰', '天蓝', '暖黄'];
const DIRECTIONS = ['东方', '东南', '南方', '西南', '西方', '西北', '北方', '东北'];
const MATCH = ['双子座', '摩羯座', '水瓶座', '天蝎座', '白羊座', '金牛座', '射手座', '巨蟹座', '狮子座', '处女座', '天秤座', '双鱼座'];

function constellation(month: number, day: number): string {
  const edges: Array<[number, number, string]> = [[1, 20, '摩羯座'], [2, 19, '水瓶座'], [3, 21, '双鱼座'], [4, 20, '白羊座'], [5, 21, '金牛座'], [6, 22, '双子座'], [7, 23, '巨蟹座'], [8, 23, '狮子座'], [9, 23, '处女座'], [10, 24, '天秤座'], [11, 23, '天蝎座'], [12, 22, '射手座'], [12, 32, '摩羯座']];
  for (const [m, d, name] of edges) if (month < m || (month === m && day <= d)) return name;
  return '摩羯座';
}

function hashSeed(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function rng(seed: number): () => number {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 星座运势测算（按日期+星座生成的每日娱乐运势，不联网） */
export function HoroscopeView({ close }: PluginViewProps) {
  const today = new Date();
  const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  const [birthday, setBirthday] = useState('');
  const [sign, setSign] = useState(() => constellation(today.getMonth() + 1, today.getDate()));

  const fortune = useMemo(() => {
    const rand = rng(hashSeed(`${sign}-${todayStr}`));
    const pick = <T,>(list: T[]): T => list[Math.floor(rand() * list.length)];
    const stars = () => 2 + Math.floor(rand() * 4);
    const overall = stars();
    const love = stars();
    const work = stars();
    const money = stars();
    const openings = ['今天的节奏适合先整理再出发', '今天的灵感来得比平时快', '今天的运气藏在细节里', '今天适合主动一点', '今天不适合把话憋在心里'];
    const advice = ['把最重要的一件事放在上午做，下午会顺很多。', '遇到小插曲先别急，换个顺序处理反而更快。', '适合见人、聊天或把拖着的事收尾。', '少刷一会儿屏，把注意力留给真正要紧的事。', '可以给自己留一点空白，效率反而更高。'];
    return { overall, love, work, money, color: pick(COLORS), number: 1 + Math.floor(rand() * 9), direction: pick(DIRECTIONS), match: pick(MATCH), opening: pick(openings), advice: pick(advice) };
  }, [sign, todayStr]);

  const starText = (n: number) => '★'.repeat(n) + '☆'.repeat(5 - n);

  return (
    <Frame title="星座运势测算" onBack={close}>
      <div className="fx-card">
        <div className="pwd-row">
          <label className="age-field">出生日期（可选，自动识别星座）
            <input
              className="tool__input"
              type="date"
              value={birthday}
              max={todayStr}
              onChange={(event) => {
                setBirthday(event.target.value);
                const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(event.target.value);
                if (m) setSign(constellation(Number(m[2]), Number(m[3])));
              }}
            />
          </label>
          <label className="age-field">星座
            <select className="unit-unit unit-select" value={sign} onChange={(event) => setSign(event.target.value)}>
              {SIGNS.map((item) => <option key={item} value={item}>{item}</option>)}
            </select>
          </label>
        </div>
        <div className="horo-date">{todayStr} · {sign}</div>
        <div className="horo-grid">
          <div><span>综合</span><b>{starText(fortune.overall)}</b></div>
          <div><span>爱情</span><b>{starText(fortune.love)}</b></div>
          <div><span>事业</span><b>{starText(fortune.work)}</b></div>
          <div><span>财运</span><b>{starText(fortune.money)}</b></div>
        </div>
        <div className="horo-lucky">
          <span>幸运色：{fortune.color}</span>
          <span>幸运数字：{fortune.number}</span>
          <span>幸运方位：{fortune.direction}</span>
          <span>速配星座：{fortune.match}</span>
        </div>
        <p className="horo-text">{fortune.opening}。{fortune.advice}</p>
      </div>
      <p className="plugin-note">按当天日期和星座生成的随机内容，仅供娱乐，不代表真实预测。</p>
    </Frame>
  );
}
