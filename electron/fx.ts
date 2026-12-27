import { app, ipcMain } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import type { FxRatesResult } from '../src/shared/ipc';

const CACHE_MS = 6 * 60 * 60 * 1000;

function cacheFile(): string {
  return path.join(app.getPath('userData'), 'fx-rates.json');
}

function readCache(): FxRatesResult | null {
  try {
    const raw = JSON.parse(fs.readFileSync(cacheFile(), 'utf8')) as { fetchedAt?: number; updated?: string; rates?: Record<string, number> };
    if (!raw.rates || typeof raw.rates !== 'object') return null;
    return { ok: true, base: 'USD', rates: raw.rates, updated: raw.updated, cached: true };
  } catch {
    return null;
  }
}

function writeCache(result: FxRatesResult): void {
  try {
    fs.mkdirSync(path.dirname(cacheFile()), { recursive: true });
    fs.writeFileSync(cacheFile(), JSON.stringify({ fetchedAt: Date.now(), updated: result.updated, rates: result.rates }), 'utf8');
  } catch {
    /* ignore */
  }
}

/** 汇率：exchangerate-api 免费接口（无需 key），6 小时缓存；断网时回退旧缓存 */
async function fetchRates(): Promise<FxRatesResult> {
  const cached = readCache();
  if (cached) {
    try {
      const raw = JSON.parse(fs.readFileSync(cacheFile(), 'utf8')) as { fetchedAt?: number };
      if (raw.fetchedAt && Date.now() - raw.fetchedAt < CACHE_MS) return cached;
    } catch {
      /* ignore */
    }
  }
  try {
    const response = await fetch('https://open.er-api.com/v6/latest/USD', { signal: AbortSignal.timeout(10000) });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data = (await response.json()) as { result?: string; base_code?: string; rates?: Record<string, number>; time_last_update_utc?: string };
    if (data.result !== 'success' || !data.rates || typeof data.rates !== 'object') throw new Error('汇率数据无效');
    const result: FxRatesResult = {
      ok: true,
      base: data.base_code || 'USD',
      rates: data.rates,
      updated: data.time_last_update_utc || new Date().toISOString(),
      cached: false,
    };
    writeCache(result);
    return result;
  } catch (err) {
    if (cached) return cached;
    return { ok: false, base: 'USD', rates: {}, error: err instanceof Error ? err.message : '网络不可用' };
  }
}

export function registerFxIpc(): void {
  ipcMain.handle('fx:rates', () => fetchRates());
}
