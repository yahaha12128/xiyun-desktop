import { app, ipcMain, safeStorage } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import type { VaultEntry, VaultState } from '../src/shared/ipc';

function vaultFile(): string {
  return path.join(app.getPath('userData'), 'password-vault.json');
}
function backupFile(): string {
  return path.join(app.getPath('userData'), 'password-vault.backup.json');
}
function prevFile(): string {
  return path.join(app.getPath('userData'), 'password-vault.prev.json');
}
function pinFile(): string {
  return path.join(app.getPath('userData'), 'password-vault.pin.json');
}

function hashPin(pin: string, salt: string, iterations = 120000): string {
  return crypto.pbkdf2Sync(pin, Buffer.from(salt, 'base64'), iterations, 32, 'sha256').toString('base64');
}

function readPin(): { salt: string; hash: string; iterations: number } | null {
  try {
    const raw = JSON.parse(fs.readFileSync(pinFile(), 'utf8')) as { salt?: string; hash?: string; iterations?: number };
    if (!raw.salt || !raw.hash) return null;
    return { salt: raw.salt, hash: raw.hash, iterations: Number(raw.iterations) || 120000 };
  } catch {
    return null;
  }
}

function pinStatus(): { set: boolean } {
  return { set: !!readPin() };
}

function setPin(raw: unknown): { ok: boolean; error?: string } {
  const pin = typeof raw === 'string' ? raw : '';
  if (!/^\d{4,12}$/.test(pin)) return { ok: false, error: '主密码需要 4-12 位数字' };
  try {
    const salt = crypto.randomBytes(16);
    const iterations = 120000;
    const hash = hashPin(pin, salt.toString('base64'), iterations);
    writeAtomic(pinFile(), JSON.stringify({ version: 1, salt: salt.toString('base64'), hash, iterations }, null, 2));
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : '设置主密码失败' };
  }
}

function verifyPin(raw: unknown): { ok: boolean; error?: string } {
  const pin = typeof raw === 'string' ? raw : '';
  const record = readPin();
  if (!record) return { ok: false, error: '还没有设置主密码' };
  const candidate = Buffer.from(hashPin(pin, record.salt, record.iterations), 'base64');
  const expected = Buffer.from(record.hash, 'base64');
  if (candidate.length !== expected.length || !crypto.timingSafeEqual(candidate, expected)) return { ok: false, error: '主密码不正确' };
  return { ok: true };
}

function encryptEntries(entries: VaultEntry[]): { encrypted: boolean; data: string; raw: string } {
  const json = JSON.stringify(entries);
  try {
    if (safeStorage.isEncryptionAvailable()) {
      return { encrypted: true, data: safeStorage.encryptString(json).toString('base64'), raw: json };
    }
  } catch {
    /* fall through to plaintext (still local-only) */
  }
  return { encrypted: false, data: Buffer.from(json, 'utf8').toString('base64'), raw: json };
}

function parsePayload(file: string): VaultEntry[] | null {
  try {
    if (!fs.existsSync(file)) return null;
    const payload = JSON.parse(fs.readFileSync(file, 'utf8')) as { version?: number; encrypted?: boolean; data?: string };
    if (!payload || typeof payload.data !== 'string') return null;
    const json = payload.encrypted ? safeStorage.decryptString(Buffer.from(payload.data, 'base64')) : Buffer.from(payload.data, 'base64').toString('utf8');
    const parsed = JSON.parse(json) as unknown;
    if (!Array.isArray(parsed)) return null;
    return parsed.filter((item): item is VaultEntry => !!item && typeof item === 'object' && typeof (item as VaultEntry).password === 'string').map((item) => ({
      id: String(item.id || Date.now()),
      name: String(item.name || ''),
      username: String(item.username || ''),
      password: String(item.password || ''),
      note: String(item.note || ''),
      createdAt: Number(item.createdAt) || Date.now(),
      updatedAt: Number(item.updatedAt) || Date.now(),
    }));
  } catch {
    return null;
  }
}

function writeAtomic(file: string, text: string): void {
  const tmp = `${file}.tmp`;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(tmp, text, 'utf8');
  try {
    fs.renameSync(tmp, file);
  } catch {
    fs.copyFileSync(tmp, file);
    try {
      fs.unlinkSync(tmp);
    } catch {
      /* ignore */
    }
  }
}

function loadVault(): VaultState {
  const file = vaultFile();
  const payload = fs.existsSync(file) ? (() => {
    try {
      const raw = JSON.parse(fs.readFileSync(file, 'utf8')) as { version?: number; encrypted?: boolean; data?: string };
      return { raw, entries: parsePayload(file), encrypted: !!raw.encrypted };
    } catch {
      return null;
    }
  })() : null;
  if (payload?.entries) {
    return { ok: true, entries: payload.entries, path: file, encrypted: payload.encrypted };
  }
  const backup = parsePayload(backupFile());
  if (backup) {
    return { ok: true, entries: backup, path: backupFile(), encrypted: (() => { try { return !!JSON.parse(fs.readFileSync(backupFile(), 'utf8')).encrypted; } catch { return false; } })() };
  }
  const prev = parsePayload(prevFile());
  if (prev) return { ok: true, entries: prev, path: prevFile(), encrypted: false };
  return { ok: true, entries: [], path: file, encrypted: false };
}

function saveVault(raw: unknown): VaultState {
  const input = Array.isArray(raw) ? raw : [];
  const entries: VaultEntry[] = input.slice(0, 5000).map((item) => {
    const src = (item && typeof item === 'object' ? item : {}) as Partial<VaultEntry>;
    const now = Date.now();
    return {
      id: String(src.id || `${now}-${Math.random().toString(36).slice(2, 8)}`),
      name: String(src.name || '').slice(0, 200),
      username: String(src.username || '').slice(0, 300),
      password: String(src.password || '').slice(0, 1000),
      note: String(src.note || '').slice(0, 2000),
      createdAt: Number(src.createdAt) || now,
      updatedAt: Number(src.updatedAt) || now,
    };
  });
  try {
    const file = vaultFile();
    const encoded = encryptEntries(entries);
    const payload = JSON.stringify({ version: 1, encrypted: encoded.encrypted, data: encoded.data, savedAt: Date.now() });
    // keep the previous primary as an extra recovery generation
    try {
      if (fs.existsSync(file)) fs.copyFileSync(file, prevFile());
    } catch {
      /* ignore */
    }
    writeAtomic(file, payload);
    try {
      writeAtomic(backupFile(), payload);
    } catch {
      /* ignore */
    }
    return { ok: true, entries, path: file, encrypted: encoded.encrypted };
  } catch (err) {
    return { ok: false, entries, path: vaultFile(), encrypted: false, error: err instanceof Error ? err.message : '保存失败' };
  }
}

export function registerVaultIpc(): void {
  ipcMain.handle('vault:load', () => loadVault());
  ipcMain.handle('vault:save', (_event, raw: unknown) => saveVault(raw));
  ipcMain.handle('vault:pin-status', () => pinStatus());
  ipcMain.handle('vault:pin-set', (_event, raw: unknown) => setPin(raw));
  ipcMain.handle('vault:pin-verify', (_event, raw: unknown) => verifyPin(raw));
}
