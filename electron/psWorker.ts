import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

/**
 * 常驻 PowerShell worker：只启动一次 powershell.exe，后续命令（媒体 / 音量 / 亮度 / 主题）
 * 通过 stdin 发送 base64 脚本并读取标记包裹的 stdout，避免每次操作都重新起进程 + 重新加载 C# / WinRT。
 * 脚本里的 `exit N` 会被剥掉，避免直接杀死 worker；超时或崩溃会自动重启 worker。
 */

const WORKER_SCRIPT = [
  "$ErrorActionPreference = 'Stop'",
  '[Console]::OutputEncoding = [System.Text.Encoding]::UTF8',
  'while ($true) {',
  '  $line = [Console]::In.ReadLine()',
  '  if ($null -eq $line) { break }',
  "  if ($line -eq '__EXIT__') { break }",
  "  $idx = $line.IndexOf('|')",
  '  if ($idx -lt 1) { continue }',
  '  $id = $line.Substring(0, $idx)',
  '  $b64 = $line.Substring($idx + 1)',
  '  Write-Output ("__FUDAO_BEGIN_" + $id + "__")',
  '  try {',
  '    $script = [System.Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($b64))',
  '    Invoke-Expression $script',
  '  } catch { }',
  '  Write-Output ("__FUDAO_END_" + $id + "__")',
  '  [Console]::Out.Flush()',
  '}',
].join('\n');

interface Pending {
  id: number;
  lines: string[];
  started: boolean;
  resolve: (value: string | null) => void;
  timer: NodeJS.Timeout;
}

let worker: ReturnType<typeof spawn> | null = null;
let workerFile = '';
let buffer = '';
let sequence = 0;
let pending: Pending | null = null;
let queue: Promise<unknown> = Promise.resolve();

function cleanupWorkerFile(): void {
  if (!workerFile) return;
  try {
    fs.unlinkSync(workerFile);
  } catch {
    /* ignore */
  }
  workerFile = '';
}

function failPending(): void {
  if (!pending) return;
  const current = pending;
  pending = null;
  clearTimeout(current.timer);
  current.resolve(null);
}

function onStdout(chunk: string): void {
  buffer += chunk;
  let index = buffer.indexOf('\n');
  while (index >= 0) {
    const line = buffer.slice(0, index).replace(/\r$/, '');
    buffer = buffer.slice(index + 1);
    const current = pending;
    if (current) {
      if (line === `__FUDAO_BEGIN_${current.id}__`) {
        current.started = true;
      } else if (line === `__FUDAO_END_${current.id}__`) {
        clearTimeout(current.timer);
        pending = null;
        current.resolve(current.started ? current.lines.join('\n') : '');
      } else if (current.started) {
        current.lines.push(line);
      }
    }
    index = buffer.indexOf('\n');
  }
}

function ensureWorker(): ReturnType<typeof spawn> {
  if (worker && !worker.killed) return worker;
  workerFile = path.join(os.tmpdir(), `fudao-psworker-${process.pid}.ps1`);
  fs.writeFileSync(workerFile, '\ufeff' + WORKER_SCRIPT, 'utf8');
  const child = spawn(
    'powershell.exe',
    ['-NoLogo', '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', workerFile],
    { windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] },
  );
  worker = child;
  buffer = '';
  child.stdout?.setEncoding('utf8');
  child.stdout?.on('data', (chunk: string) => onStdout(chunk));
  child.stderr?.on('data', () => undefined);
  child.on('exit', () => {
    if (worker === child) {
      worker = null;
      cleanupWorkerFile();
    }
    failPending();
  });
  child.on('error', () => {
    if (worker === child) {
      worker = null;
      cleanupWorkerFile();
    }
    failPending();
  });
  return child;
}

function sanitizeScript(script: string): string {
  return script
    .replace(/;\s*exit\s+\d+/gi, '')
    .replace(/(^|\n)\s*exit\s+\d+\s*(?=\r?\n|$)/gi, '$1');
}

function execute(script: string, timeout: number): Promise<string | null> {
  return new Promise((resolve) => {
    let child: ReturnType<typeof spawn>;
    try {
      child = ensureWorker();
    } catch {
      resolve(null);
      return;
    }
    const id = ++sequence;
    const timer = setTimeout(() => {
      if (pending && pending.id === id) {
        pending = null;
        // 当前命令卡死：杀掉 worker，让下一次请求重新拉起
        try {
          worker?.kill();
        } catch {
          /* ignore */
        }
        worker = null;
        cleanupWorkerFile();
        resolve(null);
      }
    }, timeout);
    pending = { id, lines: [], started: false, resolve, timer };
    try {
      const encoded = Buffer.from(sanitizeScript(script), 'utf8').toString('base64');
      child.stdin?.write(`${id}|${encoded}\n`);
    } catch {
      clearTimeout(timer);
      pending = null;
      resolve(null);
    }
  });
}

/** 与 runPowerShellScript 相同的返回约定：stdout 文本；超时 / 失败时返回 null */
export function runPersistentPowerShell(script: string, timeout = 8000): Promise<string | null> {
  const run = () => execute(script, timeout);
  const next = queue.then(run, run);
  queue = next.then(
    () => undefined,
    () => undefined,
  );
  return next;
}

export function disposePowerShellWorker(): void {
  try {
    worker?.stdin?.write('__EXIT__\n');
    worker?.kill();
  } catch {
    /* ignore */
  }
  worker = null;
  cleanupWorkerFile();
  failPending();
}

process.once('exit', () => {
  try {
    worker?.kill();
  } catch {
    /* ignore */
  }
});
