import { useEffect, useMemo, useRef, useState } from 'react';
import QRCode from 'qrcode';
import type { FileScanResult, FileScanItem, LanTransferInfo } from '@shared/ipc';
import { api } from '@/bridge/api';
import { toast } from '@/ui/toast';
import { Frame, copyText, formatBytes, type PluginViewProps } from './PluginKit';

type FileTab = 'scan' | 'rename' | 'hash' | 'archive';

export function FileToolsView({ close, initialTab }: PluginViewProps) {
  const [tab, setTab] = useState<FileTab>((initialTab as FileTab) || 'scan');
  const [error, setError] = useState('');

  // 扫描
  const [scanDir, setScanDir] = useState('');
  const [scan, setScan] = useState<FileScanResult | null>(null);
  const [scanning, setScanning] = useState(false);

  // 重命名
  const [renameDir, setRenameDir] = useState('');
  const [entries, setEntries] = useState<Array<{ path: string; name: string; size: number; isDir: boolean }>>([]);
  const [prefix, setPrefix] = useState('');
  const [suffix, setSuffix] = useState('');
  const [find, setFind] = useState('');
  const [replace, setReplace] = useState('');

  // 哈希
  const [hashRows, setHashRows] = useState<Array<FileScanItem & { hash: string | null }>>([]);

  // 压缩包
  const [archiveMsg, setArchiveMsg] = useState('');
  const [archiving, setArchiving] = useState(false);

  const pickDir = async (setter: (dir: string) => void) => {
    const dir = await api.invoke('dir:pick');
    if (dir) setter(dir);
    return dir;
  };

  const runScan = async () => {
    const dir = await pickDir(setScanDir);
    if (!dir) return;
    setScanning(true);
    setError('');
    try {
      setScan(await api.invoke('dir:scan', dir));
    } catch {
      setError('扫描失败：无法读取文件夹');
    } finally {
      setScanning(false);
    }
  };

  const loadDir = async (dir: string) => {
    setRenameDir(dir);
    setEntries(await api.invoke('dir:list', dir));
    setError('');
  };
  const pickRenameDir = async () => {
    const dir = await pickDir((value) => { void loadDir(value); });
    if (!dir) setRenameDir('');
  };

  const pairs = useMemo(
    () =>
      entries
        .filter((entry) => !entry.isDir)
        .map((entry) => {
          const dot = entry.name.lastIndexOf('.');
          const base = dot > 0 ? entry.name.slice(0, dot) : entry.name;
          const ext = dot > 0 ? entry.name.slice(dot) : '';
          const replaced = find ? base.split(find).join(replace) : base;
          return { from: entry.path, to: `${prefix}${replaced}${suffix}${ext}` };
        })
        .filter((pair) => pair.to && pair.from.split(/[\\/]/).pop() !== pair.to),
    [entries, prefix, suffix, find, replace],
  );

  const applyRename = async () => {
    if (!pairs.length) return;
    const result = await api.invoke('files:batch-rename', pairs);
    if (result.ok) {
      toast(`已重命名 ${result.renamed} 个文件`, { tone: 'success' });
      await loadDir(renameDir);
    } else {
      setError(result.error || '重命名失败');
    }
  };

  const pickForHash = async () => {
    const files = await api.invoke('files:pick');
    if (!files.length) return;
    setError('');
    setHashRows(await api.invoke('files:hash', files.map((item) => item.path)));
  };

  const runArchive = async (op: 'compress' | 'extract') => {
    setArchiving(true);
    setArchiveMsg('');
    try {
      const result = await api.invoke('archive:zip', { op });
      setArchiveMsg(result.message);
    } catch {
      setArchiveMsg('操作失败');
    } finally {
      setArchiving(false);
    }
  };

  return (
    <Frame title="文件工具箱" hint="扫描只读；重命名、压缩包等文件操作会直接作用在本机" onBack={close}>
      <div className="plugin-toolbar">
        {([
          ['scan', '大文件 / 重复文件'],
          ['rename', '批量重命名'],
          ['hash', '文件哈希'],
          ['archive', '压缩包 zip'],
        ] as const).map(([id, label]) => (
          <button key={id} type="button" className={`tool__btn${tab === id ? ' is-active' : ''}`} onClick={() => { setTab(id); setError(''); }}>
            {label}
          </button>
        ))}
      </div>
      {tab === 'scan' && (
        <>
          <div className="plugin-toolbar">
            <button type="button" className="tool__btn" onClick={runScan} disabled={scanning}>{scanning ? '扫描中…' : scanDir ? '换文件夹再扫描' : '选择文件夹扫描'}</button>
            {scanDir && <button type="button" className="tool__btn" onClick={() => api.invoke('dir:open', scanDir)}>打开文件夹</button>}
            {scan && <span className="plugin-chip">大文件 {scan.large.length} 个 · 重复组 {scan.duplicates.length} 组</span>}
          </div>
          {scanDir && <p className="plugin-note">{scanDir}</p>}
          {scan && (
            <div className="plugin-scroll">
              <h4>占用最大的文件（Top 20）</h4>
              {scan.large.slice(0, 20).map((item) => (
                <div className="plugin-listrow" key={item.path}>
                  <span title={item.path}>{item.name}</span>
                  <b>{formatBytes(item.size)}</b>
                </div>
              ))}
              <h4>重复文件（按内容 SHA1 比对）</h4>
              {scan.duplicates.length === 0 ? (
                <p className="plugin-note">没有发现重复文件。</p>
              ) : (
                scan.duplicates.map((group) => (
                  <div key={group.hash} className="plugin-group">
                    <div className="plugin-group__head">相同内容 · 每个 {formatBytes(group.size)} · {group.files.length} 份</div>
                    {group.files.map((file) => (
                      <div className="plugin-listrow" key={file.path}>
                        <span title={file.path}>{file.name}</span>
                        <small>{file.path.slice(0, file.path.length - file.name.length)}</small>
                      </div>
                    ))}
                  </div>
                ))
              )}
            </div>
          )}
        </>
      )}
      {tab === 'rename' && (
        <>
          <div className="plugin-toolbar">
            <button type="button" className="tool__btn" onClick={pickRenameDir}>{renameDir ? '换文件夹' : '选择文件夹'}</button>
            {renameDir && <button type="button" className="tool__btn" onClick={() => loadDir(renameDir)}>刷新</button>}
          </div>
          {renameDir && <p className="plugin-note">{renameDir} · {entries.filter((e) => !e.isDir).length} 个文件</p>}
          <div className="plugin-toolbar">
            <label className="plugin-field">前缀<input className="tool__input" value={prefix} onChange={(event) => setPrefix(event.target.value)} /></label>
            <label className="plugin-field">后缀<input className="tool__input" value={suffix} onChange={(event) => setSuffix(event.target.value)} /></label>
            <label className="plugin-field">查找<input className="tool__input" value={find} onChange={(event) => setFind(event.target.value)} /></label>
            <label className="plugin-field">替换为<input className="tool__input" value={replace} onChange={(event) => setReplace(event.target.value)} /></label>
            <button type="button" className="tool__btn" onClick={applyRename} disabled={pairs.length === 0}>应用重命名（{pairs.length}）</button>
          </div>
          {pairs.length > 0 && (
            <div className="plugin-scroll">
              {pairs.slice(0, 200).map((pair) => (
                <div className="plugin-listrow" key={pair.from}>
                  <span>{pair.from.split(/[\\/]/).pop()}</span>
                  <b>→ {pair.to}</b>
                </div>
              ))}
            </div>
          )}
        </>
      )}
      {tab === 'hash' && (
        <>
          <div className="plugin-toolbar">
            <button type="button" className="tool__btn" onClick={pickForHash}>选择文件计算 SHA-256</button>
          </div>
          <div className="plugin-scroll">
            {hashRows.map((row) => (
              <div className="plugin-group" key={row.path}>
                <div className="plugin-listrow"><span>{row.name}</span><small>{formatBytes(row.size)}</small></div>
                <code className="plugin-code" title={row.path}>{row.hash ?? '读取失败或文件超过 120MB'}</code>
                {row.hash && <button type="button" className="tool__btn" onClick={() => copyText(row.hash ?? '')}>复制哈希</button>}
              </div>
            ))}
          </div>
        </>
      )}
      {tab === 'archive' && (
        <>
          <div className="plugin-toolbar">
            <button type="button" className="tool__btn" onClick={() => runArchive('compress')} disabled={archiving}>选择文件压缩成 zip</button>
            <button type="button" className="tool__btn" onClick={() => runArchive('extract')} disabled={archiving}>选择 zip 解压</button>
          </div>
          {archiveMsg && <div className="plugin-result">{archiveMsg}</div>}
          <p className="plugin-note">使用 Windows 自带 ZIP 能力；暂不支持带密码压缩包。</p>
        </>
      )}
      {error && <p className="plugin-error">{error}</p>}
    </Frame>
  );
}

