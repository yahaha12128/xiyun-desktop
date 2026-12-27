import type {
  AppInfo,
  DataSnapshot,
  DesktopApi,
  PanelInfo,
  SystemData,
  WeatherData,
} from '@shared/ipc';

const LAYOUT_KEY = 'fudao.mock.layout';

const DEMO_APPS: AppInfo[] = [
  { id: 'sys:计算器', name: '计算器', path: 'mock://calc', type: 'system', icon: null },
  { id: 'sys:记事本', name: '记事本', path: 'mock://notepad', type: 'system', icon: null },
  { id: 'sys:画图', name: '画图', path: 'mock://paint', type: 'system', icon: null },
  { id: 'sys:文件资源管理器', name: '文件资源管理器', path: 'mock://explorer', type: 'system', icon: null },
  { id: 'sys:任务管理器', name: '任务管理器', path: 'mock://taskmgr', type: 'system', icon: null },
  { id: 'desk:a1', name: '微信', path: 'mock://wechat', type: 'shortcut', icon: null },
  { id: 'desk:a2', name: '浏览器', path: 'mock://browser', type: 'shortcut', icon: null },
  { id: 'desk:a3', name: 'VS Code', path: 'mock://vscode', type: 'shortcut', icon: null },
  { id: 'desk:a4', name: '终端', path: 'mock://terminal', type: 'shortcut', icon: null },
  { id: 'desk:a5', name: '音乐', path: 'mock://music', type: 'shortcut', icon: null },
  { id: 'desk:a6', name: '游戏', path: 'mock://game', type: 'shortcut', icon: null },
  { id: 'desk:f1', name: '工作', path: 'mock://work', type: 'dir', icon: null },
  { id: 'desk:f2', name: '2026 年度规划.docx', path: 'mock://doc', type: 'file', icon: null },
  { id: 'desk:f3', name: '预算表.xlsx', path: 'mock://sheet', type: 'file', icon: null },
  { id: 'desk:f4', name: '设计稿.png', path: 'mock://png', type: 'file', icon: null },
];

const WEATHER: WeatherData = {
  city: '北京',
  temp: 26,
  code: 2,
  text: '多云',
  high: 28,
  low: 18,
  updatedAt: Date.now(),
};

const startedAt = Date.now();
const subscribers = new Set<(snapshot: DataSnapshot) => void>();
const panelSubscribers = new Set<(info: PanelInfo) => void>();
let timer: number | null = null;
let mockAudio = { ok: true, volume: 60, muted: false };
let mockPanel: PanelInfo = {
  width: 480,
  height: 860,
  collapsedWidth: 10,
  collapsed: false,
  widthMode: 'standard',
  edge: 'right',
  displayId: '1',
};
let mockPrefs = {
  panelWidth: 'standard' as PanelInfo['widthMode'],
  weatherCity: '',
  panelEdge: 'right' as 'left' | 'right',
  displayId: '',
};

function buildSystem(): SystemData {
  const t = (Date.now() - startedAt) / 1000;
  return {
    cpu: Math.round(30 + 14 * Math.sin(t / 5) + 6 * Math.sin(t / 1.7)),
    memUsed: (9.8 + 0.5 * Math.sin(t / 9)) * 1024 ** 3,
    memTotal: 16 * 1024 ** 3,
    diskUse: 46,
    netRx: Math.max(0, 220 * 1024 + 180 * 1024 * Math.sin(t / 2)),
    netTx: Math.max(0, 48 * 1024 + 30 * 1024 * Math.cos(t / 3)),
    battery: 86,
    uptime: 3600 * 5 + Math.floor(t),
    ts: Date.now(),
  };
}

let snapshot: DataSnapshot = {
  system: buildSystem(),
  weather: WEATHER,
  apps: DEMO_APPS,
};

function tick(): void {
  snapshot = { system: buildSystem(), weather: WEATHER, apps: DEMO_APPS };
  subscribers.forEach((cb) => cb(snapshot));
}

function ensureTicker(): void {
  if (timer !== null) return;
  tick();
  timer = window.setInterval(tick, 1000);
}

