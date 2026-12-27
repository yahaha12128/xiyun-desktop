import type { SystemMediaState } from '../src/shared/ipc';
import { mediaArtScript, mediaInfoScript, mediaSeekScript } from '../src/shared/system';
import { runPersistentPowerShell } from './psWorker';

const TEST_MODE = process.env.FUDAO_TEST_MODE === '1';
/** 同一时刻只跑一个查询；短缓存避免音乐卡按钮连点或反复刷新时重复起 PowerShell */
const CACHE_MS = 2500;

let cached: { at: number; state: SystemMediaState } | null = null;
let inFlight: Promise<SystemMediaState> | null = null;

function empty(ok: boolean): SystemMediaState {
  return {
    ok,
    hasSession: false,
    title: '',
    artist: '',
    album: '',
    app: '',
    playing: false,
    positionSec: 0,
    durationSec: 0,
  };
}

function parse(stdout: string | null): SystemMediaState {
  if (!stdout) return empty(false);
  const line = stdout
    .split(/\r?\n/)
    .map((item) => item.trim())
    .filter((item) => item.startsWith('{'))
    .pop();
  if (!line) return empty(false);
  try {
    const raw = JSON.parse(line) as {
      ok?: unknown;
      hasSession?: unknown;
      title?: unknown;
      artist?: unknown;
      album?: unknown;
      app?: unknown;
      status?: unknown;
      positionSec?: unknown;
      durationSec?: unknown;
    };
    if (raw.ok !== true) return empty(false);
    if (raw.hasSession !== true) return empty(true);
    const text = (value: unknown) => (typeof value === 'string' ? value.slice(0, 160) : '');
    return {
      ok: true,
      hasSession: true,
      title: text(raw.title),
      artist: text(raw.artist),
      album: text(raw.album),
      app: text(raw.app),
      playing: text(raw.status).toLowerCase() === 'playing',
      positionSec: typeof raw.positionSec === 'number' && Number.isFinite(raw.positionSec) ? Math.max(0, Math.round(raw.positionSec)) : 0,
      durationSec: typeof raw.durationSec === 'number' && Number.isFinite(raw.durationSec) ? Math.max(0, Math.round(raw.durationSec)) : 0,
    };
  } catch {
    return empty(false);
  }
}

/** 读取 Windows SMTC 当前媒体会话（歌名 / 歌手 / 播放状态） */
export async function getMediaInfo(force = false): Promise<SystemMediaState> {
  if (TEST_MODE) return empty(true);
  const now = Date.now();
  if (!force && cached && now - cached.at < CACHE_MS) return cached.state;
  if (inFlight) return inFlight;
  inFlight = runPersistentPowerShell(mediaInfoScript(), 6000)
    .then((stdout) => {
      const state = parse(stdout);
      cached = { at: Date.now(), state };
      return state;
    })
    .catch(() => empty(false))
    .finally(() => {
      inFlight = null;
    });
  return inFlight;
}

/** 读取当前媒体的专辑封面 data URL（读取不到返回 null；结果缓存 20 秒，避免同一首歌反复起进程） */
let artCache: { at: number; art: string | null; title: string } | null = null;
export async function getMediaArt(): Promise<string | null> {
  if (TEST_MODE) return null;
  if (artCache && Date.now() - artCache.at < (artCache.art ? 20_000 : 2_000)) return artCache.art;
  const info = await getMediaInfo(true);
  const stdout = await runPersistentPowerShell(mediaArtScript(), 7000);
  let art: string | null = null;
  try {
    const parsed = JSON.parse((stdout ?? '').trim() || '{}') as { art?: unknown };
    if (typeof parsed.art === 'string' && parsed.art.startsWith('data:image/')) art = parsed.art;
  } catch {
    art = null;
  }
  artCache = { at: Date.now(), art, title: info.title };
  return art;
}

/** 把当前媒体会话跳到指定秒数；成功后清掉缓存，下次读取拿到新位置 */
export async function seekMedia(seconds: number): Promise<boolean> {
  if (!Number.isFinite(seconds) || seconds < 0 || seconds > 86_400) return false;
  if (TEST_MODE) return true;
  const stdout = await runPersistentPowerShell(mediaSeekScript(seconds), 6000);
  cached = null;
  return Boolean(stdout && stdout.trim().toLowerCase().includes('true'));
}
