import { useData } from '@/bridge/data';
import './sysmon.css';

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const gb = bytes / 1024 ** 3;
  if (gb >= 1) return `${gb.toFixed(1)} GB`;
  return `${Math.round(bytes / 1024 ** 2)} MB`;
}

function formatSpeed(bytesPerSec: number): string {
  if (!Number.isFinite(bytesPerSec) || bytesPerSec <= 0) return '0 KB/s';
  if (bytesPerSec >= 1024 ** 2) return `${(bytesPerSec / 1024 ** 2).toFixed(1)} MB/s`;
  return `${Math.round(bytesPerSec / 1024)} KB/s`;
}

function formatUptime(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  return h > 0 ? `已运行 ${h} 小时 ${m} 分` : `已运行 ${m} 分钟`;
}

interface MeterProps {
  label: string;
  value: number | null;
  text: string;
  tone: 'cpu' | 'mem' | 'disk' | 'gpu';
}

function Meter({ label, value, text, tone }: MeterProps) {
  const pct = Math.max(0, Math.min(100, value ?? 0));
  return (
    <div className="sysmon__row">
      <span className="sysmon__label">{label}</span>
      <div className="sysmon__track" role="presentation">
        <div className={`sysmon__fill sysmon__fill--${tone}`} style={{ width: `${pct}%` }} />
      </div>
      <span className="sysmon__value">{text}</span>
    </div>
  );
}

export function SysMon() {
  const { system } = useData();

  if (!system) {
    return (
      <div className="sysmon sysmon--empty">
        <div className="sysmon__wait">正在读取系统状态…</div>
      </div>
    );
  }

  const memPct = system.memTotal > 0 ? (system.memUsed / system.memTotal) * 100 : 0;

  return (
    <div className="sysmon">
      <div className="sysmon__head">
        <span className="sysmon__uptime">{formatUptime(system.uptime)}</span>
      </div>
      <div className="sysmon__rows">
        <Meter label="CPU" value={system.cpu} text={`${Math.round(system.cpu)}%`} tone="cpu" />
        <Meter
          label="内存"
          value={memPct}
          text={`${formatBytes(system.memUsed)} / ${formatBytes(system.memTotal)}`}
          tone="mem"
        />
        <Meter
          label="GPU"
          value={system.gpuUse ?? null}
          text={
            system.gpuUse == null && !system.gpuMemTotal
              ? '—'
              : `${system.gpuUse == null ? '—' : `${system.gpuUse}%`}${
                  system.gpuMemTotal
                    ? ` · ${formatBytes(system.gpuMemUsed ?? 0)}/${formatBytes(system.gpuMemTotal)}`
                    : ''
                }`
          }
          tone="gpu"
        />
        <Meter
          label="磁盘"
          value={system.diskUse}
          text={system.diskUse === null ? '—' : `${system.diskUse}%`}
          tone="disk"
        />
      </div>
      <div className="sysmon__foot">
        <span>↓ {formatSpeed(system.netRx)}</span>
        <span>↑ {formatSpeed(system.netTx)}</span>
        {system.battery !== null && <span>电量 {system.battery}%</span>}
      </div>
    </div>
  );
}