const invoke = (async (channel: string, arg?: unknown): Promise<unknown> => {
  switch (channel) {
    case 'layout:load': {
      try {
        const raw = localStorage.getItem(LAYOUT_KEY);
        return raw ? JSON.parse(raw) : null;
      } catch {
        return null;
      }
    }
    case 'layout:save': {
      try {
        localStorage.setItem(LAYOUT_KEY, JSON.stringify(arg));
        return true;
      } catch {
        return false;
      }
    }
    case 'apps:launch': {
      console.info('[mock] launch:', arg);
      return true;
    }
    case 'apps:rescan': {
      snapshot = { ...snapshot, apps: DEMO_APPS };
      subscribers.forEach((cb) => cb(snapshot));
      return true;
    }
    case 'apps:reveal':
      return true;
    case 'apps:pick':
      return [];
    case 'apps:icons':
      return {};
    case 'apps:start-menu':
      return [];
    case 'apps:resolve-paths':
      return [];
    case 'files:pick':
    case 'files:info':
      return [];
    case 'clipboard:read':
      return '';
    case 'clipboard:write':
      return true;
    case 'clipboard:image-hash':
      return null;
    case 'clipboard:read-image':
      return null;
    case 'clipboard:write-image':
      return true;
    case 'clipboard:restore-image':
      return true;
    case 'files:start-drag':
      return true;
    case 'system:media-art':
      return null;
    case 'shot:overlay':
      return false;
    case 'shot:state':
      return null;
    case 'shot:close':
      return true;
    case 'shot:capture':
      return false;
    case 'capture:screen':
      return null;
    case 'capture:long':
      return { ok: false, frames: [], error: '仅桌面版支持自动截长图' };
    case 'capture:pin':
      return true;
    case 'ocr:recognize':
      return { ok: false, text: '', error: '仅桌面版支持 OCR' };
    case 'translate:ocr-shot':
      return false;
    case 'ocr:shot':
      return false;
    case 'record:select-region':
      return false;
    case 'record:list':
      return { dir: '', defaultDir: '', items: [] };
    case 'record:set-dir':
      return { dir: '', defaultDir: '', items: [] };
    case 'record:save':
      return { ok: false, error: '仅桌面版支持录屏' };
    case 'record:delete':
      return { dir: '', defaultDir: '', items: [] };
    case 'translate:result-open':
      return false;
    case 'translate:result-state':
      return null;
    case 'translate:result-close':
      return true;
    case 'translate:live-start':
      return false;
    case 'translate:live-interactive':
      return false;
    case 'translate:live-close':
      return true;
    case 'translate:live-move':
      return true;
    case 'translate:live-resize':
      return true;
    case 'translate:live-meta':
      return { target: '中文' };
    case 'translate:live-audio':
      return { ok: false, text: '', error: '仅桌面版支持实时翻译' };
    case 'translate:live-show':
      return false;
    case 'translate:live-stop':
      return true;
    case 'translate:live-state':
      return [];
    case 'translate:voice':
      return { ok: false, text: '', error: '仅桌面版支持语音翻译' };
    case 'translate:text':
      return { ok: false, text: '', error: '仅桌面版支持翻译' };
    case 'files:save':
      return null;
    case 'dir:pick':
      return null;
    case 'dir:open':
      return true;
    case 'dir:list':
      return [];
    case 'vault:load':
    case 'vault:save':
      return { ok: false, entries: [], path: '', encrypted: false, error: '仅桌面版支持密码本' };
    case 'fx:rates':
      return { ok: false, base: 'USD', rates: {}, error: '仅桌面版支持汇率' };
    case 'pdf:to-word':
      return { ok: false, error: '仅桌面版支持 PDF 转 Word' };
    case 'python:get':
    case 'python:set':
      return { path: '', exists: false, defaultPath: '' };
    case 'vault:pin-status':
      return { set: false };
    case 'vault:pin-set':
    case 'vault:pin-verify':
      return { ok: true };
    case 'dir:scan':
      return { root: '', large: [], duplicates: [] };
    case 'files:hash':
      return [];
    case 'files:batch-rename':
      return { ok: true, renamed: 0 };
    case 'archive:zip':
      return { ok: false, message: '仅桌面版支持压缩包' };
    case 'pdf:merge':
    case 'pdf:split':
      return { ok: false, message: '仅桌面版支持 PDF' };
    case 'net:probe':
      return { ok: false, output: '仅桌面版支持网络工具' };
    case 'lan:start':
    case 'lan:stop':
    case 'lan:status':
      return { ok: false, error: '仅桌面版支持局域网快传' };
    case 'files:read':
      return null;
    case 'files:lock-info':
      return { ok: false, processes: [], message: '仅桌面版支持文件占用查询' };
    case 'media:transcode':
      return { ok: false, message: '仅桌面版支持转码' };
    case 'files:search':
      return [];
    case 'shortcuts:apply':
      return { toggle: true, screenshot: true, record: true, mute: true };
    case 'ai:complete':
      return { ok: false, text: '', error: '仅桌面版支持 AI 调用' };
    case 'app:update-check':
      return { ok: false, error: '仅安装版支持自动更新' };
    case 'app:update-install':
      return false;
    case 'ai:stream':
      return { ok: false, text: '', error: '仅桌面版支持 AI 流式对话' };
    case 'secret:get':
      return '';
    case 'secret:set':
      return false;
    case 'secret:encrypt':
      return '';
    case 'secret:decrypt':
      return '';
    case 'weather:locate':
      return snapshot.weather;
    case 'backup:auto':
      return null;
    case 'system:media-seek':
      return true;
    case 'data:snapshot':
      return snapshot;
    case 'panel:info':
      return mockPanel;
    case 'panel:set-collapsed': {
      mockPanel = { ...mockPanel, collapsed: Boolean(arg) };
      panelSubscribers.forEach((cb) => cb(mockPanel));
      return mockPanel;
    }
    case 'panel:set-width': {
      const mode = arg === 'compact' || arg === 'wide' ? (arg as PanelInfo['widthMode']) : 'standard';
      mockPrefs = { ...mockPrefs, panelWidth: mode };
      mockPanel = {
        ...mockPanel,
        width: mode === 'compact' ? 384 : mode === 'wide' ? 640 : 480,
        widthMode: mode,
      };
      panelSubscribers.forEach((cb) => cb(mockPanel));
      return mockPanel;
    }
    case 'panel:set-edge': {
      mockPrefs = { ...mockPrefs, panelEdge: arg === 'left' ? 'left' : 'right' };
      mockPanel = { ...mockPanel, edge: mockPrefs.panelEdge };
      panelSubscribers.forEach((cb) => cb(mockPanel));
      return mockPanel;
    }
    case 'panel:set-display': {
      mockPrefs = { ...mockPrefs, displayId: typeof arg === 'string' ? arg : '' };
      mockPanel = { ...mockPanel, displayId: mockPrefs.displayId || '1' };
      panelSubscribers.forEach((cb) => cb(mockPanel));
      return mockPanel;
    }
    case 'displays:list':
      return [{ id: '1', label: '主屏（1920×1080）', primary: true, width: 1920, height: 1080 }];
    case 'app:prefs':
      return mockPrefs;
    case 'weather:refresh':
      return snapshot.weather;
    case 'weather:set-city': {
      const city = typeof arg === 'string' ? arg.trim().slice(0, 24) : '';
      mockPrefs = { ...mockPrefs, weatherCity: city };
      snapshot = {
        ...snapshot,
        weather: { ...WEATHER, city: city || WEATHER.city },
      };
      subscribers.forEach((cb) => cb(snapshot));
      return snapshot.weather;
    }
    case 'app:status':
      return { version: 'mock', autoStart: false, testMode: true };
    case 'app:set-auto-start':
      return Boolean(arg);
    case 'system:media-info':
      return { ok: true, hasSession: false, title: '', artist: '', album: '', app: '', playing: false, positionSec: 0, durationSec: 0 };
    case 'app:notify':
      return true;
    case 'app:set-fullscreen-guard':
      return Boolean(arg);
    case 'system:brightness':
      return { ok: false, level: 70 };
    case 'system:theme':
      return { ok: false, dark: false };
    case 'tray:sync':
      return undefined;
    case 'system:action':
    case 'desktop:set-icons-hidden':
      return true;
      console.info('[mock] system action:', arg);
      return true;
    case 'shell:open-external':
      console.info('[mock] open external:', arg);
      return true;
    case 'layout:export':
      return null;
    case 'layout:import':
      return null;
    case 'layout:backup-corrupt':
      return null;
    case 'wallpaper:pick':
      return null;
    case 'system:audio': {
      const req = (arg ?? { op: 'get' }) as { op: string; volume?: number; muted?: boolean };
      const prev = mockAudio;
      if (req.op === 'set' && typeof req.volume === 'number') {
        mockAudio = { ...prev, volume: Math.max(0, Math.min(100, Math.round(req.volume))) };
      } else if (req.op === 'mute') {
        mockAudio = { ...prev, muted: Boolean(req.muted) };
      } else if (req.op === 'toggle-mute') {
        mockAudio = { ...prev, muted: !prev.muted };
      }
      return mockAudio;
    }
    default:
      return undefined;
  }
}) as unknown as DesktopApi['invoke'];

export function createMockApi(): DesktopApi {
  return {
    kind: 'mock',
    invoke,
    onData(cb) {
      subscribers.add(cb);
      ensureTicker();
      return () => {
        subscribers.delete(cb);
      };
    },
    onShell() {
      return () => undefined;
    },
    onPanel(cb) {
      panelSubscribers.add(cb);
      return () => {
        panelSubscribers.delete(cb);
      };
    },
    onAiStream() {
      return () => undefined;
    },
    onTranslateShot() {
      return () => undefined;
    },
    onLiveEvent() {
      return () => undefined;
    },
    onLiveClosed() {
      return () => undefined;
    },
    onRecordRegion() {
      return () => undefined;
    },
    onOcrShot() {
      return () => undefined;
    },
    pathForFile: () => '',
  };
}
