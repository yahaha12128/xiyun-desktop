import si from 'systeminformation';
import type { SystemData } from '../../src/shared/ipc';

let defaultIface: string | null = null;

async function resolveIface(): Promise<string | null> {
  if (defaultIface) return defaultIface;
  try {
    const iface = await si.networkInterfaceDefault();
    defaultIface = iface && !/loopback/i.test(iface) ? iface : null;
  } catch {
    defaultIface = null;
  }
  return defaultIface;
}

export async function collectSystem(): Promise<SystemData> {
  const [load, mem, fsSize, battery, graphics] = await Promise.all([
    si.currentLoad().catch(() => null),
    si.mem().catch(() => null),
    si.fsSize().catch(() => []),
    si.battery().catch(() => null),
    si.graphics().catch(() => null),
  ]);

  let rx = 0;
  let tx = 0;
  try {
    const iface = await resolveIface();
    if (iface) {
      const stats = await si.networkStats(iface);
      rx = Math.max(0, stats[0]?.rx_sec ?? 0);
      tx = Math.max(0, stats[0]?.tx_sec ?? 0);
    }
  } catch {
    rx = 0;
    tx = 0;
  }

  const disk = Array.isArray(fsSize) && fsSize.length > 0 ? fsSize[0].use : null;
  const hasBattery = !!battery && battery.hasBattery && Number.isFinite(battery.percent);
  const controllers = graphics?.controllers ?? [];
  const gpu =
    controllers.find((item) => typeof item.utilizationGpu === 'number' && item.utilizationGpu >= 0) ??
    controllers.find((item) => (item.memoryTotal ?? 0) > 0) ??
    controllers[0] ??
    null;
  const gpuUse =
    gpu && typeof gpu.utilizationGpu === 'number' && Number.isFinite(gpu.utilizationGpu)
      ? Math.round(gpu.utilizationGpu)
      : null;
  const gpuMemUsed =
    gpu && typeof gpu.memoryUsed === 'number' && Number.isFinite(gpu.memoryUsed) && gpu.memoryUsed > 0
      ? Math.round(gpu.memoryUsed * 1024 * 1024)
      : null;
  const gpuMemTotal =
    gpu && typeof gpu.memoryTotal === 'number' && Number.isFinite(gpu.memoryTotal) && gpu.memoryTotal > 0
      ? Math.round(gpu.memoryTotal * 1024 * 1024)
      : null;

  return {
    cpu: Number.isFinite(load?.currentLoad) ? Math.round(load!.currentLoad) : 0,
    memUsed: mem ? mem.active ?? mem.total - mem.available : 0,
    memTotal: mem ? mem.total : 0,
    diskUse: disk === null ? null : Math.round(disk),
    netRx: rx,
    netTx: tx,
    gpuUse,
    gpuMemUsed,
    gpuMemTotal,
    gpuName: gpu?.model ?? null,
    battery: hasBattery ? Math.round(battery!.percent) : null,
    uptime: Math.round(si.time().uptime),
    ts: Date.now(),
  };
}
