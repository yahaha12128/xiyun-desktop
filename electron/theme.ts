import type { SystemThemeState, ThemeRequest } from '../src/shared/ipc';
import { themeScript, validateThemeRequest } from '../src/shared/system';
import { runPersistentPowerShell } from './psWorker';

const TEST_MODE = process.env.FUDAO_TEST_MODE === '1';

let simulated: SystemThemeState = { ok: true, dark: false };

/** 读取 / 设置 Windows 应用深浅色主题 */
export async function handleThemeRequest(payload: unknown): Promise<SystemThemeState> {
  const request = validateThemeRequest(payload);
  if (!request) return { ok: false, dark: simulated.dark };

  if (TEST_MODE) {
    if (request.op === 'set') simulated = { ok: true, dark: request.dark };
    return { ...simulated, ok: true };
  }

  const stdout = await runPersistentPowerShell(themeScript(request));
  const line = stdout
    ?.split(/\r?\n/)
    .map((item) => item.trim())
    .filter(Boolean)
    .pop();
  if (line !== 'true' && line !== 'false') return { ok: false, dark: false };
  return { ok: true, dark: line === 'true' };
}
