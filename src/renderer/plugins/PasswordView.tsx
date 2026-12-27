import { useEffect, useMemo, useState } from 'react';
import { api } from '@/bridge/api';
import type { VaultEntry, VaultState } from '@shared/ipc';
import { toast } from '@/ui/toast';
import { Frame, copyText, type PluginViewProps } from './PluginKit';
import './toolsNew.css';

const UPPER = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const LOWER = 'abcdefghijkmnopqrstuvwxyz';
const DIGITS = '23456789';
const SYMBOLS = '!@#$%^&*()-_=+[]{};:,.?';

function randomInt(max: number): number {
  if (max <= 0) return 0;
  const range = 0x100000000;
  const limit = Math.floor(range / max) * max;
  const buf = new Uint32Array(1);
  let value = 0;
  do {
    crypto.getRandomValues(buf);
    value = buf[0];
  } while (value >= limit);
  return value % max;
}

function generatePassword(length: number, opts: { upper: boolean; lower: boolean; digits: boolean; symbols: boolean }): string {
  const sets: string[] = [];
  if (opts.upper) sets.push(UPPER);
  if (opts.lower) sets.push(LOWER);
  if (opts.digits) sets.push(DIGITS);
  if (opts.symbols) sets.push(SYMBOLS);
  if (!sets.length) return '';
  const pool = sets.join('');
  const chars: string[] = [];
  for (const set of sets) chars.push(set[randomInt(set.length)]);
  while (chars.length < length) chars.push(pool[randomInt(pool.length)]);
  for (let i = chars.length - 1; i > 0; i -= 1) {
    const j = randomInt(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.slice(0, length).join('');
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}

/** 密码生成器：每次生成自动保存；主进程原子写入 + 备份 + Windows 加密 */
export function PasswordView({ close }: PluginViewProps) {
  const [entries, setEntries] = useState<VaultEntry[]>([]);
  const [vaultPath, setVaultPath] = useState('');
  const [encrypted, setEncrypted] = useState(false);
  const [savedAt, setSavedAt] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [note, setNote] = useState('');
  const [length, setLength] = useState(16);
  const [upper, setUpper] = useState(true);
  const [lower, setLower] = useState(true);
  const [digits, setDigits] = useState(true);
  const [symbols, setSymbols] = useState(true);
  const [lastGenerated, setLastGenerated] = useState('');
  const [show, setShow] = useState<Record<string, boolean>>({});
  const [query, setQuery] = useState('');
  const [saving, setSaving] = useState(false);
  const [lockMode, setLockMode] = useState<'loading' | 'setup' | 'locked' | 'unlocked'>('loading');
  const [pin, setPin] = useState('');
  const [pinConfirm, setPinConfirm] = useState('');
  const [pinError, setPinError] = useState('');

  const applyState = (state: VaultState) => {
    if (!state) return;
    setEntries(Array.isArray(state.entries) ? state.entries : []);
    setVaultPath(state.path || '');
    setEncrypted(!!state.encrypted);
    if (!state.ok) setError(state.error || '读取密码本失败');
  };

  const loadVault = async () => {
    setLoading(true);
    try {
      const state = await api.invoke('vault:load');
      applyState(state);
      if (!state?.ok) setError(state?.error || '读取密码本失败');
      setLockMode('unlocked');
    } catch {
      setError('读取密码本失败');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void api.invoke('vault:pin-status')
      .then((status) => setLockMode(status.set ? 'locked' : 'setup'))
      .catch(() => setLockMode('setup'));
  }, []);

  // 离开密码本页面或 5 分钟无操作后自动锁定并清空内存中的密码
  useEffect(() => {
    if (lockMode !== 'unlocked') return undefined;
    let timer = window.setTimeout(() => {
      setLockMode('locked');
      setEntries([]);
      setPin('');
      setLastGenerated('');
    }, 5 * 60 * 1000);
    const bump = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        setLockMode('locked');
        setEntries([]);
        setPin('');
        setLastGenerated('');
      }, 5 * 60 * 1000);
    };
    window.addEventListener('pointerdown', bump);
    window.addEventListener('keydown', bump);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('pointerdown', bump);
      window.removeEventListener('keydown', bump);
    };
  }, [lockMode]);

  const setupPin = async () => {
    setPinError('');
    if (!/^\d{4,12}$/.test(pin)) { setPinError('主密码需要 4-12 位数字'); return; }
    if (pin !== pinConfirm) { setPinError('两次输入的主密码不一致'); return; }
    const result = await api.invoke('vault:pin-set', pin);
    if (!result.ok) { setPinError(result.error || '设置失败'); return; }
    setPin('');
    setPinConfirm('');
    await loadVault();
    toast('主密码已设置，密码本已解锁', { tone: 'success' });
  };

  const unlock = async () => {
    setPinError('');
    const result = await api.invoke('vault:pin-verify', pin);
    if (!result.ok) { setPinError(result.error || '主密码不正确'); return; }
    setPin('');
    await loadVault();
  };

  const lockNow = () => {
    setLockMode('locked');
    setEntries([]);
    setPin('');
    setLastGenerated('');
    setShow({});
    setError('');
  };

  const persist = async (next: VaultEntry[]): Promise<boolean> => {
    setSaving(true);
    setEntries(next);
    try {
      const state = await api.invoke('vault:save', next);
      if (!state?.ok) {
        setError(state?.error || '自动保存失败，请检查保存位置');
        return false;
      }
      applyState(state);
      setError('');
      setSavedAt(Date.now());
      return true;
    } catch {
      setError('自动保存失败，请检查保存位置');
      return false;
    } finally {
      setSaving(false);
    }
  };

  const addPassword = async () => {
    setError('');
    const pwd = generatePassword(length, { upper, lower, digits, symbols });
    if (!pwd) {
      setError('至少勾选一种字符类型');
      return;
    }
    const now = Date.now();
    const title = name.trim() || `未命名 ${new Date(now).toLocaleString()}`;
    const entry: VaultEntry = {
      id: `${now}-${Math.random().toString(36).slice(2, 8)}`,
      name: title.slice(0, 200),
      username: username.trim().slice(0, 300),
      password: pwd,
      note: note.trim().slice(0, 2000),
      createdAt: now,
      updatedAt: now,
    };
    const ok = await persist([entry, ...entries]);
    if (ok) {
      setLastGenerated(pwd);
      setShow((prev) => ({ ...prev, [entry.id]: true }));
      setName('');
      setUsername('');
      setNote('');
      toast('已生成并自动保存到密码本', { tone: 'success' });
    }
  };

  const remove = async (entry: VaultEntry) => {
    if (!window.confirm(`删除「${entry.name}」？删除后会立即更新密码本备份。`)) return;
    await persist(entries.filter((item) => item.id !== entry.id));
  };

  const exportBackup = async () => {
    try {
      const bytes = new TextEncoder().encode(JSON.stringify(entries, null, 2));
      const dataBase64 = bytesToBase64(bytes);
      const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
      const path = await api.invoke('files:save', {
        name: `fudao-password-backup-${stamp}.json`,
        dataBase64,
        filters: [{ name: 'JSON 备份', extensions: ['json'] }],
      });
      if (path) toast(`已导出明文备份到 ${path}`, { tone: 'success' });
    } catch {
      toast('导出失败', { tone: 'error' });
    }
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return entries;
    return entries.filter((entry) => `${entry.name} ${entry.username || ''} ${entry.note || ''}`.toLowerCase().includes(q));
  }, [entries, query]);

  if (lockMode !== 'unlocked') {
    return (
      <Frame title="密码生成器" onBack={close}>
        {lockMode === 'loading' && <p className="plugin-note">正在检查密码本…</p>}
        {lockMode === 'setup' && (
          <div className="fx-card">
            <p className="plugin-note">密码本还没有主密码。先设置一个 4-12 位数字主密码，以后每次打开都要先解锁。</p>
            <label className="age-field">设置主密码
              <input className="tool__input" type="password" inputMode="numeric" value={pin} onChange={(e) => setPin(e.target.value.replace(/[^\d]/g, '').slice(0, 12))} placeholder="4-12 位数字" />
            </label>
            <label className="age-field">再输一次
              <input className="tool__input" type="password" inputMode="numeric" value={pinConfirm} onChange={(e) => setPinConfirm(e.target.value.replace(/[^\d]/g, '').slice(0, 12))} placeholder="确认主密码" />
            </label>
            {pinError && <p className="plugin-error">{pinError}</p>}
            <div className="plugin-toolbar"><button type="button" className="tool__btn btn--primary" onClick={() => void setupPin()}>设置并进入密码本</button></div>
            <p className="plugin-note">忘记主密码将无法通过界面打开密码本，请记牢。</p>
          </div>
        )}
        {lockMode === 'locked' && (
          <div className="fx-card">
            <p className="plugin-note">密码本已锁定。输入主密码解锁（离开页面或 5 分钟无操作会自动锁定）。</p>
            <label className="age-field">主密码
              <input className="tool__input" type="password" inputMode="numeric" value={pin} onChange={(e) => setPin(e.target.value.replace(/[^\d]/g, '').slice(0, 12))} onKeyDown={(e) => { if (e.key === 'Enter') void unlock(); }} placeholder="4-12 位数字" autoFocus />
            </label>
            {pinError && <p className="plugin-error">{pinError}</p>}
            <div className="plugin-toolbar"><button type="button" className="tool__btn btn--primary" onClick={() => void unlock()}>解锁</button></div>
          </div>
        )}
      </Frame>
    );
  }

  return (
    <Frame title="密码生成器" hint="已保存的密码自动存储；主副文件双备份" onBack={close}>
      <div className="pwd-form">
        <div className="pwd-row">
          <label>名称 / 网站<input className="tool__input" value={name} onChange={(event) => setName(event.target.value)} placeholder="例如：GitHub、公司邮箱" /></label>
          <label>账号 / 用户名<input className="tool__input" value={username} onChange={(event) => setUsername(event.target.value)} placeholder="可选" /></label>
        </div>
        <div className="pwd-row">
          <label>备注<input className="tool__input" value={note} onChange={(event) => setNote(event.target.value)} placeholder="可选" /></label>
          <label>长度
            <select className="tool__input" value={length} onChange={(event) => setLength(Number(event.target.value))}>
              {[8, 12, 16, 20, 24, 32, 40, 48, 64].map((n) => <option key={n} value={n}>{n} 位</option>)}
            </select>
          </label>
        </div>
        <div className="pwd-options">
          <label><input type="checkbox" checked={upper} onChange={(e) => setUpper(e.target.checked)} />大写字母</label>
          <label><input type="checkbox" checked={lower} onChange={(e) => setLower(e.target.checked)} />小写字母</label>
          <label><input type="checkbox" checked={digits} onChange={(e) => setDigits(e.target.checked)} />数字</label>
          <label><input type="checkbox" checked={symbols} onChange={(e) => setSymbols(e.target.checked)} />符号</label>
        </div>
        <div className="plugin-toolbar">
          <button type="button" className="tool__btn btn--primary" onClick={() => void addPassword()} disabled={saving || loading}>
            {saving ? '保存中…' : '生成并自动保存'}
          </button>
          {lastGenerated && (
            <button type="button" className="tool__btn" onClick={() => void copyText(lastGenerated)}>复制刚生成的密码</button>
          )}
        </div>
        {error && <p className="plugin-error">{error}</p>}
        <div className="pwd-status">
          {savedAt ? `已自动保存 ${new Date(savedAt).toLocaleTimeString()}` : loading ? '正在读取密码本…' : '密码本已就绪'}
          {vaultPath && <> · {encrypted ? '系统加密存储' : '本地明文存储'} · 双文件备份</>}
        </div>
        <div className="plugin-toolbar">
          <button type="button" className="tool__btn" onClick={lockNow}>锁定</button>
          <button type="button" className="tool__btn" onClick={() => void exportBackup()} disabled={!entries.length}>导出明文备份</button>
          <button type="button" className="tool__btn" onClick={() => { const dir = vaultPath.replace(/[\\/][^\\/]+$/, ''); if (dir) void api.invoke('dir:open', dir); }} disabled={!vaultPath}>打开存储位置</button>
        </div>
      </div>
      <div className="pwd-list-head">
        <b>已保存的密码（{entries.length}）</b>
        <input className="tool__input pwd-search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="搜索名称 / 账号 / 备注" />
      </div>
      {filtered.length === 0 && <p className="plugin-note">还没有保存的密码。填写名称后点「生成并自动保存」，以后每次打开都会自动读取。</p>}
      <div className="pwd-list">
        {filtered.map((entry) => (
          <div className="pwd-item" key={entry.id}>
            <div className="pwd-item__head">
              <b>{entry.name}</b>
              {entry.username && <small>{entry.username}</small>}
            </div>
            <div className="pwd-item__password">
              <code>{show[entry.id] ? entry.password : '•'.repeat(Math.min(entry.password.length, 24))}</code>
              <button type="button" className="tool__btn" onClick={() => setShow((prev) => ({ ...prev, [entry.id]: !prev[entry.id] }))}>{show[entry.id] ? '隐藏' : '显示'}</button>
              <button type="button" className="tool__btn" onClick={() => void copyText(entry.password)}>复制密码</button>
              {entry.username && <button type="button" className="tool__btn" onClick={() => void copyText(entry.username || '')}>复制账号</button>}
              <button type="button" className="tool__btn rec-delete" onClick={() => void remove(entry)}>删除</button>
            </div>
            {entry.note && <p className="pwd-item__note">{entry.note}</p>}
          </div>
        ))}
      </div>
    </Frame>
  );
}
