import type { WeatherData } from '../../src/shared/ipc';

export const WEATHER_CITY = '北京';
const DEFAULT_LAT = 39.9042;
const DEFAULT_LON = 116.4074;
const REFRESH_MS = 60 * 60 * 1000;

const WMO_TEXT: Record<number, string> = {
  0: '晴',
  1: '晴间多云',
  2: '多云',
  3: '阴',
  45: '雾',
  48: '雾凇',
  51: '毛毛雨',
  53: '毛毛雨',
  55: '毛毛雨',
  61: '小雨',
  63: '中雨',
  65: '大雨',
  71: '小雪',
  73: '中雪',
  75: '大雪',
  80: '阵雨',
  81: '阵雨',
  82: '强阵雨',
  95: '雷阵雨',
  96: '雷阵雨',
  99: '雷暴',
};

interface Place {
  city: string;
  lat: number;
  lon: number;
}

let cached: WeatherData | null = null;
/** 用户设置的城市名（空 = 默认北京） */
let cityQuery = '';
/** 已解析出来的城市坐标，按城市名缓存 */
const places = new Map<string, Place>();

export function getWeather(): WeatherData | null {
  return cached;
}

export function getWeatherCity(): string {
  return cityQuery;
}

/**
 * 设置天气城市。不立刻清空旧缓存：新城市的天气取回后自然覆盖，
 * 取不到时界面还能保留上一次的天气，不会突然空白。
 */
export function setWeatherCity(city: string): void {
  cityQuery = city.trim().slice(0, 24);
}

interface GeocodeResult {
  results?: Array<{ name?: string; latitude?: number; longitude?: number }>;
}

async function geocode(name: string): Promise<Place | null> {
  const hit = places.get(name);
  if (hit) return hit;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 7000);
    const url =
      'https://geocoding-api.open-meteo.com/v1/search?name=' +
      encodeURIComponent(name) +
      '&count=1&language=zh&format=json';
    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) return null;
    const json = (await res.json()) as GeocodeResult;
    const first = json.results?.[0];
    if (!first || typeof first.latitude !== 'number' || typeof first.longitude !== 'number') {
      return null;
    }
    // Open-Meteo 中文结果名里有时带「市/县」后缀，保留原样更贴近用户输入
    const place: Place = {
      city: (first.name ?? name).trim(),
      lat: first.latitude,
      lon: first.longitude,
    };
    places.set(name, place);
    return place;
  } catch {
    return null;
  }
}

export async function fetchWeather(query: string = cityQuery): Promise<WeatherData | null> {
  const wanted = query.trim().slice(0, 24);
  let place: Place = { city: WEATHER_CITY, lat: DEFAULT_LAT, lon: DEFAULT_LON };
  if (wanted) {
    const found = await geocode(wanted);
    // 找不到这个城市：返回 null 让调用方保留原城市设置与旧天气，不清空界面
    if (!found) return null;
    place = found;
  }
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    const url =
      `https://api.open-meteo.com/v1/forecast?latitude=${place.lat}&longitude=${place.lon}` +
      '&current=temperature_2m,weather_code' +
      '&daily=temperature_2m_max,temperature_2m_min,weather_code,sunrise,sunset,precipitation_probability_max' +
      '&timezone=auto&forecast_days=4';
    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) return cached;
    const json = (await res.json()) as {
      current?: { temperature_2m?: number; weather_code?: number };
      daily?: {
        time?: string[];
        temperature_2m_max?: number[];
        temperature_2m_min?: number[];
        weather_code?: number[];
        sunrise?: string[];
        sunset?: string[];
        precipitation_probability_max?: number[];
      };
    };
    const code = json.current?.weather_code ?? 0;
    const dates = json.daily?.time ?? [];
    const clock = (value: unknown) =>
      typeof value === 'string' && value.length >= 16 ? value.slice(11, 16) : undefined;
    const forecast = dates.map((date, index) => {
      const dayCode = json.daily?.weather_code?.[index] ?? code;
      return {
        date,
        code: dayCode,
        text: WMO_TEXT[dayCode] ?? '多云',
        high: Math.round(json.daily?.temperature_2m_max?.[index] ?? 0),
        low: Math.round(json.daily?.temperature_2m_min?.[index] ?? 0),
        sunrise: clock(json.daily?.sunrise?.[index]),
        sunset: clock(json.daily?.sunset?.[index]),
        precip: json.daily?.precipitation_probability_max?.[index],
      };
    });
    // 空气质量单独取（失败不影响天气显示）
    let aqi: number | null = null;
    try {
      const airController = new AbortController();
      const airTimer = setTimeout(() => airController.abort(), 4000);
      const airRes = await fetch(
        `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${place.lat}&longitude=${place.lon}&current=us_aqi&timezone=auto`,
        { signal: airController.signal },
      );
      clearTimeout(airTimer);
      if (airRes.ok) {
        const air = (await airRes.json()) as { current?: { us_aqi?: number } };
        if (typeof air.current?.us_aqi === 'number' && Number.isFinite(air.current.us_aqi)) {
          aqi = Math.round(air.current.us_aqi);
        }
      }
    } catch {
      aqi = null;
    }
    cached = {
      city: place.city,
      temp: Math.round(json.current?.temperature_2m ?? 0),
      code,
      text: WMO_TEXT[code] ?? '多云',
      high: forecast[0]?.high ?? Math.round(json.daily?.temperature_2m_max?.[0] ?? 0),
      low: forecast[0]?.low ?? Math.round(json.daily?.temperature_2m_min?.[0] ?? 0),
      updatedAt: Date.now(),
      forecast,
      aqi,
    };
    return cached;
  } catch {
    return cached;
  }
}

/** 用 IP 粗略定位城市名（失败返回空串）；仅用于「自动定位」按钮 */
export async function locateCity(): Promise<string> {
  const endpoints: Array<{ url: string; pick: (json: Record<string, unknown>) => unknown }> = [
    {
      url: 'https://ipwho.is/',
      pick: (json) => (json.success === false ? '' : json.city),
    },
    {
      url: 'https://ipapi.co/json/',
      pick: (json) => json.city,
    },
  ];
  for (const endpoint of endpoints) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 4500);
      const res = await fetch(endpoint.url, { signal: controller.signal });
      clearTimeout(timer);
      if (!res.ok) continue;
      const json = (await res.json()) as Record<string, unknown>;
      const city = endpoint.pick(json);
      if (typeof city === 'string' && city.trim()) return city.trim().slice(0, 24);
    } catch {
      /* 尝试下一个接口 */
    }
  }
  return '';
}

export { REFRESH_MS as WEATHER_REFRESH_MS };