/* ---------------- PDF 合并 / 拆分 ---------------- */
export function PdfView({ close }: PluginViewProps) {
  const [mode, setMode] = useState<'merge' | 'split'>('merge');
  const [files, setFiles] = useState<string[]>([]);
  const [splitFile, setSplitFile] = useState('');
  const [ranges, setRanges] = useState('1-1');
  const [name, setName] = useState('fudao-merged.pdf');
  const [result, setResult] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const pick = async (multiple: boolean) => {
    const picked = await api.invoke('files:pick');
    if (!picked.length) return;
    if (multiple) setFiles(picked.map((item) => item.path));
    else setSplitFile(picked[0].path);
    setError('');
  };

  const merge = async () => {
    setBusy(true);
    setError('');
    try {
      const res = await api.invoke('pdf:merge', { paths: files, name });
      if (res.ok) setResult(res.message);
      else setError(res.message);
    } finally {
      setBusy(false);
    }
  };
  const split = async () => {
    if (!splitFile) return;
    setBusy(true);
    setError('');
    try {
      const res = await api.invoke('pdf:split', { path: splitFile, ranges });
      if (res.ok) setResult(`${res.message}\n${(res.paths ?? []).join('\n')}`);
      else setError(res.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Frame title="PDF 合并 / 拆分" hint="合并与拆分都在本地完成；PDF 转图片后续补上" onBack={close}>
      <div className="plugin-toolbar">
        <button type="button" className={`tool__btn${mode === 'merge' ? ' is-active' : ''}`} onClick={() => { setMode('merge'); setError(''); setResult(''); }}>合并</button>
        <button type="button" className={`tool__btn${mode === 'split' ? ' is-active' : ''}`} onClick={() => { setMode('split'); setError(''); setResult(''); }}>拆分</button>
      </div>
      {mode === 'merge' ? (
        <>
          <div className="plugin-toolbar">
            <button type="button" className="tool__btn" onClick={() => pick(true)}>选择多个 PDF</button>
            <label className="plugin-field">输出文件名<input className="tool__input" value={name} onChange={(event) => setName(event.target.value)} /></label>
            <button type="button" className="tool__btn" onClick={merge} disabled={busy || files.length < 2}>{busy ? '合并中…' : '开始合并'}</button>
          </div>
          {files.length > 0 && <p className="plugin-note">已选：{files.map((file) => file.split(/[\\/]/).pop()).join('、')}</p>}
        </>
      ) : (
        <>
          <div className="plugin-toolbar">
            <button type="button" className="tool__btn" onClick={() => pick(false)}>选择一个 PDF</button>
            <label className="plugin-field">页码范围<input className="tool__input" value={ranges} placeholder="1-3,5" onChange={(event) => setRanges(event.target.value)} /></label>
            <button type="button" className="tool__btn" onClick={split} disabled={busy || !splitFile}>{busy ? '拆分中…' : '开始拆分'}</button>
          </div>
          {splitFile && <p className="plugin-note">已选：{splitFile}</p>}
          <p className="plugin-note">结果会保存在原 PDF 旁边，文件名后缀 _p1-3.pdf。</p>
        </>
      )}
      {result && <div className="plugin-result">{result}</div>}
      {error && <p className="plugin-error">{error}</p>}
    </Frame>
  );
}

/* ---------------- 网络小工具 ---------------- */
export function NetView({ close }: PluginViewProps) {
  const [host, setHost] = useState('baidu.com');
  const [output, setOutput] = useState('');
  const [busy, setBusy] = useState(false);
  const run = async (op: 'ping' | 'dns') => {
    setBusy(true);
    try {
      const res = await api.invoke('net:probe', { op, host });
      setOutput(res.output || (res.ok ? '完成' : '失败'));
    } catch {
      setOutput('请求失败');
    } finally {
      setBusy(false);
    }
  };
  return (
    <Frame title="网络小工具" hint="Ping / DNS 查询；不修改系统网络设置" onBack={close}>
      <div className="plugin-toolbar">
        <input className="tool__input" value={host} placeholder="域名或 IP，例如 baidu.com" onChange={(event) => setHost(event.target.value)} />
        <button type="button" className="tool__btn" onClick={() => run('ping')} disabled={busy}>Ping</button>
        <button type="button" className="tool__btn" onClick={() => run('dns')} disabled={busy}>DNS 查询</button>
      </div>
      {output && <pre className="plugin-pre">{output}</pre>}
      {busy && <p className="plugin-note">查询中…</p>}
    </Frame>
  );
}

/* ---------------- 定时电源 ---------------- */
const POWER_ACTIONS: Array<{ value: string; label: string }> = [
  { value: 'shutdown', label: '关机' },
  { value: 'restart', label: '重启' },
  { value: 'sleep', label: '睡眠' },
  { value: 'lock', label: '锁屏' },
  { value: 'recycle', label: '清空回收站' },
];
export function PowerView({ close }: PluginViewProps) {
  const [action, setAction] = useState('shutdown');
  const [minutes, setMinutes] = useState('30');
  const [left, setLeft] = useState(0);
  const [error, setError] = useState('');
  const timerRef = useRef<number | null>(null);
  const tickRef = useRef<number | null>(null);

  const clear = () => {
    if (timerRef.current) window.clearTimeout(timerRef.current);
    if (tickRef.current) window.clearInterval(tickRef.current);
    timerRef.current = null;
    tickRef.current = null;
    setLeft(0);
  };
  useEffect(() => () => { if (timerRef.current) window.clearTimeout(timerRef.current); if (tickRef.current) window.clearInterval(tickRef.current); }, []);

  const arm = () => {
    const mins = Number(minutes);
    const label = POWER_ACTIONS.find((item) => item.value === action)?.label ?? action;
    if (!Number.isFinite(mins) || mins <= 0) {
      setError('请输入大于 0 的分钟数');
      return;
    }
    if (action === 'shutdown' || action === 'restart') {
      const ok = window.confirm(`确定 ${mins} 分钟后${label}？到时再点取消也没用哦。`);
      if (!ok) return;
    }
    setError('');
    clear();
    const total = Math.round(mins * 60);
    setLeft(total);
    tickRef.current = window.setInterval(() => setLeft((value) => Math.max(0, value - 1)), 1000);
    timerRef.current = window.setTimeout(() => {
      void api.invoke('system:action', { action } as never).then((res) => {
        if (!res) setError(`${label}失败`);
      }).catch(() => setError('执行失败'));
      clear();
    }, total * 1000);
    toast(`已安排 ${mins} 分钟后${label}`, { tone: 'success' });
  };
  const label = POWER_ACTIONS.find((item) => item.value === action)?.label ?? action;
  return (
    <Frame title="定时电源" hint="需要面板和电脑保持运行；关机 / 重启前请保存文件" onBack={close}>
      <div className="plugin-toolbar">
        <select className="tool__input plugin-select" value={action} onChange={(event) => setAction(event.target.value)}>
          {POWER_ACTIONS.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
        </select>
        <label className="plugin-field">多少分钟后<input className="tool__input" value={minutes} inputMode="decimal" onChange={(event) => setMinutes(event.target.value.replace(/[^\d.]/g, ''))} /></label>
        <button type="button" className="tool__btn btn--primary" onClick={arm}>开始倒计时</button>
        {left > 0 && <button type="button" className="tool__btn" onClick={() => { clear(); toast('已取消定时', { tone: 'info' }); }}>取消</button>}
      </div>
      {left > 0 && <div className="plugin-result plugin-result--big">距离{label}还有 {String(Math.floor(left / 60)).padStart(2, '0')}:{String(left % 60).padStart(2, '0')}</div>}
      {error && <p className="plugin-error">{error}</p>}
      <p className="plugin-note">只支持本机电源动作；关闭面板/退出程序会取消倒计时。</p>
    </Frame>
  );
}

/* ---------------- 局域网快传 ---------------- */
export function LanView({ close }: PluginViewProps) {
  const [info, setInfo] = useState<LanTransferInfo>({ ok: false });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const qrRef = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    void api.invoke('lan:status').then((value) => setInfo(value)).catch(() => undefined);
    return () => {
      // 关闭快传页/切走工具时停止服务，避免端口长期暴露在局域网
      void api.invoke('lan:stop').catch(() => undefined);
    };
  }, []);
  useEffect(() => {
    if (!info.ok || !info.url || !qrRef.current) return;
    void QRCode.toCanvas(qrRef.current, info.url, { width: 220, margin: 1 }).catch(() => undefined);
  }, [info]);
  const start = async () => {
    setBusy(true);
    setError('');
    try {
      const value = await api.invoke('lan:start');
      setInfo(value);
      if (!value.ok) setError(value.error || '启动失败');
    } finally {
      setBusy(false);
    }
  };
  const stop = async () => {
    setBusy(true);
    try {
      setInfo(await api.invoke('lan:stop'));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Frame title="局域网快传" hint="手机和电脑连同一个 Wi-Fi；关闭插件即停止服务" onBack={close}>
      <div className="plugin-toolbar">
        <button type="button" className="tool__btn btn--primary" onClick={start} disabled={busy || info.ok}>{info.ok ? '快传服务运行中' : '启动快传'}</button>
        {info.ok && <button type="button" className="tool__btn" onClick={stop} disabled={busy}>停止</button>}
        {info.ok && info.url && <button type="button" className="tool__btn" onClick={() => copyText(info.url ?? '')}>复制地址</button>}
        {info.ok && info.folder && <button type="button" className="tool__btn" onClick={() => api.invoke('dir:open', info.folder ?? '')}>打开接收文件夹</button>}
      </div>
      {info.ok && info.url && <div className="qr-preview"><canvas ref={qrRef} /></div>}
      {info.ok && info.code && <div className="plugin-chip">配对码：{info.code}（二维码里已带）</div>}
      {info.ok && info.url && <div className="plugin-result">{info.url}</div>}
      {info.folder && <p className="plugin-note">接收目录：{info.folder}</p>}
      {error && <p className="plugin-error">{error}</p>}
      <p className="plugin-note">手机浏览器扫码或打开地址即可上传文件；服务只在本机局域网内可用，不要长时间开着。</p>
    </Frame>
  );
}

/* ---------------- 文件占用查询 ---------------- */
export function FileLockView({ close }: PluginViewProps) {
  const [file, setFile] = useState('');
  const [result, setResult] = useState<{ ok: boolean; processes: Array<{ pid: number; name: string }>; message?: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const pick = async () => {
    const files = await api.invoke('files:pick');
    if (!files.length) return;
    setFile(files[0].path);
    setBusy(true);
    setResult(null);
    try {
      setResult(await api.invoke('files:lock-info', files[0].path));
    } catch {
      setResult({ ok: false, processes: [], message: '查询失败' });
    } finally {
      setBusy(false);
    }
  };
  return (
    <Frame title="文件占用查询" hint="通过 Windows Restart Manager 查哪个进程锁住了文件" onBack={close}>
      <div className="plugin-toolbar">
        <button type="button" className="tool__btn" onClick={pick} disabled={busy}>{busy ? '查询中…' : '选择被占用的文件'}</button>
      </div>
      {file && <p className="plugin-note">{file}</p>}
      {result && !result.ok && <p className="plugin-error">{result.message || '查询失败'}</p>}
      {result?.ok && (
        result.processes.length === 0 ? (
          <div className="plugin-result">当前没有发现占用该文件的进程（也可能文件没被打开）。</div>
        ) : (
          <div className="plugin-scroll">
            {result.processes.map((item) => (
              <div className="plugin-listrow" key={`${item.pid}-${item.name}`}>
                <span>{item.name || '未知进程'}</span>
                <b>PID {item.pid}</b>
              </div>
            ))}
            <p className="plugin-note">可在任务管理器里按 PID 找到并关闭对应程序。</p>
          </div>
        )
      )}
    </Frame>
  );
}

/* ---------------- 压缩与转码 ---------------- */
export function TranscodeView({ close }: PluginViewProps) {
  const [file, setFile] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const pick = async () => {
    const files = await api.invoke('files:pick');
    if (files.length) {
      setFile(files[0].path);
      setMessage('');
      setError('');
    }
  };
  const run = async (op: 'compress' | 'gif' | 'audio' | 'gifcompress') => {
    if (!file || busy) return;
    setBusy(op);
    setError('');
    setMessage('');
    try {
      const res = await api.invoke('media:transcode', { op, path: file });
      if (res.ok) setMessage(res.message);
      else setError(res.message);
    } catch {
      setError('转码失败：无法与主进程通信');
    } finally {
      setBusy(null);
    }
  };
  return (
    <Frame title="压缩与转码" hint="用内置 ffmpeg 在本机转码；大文件可能需要等一会儿" onBack={close}>
      <div className="plugin-toolbar">
        <button type="button" className="tool__btn" onClick={pick} disabled={!!busy}>{file ? '换文件' : '选择视频 / GIF'}</button>
      </div>
      {file && <p className="plugin-note">{file}</p>}
      <div className="plugin-toolbar">
        <button type="button" className="tool__btn" onClick={() => run('compress')} disabled={!file || !!busy}>{busy === 'compress' ? '压缩中…' : '压缩视频 → MP4'}</button>
        <button type="button" className="tool__btn" onClick={() => run('gif')} disabled={!file || !!busy}>{busy === 'gif' ? '转换中…' : '视频 → GIF'}</button>
        <button type="button" className="tool__btn" onClick={() => run('audio')} disabled={!file || !!busy}>{busy === 'audio' ? '提取中…' : '提取音频 → M4A'}</button>
        <button type="button" className="tool__btn" onClick={() => run('gifcompress')} disabled={!file || !!busy}>{busy === 'gifcompress' ? '压缩中…' : 'GIF 压缩'}</button>
      </div>
      {message && <div className="plugin-result">{message}</div>}
      {error && <p className="plugin-error">{error}</p>}
      <p className="plugin-note">输出位置每次弹窗选择；不联网。使用 ffmpeg，本机路径或 FFMPEG_PATH 都可。</p>
    </Frame>
  );
}
