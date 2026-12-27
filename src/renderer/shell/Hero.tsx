import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { api } from '@/bridge/api';
import { useData } from '@/bridge/data';
import { workdayState } from '@/core/home/workday';
import { useSettingsStore } from '@/core/settings/store';
import { toast } from '@/ui/toast';
import './hero.css';

const WEEKDAYS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
const QUICK_CITIES = ['北京', '上海', '广州', '深圳', '杭州', '成都', '武汉', '西安'];

/** 预报行的日期标签：今天 / 明天 / 周X */
function forecastDayLabel(date: string): string {
  const target = new Date(`${date}T00:00:00`);
  const today = new Date();
  const startOfToday = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
  const diff = Math.round((target.getTime() - startOfToday) / 86_400_000);
  if (diff === 0) return '今天';
  if (diff === 1) return '明天';
  return WEEKDAYS[target.getDay()] ?? date;
}

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

function WeatherGlyph({ code }: { code: number }) {
  if (code >= 51) {
    return (
      <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden="true">
        <path
          d="M4.4 9.4a3 3 0 0 1 .5-5.9 3.9 3.9 0 0 1 7.3 1.2 2.5 2.5 0 0 1-.3 4.7H4.4z"
          stroke="currentColor"
          strokeWidth="1.25"
          strokeLinejoin="round"
        />
        <path d="M5.6 11.6l-.5 1.8M8.2 11.6l-.5 1.8M10.8 11.6l-.5 1.8" stroke="currentColor" strokeWidth="1.25" strokeLinecap="round" />
      </svg>
    );
  }
  if (code >= 2) {
    return (
      <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden="true">
        <path
          d="M4.4 10.4a3 3 0 0 1 .5-5.9 3.9 3.9 0 0 1 7.3 1.2 2.5 2.5 0 0 1-.3 4.7H4.4z"
          stroke="currentColor"
          strokeWidth="1.25"
          strokeLinejoin="round"
        />
      </svg>
    );
  }
  return (
    <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <circle cx="8" cy="8" r="3.1" fill="#ffd27a" />
      <path
        d="M8 1.2v1.5M8 13.3v1.5M1.2 8h1.5M13.3 8h1.5M3.2 3.2l1 1M11.8 11.8l1 1M12.8 3.2l-1 1M4.2 11.8l-1 1"
        stroke="#ffd27a"
        strokeWidth="1.3"
        strokeLinecap="round"
      />
    </svg>
  );
}

/**
 * 「此刻」：时间、日期、天气、工作时段进度，直接压在壁纸上（不做成卡片）。
 * 面板菜单按钮由 Desktop 固定悬浮在右上角，滚动时也不会消失。
 */
