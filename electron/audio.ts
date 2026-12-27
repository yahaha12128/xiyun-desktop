import type { AudioRequest, AudioState } from '../src/shared/ipc';
import { audioScript, validateAudioRequest } from '../src/shared/system';
import { runPersistentPowerShell } from './psWorker';

const TEST_MODE = process.env.FUDAO_TEST_MODE === '1';

/** 测试模式下的模拟状态；真实模式只保留最近一次读到的值用于失败兜底 */
let simulated: AudioState = { ok: true, volume: 60, muted: false };
let lastKnown: AudioState = { ok: false, volume: 60, muted: false };

function runScript(request: AudioRequest): Promise<AudioState | null> {
  const script = audioScript(request);
  return runPersistentPowerShell(script).then((stdout) => {
    if (!stdout) return null;
    const line = stdout
      .split(/\r?\n/)
      .map((item) => item.trim())
      .filter(Boolean)
      .pop();
    const match = line?.match(/^(\d{1,3}),(true|false)$/i);
    if (!match) return null;
    return {
      ok: true,
      volume: Math.max(0, Math.min(100, Number(match[1]))),
      muted: match[2].toLowerCase() === 'true',
    };
  });
}

/**
 * 读取 / 设置 Windows 系统主音量与静音。
 * 先做白名单校验；测试模式只更新内存模拟状态，不真正改系统音量。
 */
async function performAudioRequest(request: AudioRequest): Promise<AudioState> {
  if (TEST_MODE) {
    if (request.op === 'set') {
      simulated = { ...simulated, volume: request.volume, muted: request.muted === false ? false : simulated.muted };
    } else if (request.op === 'mute') simulated = { ...simulated, muted: request.muted };
    else if (request.op === 'toggle-mute') simulated = { ...simulated, muted: !simulated.muted };
    return { ...simulated, ok: true };
  }

  const result = await runScript(request);
  if (!result) {
    return { ...lastKnown, ok: false };
  }
  lastKnown = result;
  return result;
}

// 每次调音量都要起一个 PowerShell 子进程，并发的 set 可能乱序返回 / 落盘；这里严格串行执行
let audioQueue: Promise<unknown> = Promise.resolve();

export function handleAudioRequest(payload: unknown): Promise<AudioState> {
  const request = validateAudioRequest(payload);
  if (!request) return Promise.resolve({ ...lastKnown, ok: false });
  const next = audioQueue.then(
    () => performAudioRequest(request),
    () => performAudioRequest(request),
  );
  audioQueue = next.then(
    () => undefined,
    () => undefined,
  );
  return next;
}
