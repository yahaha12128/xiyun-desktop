import { execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

/**
 * 通过临时 .ps1 文件执行 PowerShell 脚本，而不是 `powershell -Command`。
 * -Command 会把整段含 here-string 的多行 C# 脚本塞进 argv，引号 / 换行在进程
 * 参数传递中极易被破坏，导致 Add-Type 语法错误、结果读不到。
 * 落盘成 UTF-8（带 BOM）后 `-File` 执行，稳定且不受长度限制。
 *
 * 返回 stdout 文本；脚本失败 / 超时 / 写盘失败时 resolve null。
 */
export function runPowerShellScript(script: string, timeout = 8000): Promise<string | null> {
  return new Promise((resolve) => {
    const tmp = path.join(os.tmpdir(), `fudao-ps-${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}.ps1`);
    try {
      fs.writeFileSync(tmp, '\ufeff' + script, 'utf8');
    } catch {
      resolve(null);
      return;
    }
    execFile(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', tmp],
      { windowsHide: true, timeout },
      (error, stdout) => {
        try {
          fs.unlinkSync(tmp);
        } catch {
          /* 忽略清理失败 */
        }
        if (error) {
          resolve(null);
          return;
        }
        resolve(String(stdout));
      },
    );
  });
}