export function Hero() {
  const { weather } = useData();
  const workStart = useSettingsStore((s) => s.workStart);
  const workLunchStart = useSettingsStore((s) => s.workLunchStart);
  const workLunchEnd = useSettingsStore((s) => s.workLunchEnd);
  const workEnd = useSettingsStore((s) => s.workEnd);
  const [now, setNow] = useState(() => new Date());
  const [weatherOpen, setWeatherOpen] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [cityBusy, setCityBusy] = useState<string | null>(null);
  const currentCity = useSettingsStore((s) => s.weatherCity);
  const hydratePrefs = useSettingsStore((s) => s.hydratePrefs);

  const switchCity = (city: string) => {
    if (cityBusy) return;
    const next = city === '北京' ? '' : city;
    setCityBusy(city);
    void api
      .invoke('weather:set-city', next)
      .then((data) => {
        if (!data) {
          toast(`没找到「${city}」的天气`, { tone: 'error' });
          return;
        }
        hydratePrefs({ weatherCity: next });
      })
      .catch(() => toast('切换城市失败：无法与主进程通信', { tone: 'error' }))
      .finally(() => setCityBusy(null));
  };

  const locateCity = () => {
    if (cityBusy) return;
    setCityBusy('auto');
    void api
      .invoke('weather:locate')
      .then((data) => {
        if (!data) {
          toast('定位失败，请手动选择城市', { tone: 'error' });
          return;
        }
        hydratePrefs({ weatherCity: data.city === '北京' ? '' : data.city });
        toast(`已定位到 ${data.city}`, { tone: 'success' });
      })
      .catch(() => toast('定位失败：无法与主进程通信', { tone: 'error' }))
      .finally(() => setCityBusy(null));
  };

  useEffect(() => {
    const tick = () => setNow(new Date());
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!weatherOpen) return undefined;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        setWeatherOpen(false);
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [weatherOpen]);

  const refreshWeather = () => {
    if (refreshing || api.kind !== 'electron') return;
    setRefreshing(true);
    void api
      .invoke('weather:refresh')
      .then((data) => {
        if (!data) toast('天气刷新失败，请检查网络', { tone: 'error' });
      })
      .catch(() => toast('天气刷新失败：无法与主进程通信', { tone: 'error' }))
      .finally(() => setRefreshing(false));
  };

  const work = workdayState(now, {
    start: workStart,
    lunchStart: workLunchStart,
    lunchEnd: workLunchEnd,
    end: workEnd,
  });
  const [am, pm] = work.segments;

  return (
    <>
    <header className="hero">
      <div className="hero__time" data-hero-time>
        {pad(now.getHours())}:{pad(now.getMinutes())}
      </div>

      <div className="hero__meta">
        <span className="hero__date">
          {WEEKDAYS[now.getDay()]} · {now.getMonth() + 1}月{now.getDate()}日
        </span>
        {weather && (
          <>
            <i className="hero__sep" aria-hidden="true" />
            <button
              type="button"
              className="hero__weather"
              title={`${weather.city} · ${weather.text} · 点击查看预报`}
              aria-haspopup="dialog"
              onClick={() => setWeatherOpen(true)}
            >
              <WeatherGlyph code={weather.code} />
              {weather.city} {weather.text} {weather.temp}°
            </button>
          </>
        )}
      </div>

      <div className="hero__work" data-phase={work.phase}>
        <div className="hero__work-row">
          <span>{work.label}</span>
          {work.phase === 'working' && <b>{work.pct}%</b>}
        </div>
        {work.bar && (
          <>
            <div
              className="hero__rail"
              role="img"
              aria-label={`工作时段 ${work.rangeLabel}，全天已完成 ${work.pct}%`}
            >
              <span className="hero__seg" style={{ width: `${am.width * 100}%` }}>
                <i style={{ width: `${am.fill * 100}%` }} />
              </span>
              <span className="hero__lunch" style={{ width: `${work.lunchWidth * 100}%` }} />
              <span className="hero__seg" style={{ width: `${pm.width * 100}%` }}>
                <i style={{ width: `${pm.fill * 100}%` }} />
              </span>
            </div>
            <div className="hero__times" aria-hidden="true">
              <span>{work.schedule.start}</span>
              <span>
                {work.schedule.lunchStart}–{work.schedule.lunchEnd}
              </span>
              <span>{work.schedule.end}</span>
            </div>
          </>
        )}
      </div>
    </header>
    {weatherOpen &&
      weather &&
      createPortal(
        <div
          className="weather-backdrop"
          data-modal
          data-interactive
          onPointerDown={(event) => {
            if (event.target === event.currentTarget) setWeatherOpen(false);
          }}
        >
          <div className="weather-pop" role="dialog" aria-label="天气预报">
            <header className="weather-pop__head">
              <div>
                <div className="weather-pop__city">{weather.city}</div>
                <div className="weather-pop__now">
                  <WeatherGlyph code={weather.code} />
                  <span>
                    {weather.text} {weather.temp}°
                  </span>
                </div>
              </div>
              <button
                type="button"
                className="weather-pop__refresh"
                onClick={refreshWeather}
                disabled={refreshing}
                title="刷新天气"
              >
                {refreshing ? '刷新中…' : '刷新'}
              </button>
              <button
                type="button"
                className="weather-pop__close"
                aria-label="关闭天气预报"
                title="关闭 (Esc)"
                onClick={() => setWeatherOpen(false)}
              >
                ×
              </button>
            </header>
            {weather.forecast && weather.forecast.length > 0 ? (
              <ul className="weather-pop__list">
                {weather.forecast.slice(0, 4).map((day) => (
                  <li key={day.date} className="weather-pop__day">
                    <span className="weather-pop__date">{forecastDayLabel(day.date)}</span>
                    <span className="weather-pop__text">{day.text}</span>
                    <span className="weather-pop__range">
                      {day.low}° / {day.high}°
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="weather-pop__empty">还没有多日预报，点「刷新」联网获取</p>
            )}
            {(() => {
              const first = weather.forecast?.[0];
              const details = [
                weather.aqi != null ? `空气质量 AQI ${weather.aqi}` : '',
                first?.sunrise ? `日出 ${first.sunrise}` : '',
                first?.sunset ? `日落 ${first.sunset}` : '',
                first?.precip != null ? `降水 ${Math.round(first.precip)}%` : '',
              ].filter(Boolean);
              return details.length > 0 ? (
                <div className="weather-pop__details">
                  {details.map((text) => (
                    <span key={text}>{text}</span>
                  ))}
                </div>
              ) : null;
            })()}
            <div className="weather-pop__cities">
              <button
                type="button"
                className={`weather-pop__city${cityBusy === 'auto' ? ' is-busy' : ''}`}
                disabled={!!cityBusy}
                onClick={locateCity}
              >
                {cityBusy === 'auto' ? '定位中…' : '自动定位'}
              </button>
              {QUICK_CITIES.map((city) => {
                const active = (currentCity || '北京') === city || (city === '北京' && currentCity === '');
                return (
                  <button
                    key={city}
                    type="button"
                    className={`weather-pop__city${active ? ' is-active' : ''}`}
                    disabled={!!cityBusy}
                    onClick={() => switchCity(city)}
                  >
                    {city}
                  </button>
                );
              })}
            </div>
            <footer className="weather-pop__foot">
              更新于 {new Date(weather.updatedAt).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })}
            </footer>
          </div>
        </div>,
        document.querySelector('.panel') ?? document.body,
      )}
    </>
  );
}
