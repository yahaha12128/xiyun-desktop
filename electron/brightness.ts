import type { BrightnessRequest, BrightnessState } from '../src/shared/ipc';
import { brightnessScript, validateBrightnessRequest } from '../src/shared/system';
import { runPersistentPowerShell } from './psWorker';

const TEST_MODE = process.env.FUDAO_TEST_MODE === '1';

let simulated: BrightnessState = { ok: true, level: 70 };
let lastKnown: BrightnessState = { ok: false, level: 70 };

/** 读取 / 设置屏幕亮度；桌面机无亮度设备时 ok=false，界面降级隐藏 */
export async function handleBrightnessRequest(payload: unknown): Promise<BrightnessState> {
  const request = validateBrightnessRequest(payload);
  if (!request) return { ...lastKnown, ok: false };

  if (TEST_MODE) {
    if (request.op === 'set') simulated = { ok: true, level: request.level };
    return { ...simulated, ok: true };
  }

  const stdout = await runPersistentPowerShell(brightnessScript(request));
  const line = stdout
    ?.split(/\r?\n/)
    .map((item) => item.trim())
    .filter(Boolean)
    .pop();
  const level = line ? Number(line) : NaN;
  if (!Number.isFinite(level) || level < 0 || level > 100) {
    return { ...lastKnown, ok: false };
  }
  const state: BrightnessState = { ok: true, level: Math.round(level) };
  lastKnown = state;
  return state;
}
