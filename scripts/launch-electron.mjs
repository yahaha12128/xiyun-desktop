import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';

// 在 Node 中 require('electron') 直接拿到可执行文件路径
const require = createRequire(import.meta.url);
const electronPath = require('electron');

const env = { ...process.env };
// 某些 IDE / 终端会注入该变量，导致 electron 以纯 Node 模式启动
delete env.ELECTRON_RUN_AS_NODE;

const args = process.argv.slice(2);
// 远程桌面、虚拟机等没有可用 GPU 的环境：DISABLE_GPU=1 时走进程内软件渲染
if (env.DISABLE_GPU === '1') {
  args.push('--no-sandbox', '--in-process-gpu');
}

const child = spawn(electronPath, args, { stdio: 'inherit', env });
child.on('exit', (code, signal) => {
  if (signal) process.kill(process.pid, signal);
  else process.exit(code ?? 0);
});
