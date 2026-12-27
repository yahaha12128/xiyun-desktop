export type DataKey = 'system' | 'weather' | 'apps';

/** 桌面同步来的条目种类：快捷方式 / 文件 / 文件夹 / 系统内置应用 */
export type AppKind = 'shortcut' | 'file' | 'dir' | 'system';

export interface AppInfo {
  id: string;
  name: string;
  path: string;
  type: AppKind;
  /** 主进程提取的原应用图标（PNG data URL），提取失败为 null */
  icon?: string | null;
  /** 用户手动添加的应用：不随桌面同步被删除 */
  manual?: boolean;
}

export interface SystemData {
  cpu: number;
  memUsed: number;
  memTotal: number;
  diskUse: number | null;
  netRx: number;
  netTx: number;
  /** GPU 使用率（%）；读不到为 null */
  gpuUse?: number | null;
  /** 显存已用 / 总量（字节） */
  gpuMemUsed?: number | null;
  gpuMemTotal?: number | null;
  gpuName?: string | null;
  battery: number | null;
  uptime: number;
  ts: number;
}

export interface WeatherDay {
  /** 本地日期 YYYY-MM-DD */
  date: string;
  code: number;
  text: string;
  high: number;
  low: number;
  /** 日出 / 日落（本地时间 HH:MM，可选） */
  sunrise?: string;
  sunset?: string;
  /** 当日最大降水概率（%，可选） */
  precip?: number;
}

export interface WeatherData {
  city: string;
  temp: number;
  code: number;
  text: string;
  high: number;
  low: number;
  updatedAt: number;
  /** 未来几天预报（Open-Meteo daily），旧数据可能没有 */
  forecast?: WeatherDay[];
  /** 空气质量（美国 AQI，Open-Meteo air-quality，可选） */
  aqi?: number | null;
}

/** 开始菜单里可固定的应用（轻量元数据；图标按需再取） */
export interface StartMenuApp {
  name: string;
  path: string;
}

/** 文件暂存区的文件 / 文件夹 */
export interface FileEntry {
  path: string;
  name: string;
  isDir: boolean;
}

export interface CaptureResult {
  dataUrl: string;
  width: number;
  height: number;
}

export interface ShotState {
  dataUrl: string;
  width: number;
  height: number;
  displayWidth: number;
  displayHeight: number;
  displayScale: number;
}

export interface OcrBox {
  text: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface TranslateShotEvent {
  ok: boolean;
  text?: string;
  error?: string;
  cancelled?: boolean;
  image?: string;
  width?: number;
  height?: number;
  cssWidth?: number;
  cssHeight?: number;
  screenX?: number;
  screenY?: number;
  displayX?: number;
  displayY?: number;
  lines?: OcrBox[];
  lang?: string;
}

export interface PythonEnvInfo {
  path: string;
  exists: boolean;
  defaultPath: string;
  error?: string;
}

export interface PdfToWordResult {
  ok: boolean;
  docxBase64?: string;
  error?: string;
}

export interface VaultEntry {
  id: string;
  name: string;
  username?: string;
  password: string;
  note?: string;
  createdAt: number;
  updatedAt: number;
}

export interface VaultPinStatus {
  set: boolean;
}
export interface VaultPinResult {
  ok: boolean;
  error?: string;
}

export interface VaultState {
  ok: boolean;
  entries: VaultEntry[];
  path: string;
  encrypted: boolean;
  error?: string;
}

export interface FxRatesResult {
  ok: boolean;
  base: string;
  rates: Record<string, number>;
  updated?: string;
  cached?: boolean;
  error?: string;
}

export interface RecordItem {
  name: string;
  path: string;
  url: string;
  size: number;
  createdAt: number;
  kind: 'video' | 'gif';
}

export interface RecordState {
  dir: string;
  defaultDir: string;
  items: RecordItem[];
}

export interface RecordSaveRequest {
  name: string;
  dataBase64: string;
  kind: 'video' | 'gif';
}

export interface RecordSaveResult {
  ok: boolean;
  item?: RecordItem;
  state?: RecordState;
  error?: string;
}

export interface RecordRegionEvent {
  cancelled?: boolean;
  x?: number;
  y?: number;
  w?: number;
  h?: number;
  displayWidth?: number;
  displayHeight?: number;
}

export interface OcrShotEvent {
  ok: boolean;
  text?: string;
  error?: string;
  cancelled?: boolean;
}

export interface TranslateShotResultPayload {
  image: string;
  x: number;
  y: number;
  w: number;
  h: number;
  lines: Array<OcrBox & { translated: string }>;
}

export interface LiveLine {
  id: number;
  original: string;
  translated: string;
}

export type LiveEvent = { type: 'line'; line: LiveLine } | { type: 'clear' };

export interface TranslateVoiceResult {
  ok: boolean;
  text: string;
  error?: string;
}


export interface OcrResult {
  ok: boolean;
  text: string;
  error?: string;
  lines?: OcrBox[];
}
export interface TranslateResult {
  ok: boolean;
  text: string;
  error?: string;
}
export interface DirEntry {
  path: string;
  name: string;
  size: number;
  isDir: boolean;
}
export interface FileScanItem {
  path: string;
  name: string;
  size: number;
}
export interface DupGroup {
  hash: string;
  size: number;
  files: FileScanItem[];
}
export interface FileScanResult {
  root: string;
  large: FileScanItem[];
  duplicates: DupGroup[];
}
export interface SaveDataRequest {
  name: string;
  dataBase64: string;
  filters?: Array<{ name: string; extensions: string[] }>;
}
export interface BatchRenamePair {
  from: string;
  to: string;
}
export interface BatchRenameResult {
  ok: boolean;
  renamed: number;
  error?: string;
}
export interface ArchiveResult {
  ok: boolean;
  message: string;
  path?: string;
}
export interface PdfMergeRequest {
  paths: string[];
  name?: string;
}
export interface PdfSplitRequest {
  path: string;
  ranges: string;
}
export interface PdfResult {
  ok: boolean;
  message: string;
  paths?: string[];
}
export interface NetProbeRequest {
  op: 'ping' | 'dns';
  host: string;
}
export interface NetProbeResult {
  ok: boolean;
  output: string;
}
export interface LanTransferInfo {
  ok: boolean;
  url?: string;
  code?: string;
  folder?: string;
  error?: string;
}
export interface FileReadResult {
  base64: string;
  name: string;
}
export interface FileLockProcess {
  pid: number;
  name: string;
}
export interface FileLockResult {
  ok: boolean;
  processes: FileLockProcess[];
  message?: string;
}
export interface TranscodeRequest {
  op: 'compress' | 'gif' | 'audio' | 'gifcompress';
  path: string;
}
export interface LongShotRequest {
  /** 归一化 0–1 的屏幕区域 */
  rect: { x: number; y: number; w: number; h: number };
  frames: number;
}
export interface LongShotResult {
  ok: boolean;
  frames: string[];
  error?: string;
}
export interface AiChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}
export interface AiCompleteRequest {
  baseUrl: string;
  model: string;
  apiKey: string;
  messages: AiChatMessage[];
  /** 可选：给视觉模型附带的截图 data URL（data:image/...） */
  imageDataUrl?: string;
}
export interface AiCompleteResult {
  ok: boolean;
  text: string;
  error?: string;
}
export interface AiStreamRequest extends AiCompleteRequest {
  requestId: string;
}
export interface AiStreamEvent {
  requestId: string;
  delta?: string;
  done?: boolean;
  error?: string;
}

/** 剪贴板里的图片（缩略图 data URL，JPEG，用于历史记录回填；hash 表示图片内容是否变化） */
export interface ClipboardImage {
  hash: string;
  dataUrl: string;
  width: number;
  height: number;
}

export interface DataSnapshot {
  system: SystemData | null;
  weather: WeatherData | null;
  apps: AppInfo[];
}

/** 面板宽度档位：窄（更紧凑）/ 标准（屏宽 1/4）/ 宽（屏宽 1/3） */
export type PanelWidth = 'compact' | 'standard' | 'wide';

/** 贴边方向：左缘 / 右缘 */
export type PanelEdge = 'left' | 'right';

/** 可选的显示器（给设置页的下拉框用） */
export interface DisplayInfo {
  id: string;
  label: string;
  primary: boolean;
  width: number;
  height: number;
}

/** 侧拉面板的几何信息：高度铺满工作区；收起后只剩贴边的细条 */
export interface PanelInfo {
  /** 展开时的宽度 */
  width: number;
  height: number;
  /** 贴边隐藏收起后的宽度 */
  collapsedWidth: number;
  collapsed: boolean;
  /** 当前宽度档位 */
  widthMode: PanelWidth;
  /** 当前贴边方向 */
  edge?: PanelEdge;
  /** 当前所在显示器 id（空 = 跟随主屏） */
  displayId?: string;
}

/** 应用级偏好（由主进程持久化在 userData/prefs.json） */
export interface AppPrefs {
  panelWidth: PanelWidth;
  /** 天气城市（中文名）；空字符串表示默认北京 */
  weatherCity: string;
  /** 贴左缘还是右缘 */
  panelEdge: PanelEdge;
  /** 目标显示器 id；空字符串 = 主屏 */
  displayId: string;
  /** 每块显示器各自记住的面板宽度 / 贴边方向（键为实际显示器 id） */
  displayProfiles?: Record<string, { panelWidth: PanelWidth; panelEdge: PanelEdge }>;
}

/** 应用级状态：版本号与开机自启开关 */
export interface AppStatus {
  version: string;
  autoStart: boolean;
  testMode?: boolean;
}

/** 渲染进程同步给托盘的菜单勾选状态 */
export interface TraySync {
  editMode: boolean;
}

/** 系统媒体键：由主进程发送到当前前台媒体应用 */
export type MediaKey = 'playpause' | 'next' | 'prev' | 'mute' | 'volup' | 'voldown';

/** 白名单化的系统动作，渲染进程只能传这些标识，主进程不接受任意命令 */
export type SystemAction =
  | { action: 'lock' }
  | { action: 'sleep' }
  | { action: 'shutdown' }
  | { action: 'restart' }
  | { action: 'recycle' }
  | { action: 'taskmgr' }
  | { action: 'settings' }
  | { action: 'media'; key: MediaKey };

/** 系统主音量操作（滑块 / 静音） */
export type AudioRequest =
  | { op: 'get' }
  | { op: 'set'; volume: number; muted?: boolean }
  | { op: 'mute'; muted: boolean }
  | { op: 'toggle-mute' };

export interface AudioState {
  ok: boolean;
  /** 0–100 */
  volume: number;
  muted: boolean;
}

/** 屏幕亮度操作（笔记本内置屏；桌面机无亮度设备时 ok=false） */
export type BrightnessRequest =
  | { op: 'get' }
  | { op: 'set'; level: number };

export interface BrightnessState {
  ok: boolean;
  /** 0–100 */
  level: number;
}

/** 系统深浅色主题（切换 Windows 应用主题） */
export type ThemeRequest = { op: 'get' } | { op: 'set'; dark: boolean };

export interface SystemThemeState {
  ok: boolean;
  /** true = 深色，false = 浅色 */
  dark: boolean;
}

/** 系统正在播放的媒体信息（Windows SMTC；没有会话或读不到时 hasSession = false） */
export interface SystemMediaState {
  ok: boolean;
  hasSession: boolean;
  title: string;
  artist: string;
  album: string;
  /** 来源应用（如 Spotify.exe / chrome.exe） */
  app: string;
  playing: boolean;
  /** 当前播放位置 / 总时长（秒；SMTC 读不到时为 0） */
  positionSec: number;
  durationSec: number;
}

/** 系统通知（日程提醒走静默通知，不发声） */
export interface NotifyRequest {
  title: string;
  body: string;
}

/** 主进程（托盘菜单 / 全局快捷键）→ 渲染进程的指令 */
export type ShellCommand =
  | { type: 'set-edit'; value: boolean }
  | { type: 'set-auto-start'; value: boolean }
  | { type: 'open-settings'; tab?: 'appearance' | 'behavior' | 'ai' | 'shortcuts' | 'data' | 'about' }
  | { type: 'toggle-search' }
  | { type: 'sync-desktop' }
  | { type: 'run-plugin'; pluginId: string }
  | { type: 'toggle-mute' }
  | { type: 'update-status'; status: 'available' | 'downloaded' | 'error'; version?: string; message?: string }
  | { type: 'open-tools' };

export interface IpcRequestMap {
  'layout:load': void;
  'layout:save': unknown;
  'layout:export': unknown;
  'layout:import': void;
  'layout:backup-corrupt': void;
  'apps:launch': string;
  'apps:rescan': void;
  'apps:reveal': string;
  'apps:pick': void;
  'apps:icons': string[];
  'apps:start-menu': void;
  'apps:resolve-paths': string[];
  'files:pick': void;
  'files:info': string[];
  'clipboard:read': void;
  'clipboard:write': string;
  'clipboard:image-hash': void;
  'clipboard:read-image': void;
  'clipboard:write-image': string;
  'clipboard:restore-image': string;
  'files:start-drag': string;
  'data:snapshot': void;
  'panel:info': void;
  'panel:set-collapsed': boolean;
  'panel:set-width': PanelWidth;
  'panel:set-edge': PanelEdge;
  'panel:set-display': string;
  'displays:list': void;
  'app:prefs': void;
  'weather:set-city': string;
  'weather:refresh': void;
  'weather:locate': void;
  'backup:auto': unknown;
  'wallpaper:pick': void;
  'app:status': void;
  'app:set-auto-start': boolean;
  'tray:sync': TraySync;
  'system:action': SystemAction;
  'desktop:set-icons-hidden': boolean;
  'system:audio': AudioRequest;
  'system:brightness': BrightnessRequest;
  'system:theme': ThemeRequest;
  'system:media-info': void;
  'system:media-seek': number;
  'system:media-art': void;
  'app:notify': NotifyRequest;
  'app:set-fullscreen-guard': boolean;
  'shell:open-external': string;
  'capture:screen': void;
  'shot:overlay': void;
  'shot:state': void;
  'shot:close': void;
  'shot:capture': { x: number; y: number; w: number; h: number; viewportWidth: number; viewportHeight: number };
  'capture:long': LongShotRequest;
  'capture:pin': { dataUrl: string; width: number; height: number };
  'ocr:recognize': { dataUrl: string };
  'translate:text': { text: string; from: string; to: string };
  'translate:ocr-shot': { lang?: string };
  'translate:result-open': TranslateShotResultPayload;
  'translate:result-state': void;
  'translate:result-close': void;
  'translate:live-start': { target?: string };
  'translate:live-interactive': boolean;
  'translate:live-close': void;
  'translate:live-move': { x: number; y: number };
  'translate:live-resize': { width: number; height: number };
  'translate:live-meta': void;
  'translate:live-audio': { audioBase64: string; lang?: string };
  'translate:live-show': { id?: number; original: string; translated: string };
  'translate:live-stop': void;
  'translate:live-state': void;
  'translate:voice': { audioBase64: string; mime?: string; lang?: string };
  'record:list': void;
  'record:set-dir': { dir?: string };
  'record:save': RecordSaveRequest;
  'record:delete': { name: string };
  'record:select-region': void;
  'ocr:shot': void;
  'files:save': SaveDataRequest;
  'dir:pick': void;
  'dir:open': string;
  'dir:list': string;
  'dir:scan': string;
  'vault:load': void;
  'vault:save': VaultEntry[];
  'fx:rates': void;
  'pdf:to-word': { pdfBase64: string; name?: string; ocr?: boolean };
  'python:get': void;
  'python:set': { path: string };
  'vault:pin-status': void;
  'vault:pin-set': string;
  'vault:pin-verify': string;
  'files:hash': string[];
  'files:batch-rename': BatchRenamePair[];
  'archive:zip': { op: 'compress' | 'extract' };
  'pdf:merge': PdfMergeRequest;
  'pdf:split': PdfSplitRequest;
  'net:probe': NetProbeRequest;
  'lan:start': void;
  'lan:stop': void;
  'lan:status': void;
  'files:read': string;
  'files:lock-info': string;
  'media:transcode': TranscodeRequest;
  'files:search': string;
  'shortcuts:apply': Record<string, string>;
  'ai:complete': AiCompleteRequest;
  'app:update-check': string;
  'app:update-install': void;
  'ai:stream': AiStreamRequest;
  'secret:get': void;
  'secret:set': string;
  'secret:encrypt': string;
  'secret:decrypt': string;
}

export interface IpcResponseMap {
  'layout:load': unknown;
  'layout:save': boolean;
  'layout:export': string | null;
  'layout:import': unknown | null;
  'layout:backup-corrupt': string | null;
  'apps:launch': boolean;
  'apps:rescan': boolean;
  'apps:reveal': boolean;
  'apps:pick': AppInfo[];
  'apps:icons': Record<string, string | null>;
  'apps:start-menu': StartMenuApp[];
  'apps:resolve-paths': AppInfo[];
  'files:pick': FileEntry[];
  'files:info': FileEntry[];
  'clipboard:read': string;
  'clipboard:write': boolean;
  'clipboard:image-hash': string | null;
  'clipboard:read-image': ClipboardImage | null;
  'clipboard:write-image': boolean;
  'clipboard:restore-image': boolean;
  'files:start-drag': boolean;
  'data:snapshot': DataSnapshot;
  'panel:info': PanelInfo;
  'panel:set-collapsed': PanelInfo;
  'panel:set-width': PanelInfo;
  'panel:set-edge': PanelInfo;
  'panel:set-display': PanelInfo;
  'displays:list': DisplayInfo[];
  'app:prefs': AppPrefs;
  'weather:set-city': WeatherData | null;
  'weather:refresh': WeatherData | null;
  'weather:locate': WeatherData | null;
  'backup:auto': string | null;
  'wallpaper:pick': string | null;
  'app:status': AppStatus;
  'app:set-auto-start': boolean;
  'tray:sync': void;
  'system:action': boolean;
  'desktop:set-icons-hidden': boolean;
  'system:audio': AudioState;
  'system:brightness': BrightnessState;
  'system:theme': SystemThemeState;
  'system:media-info': SystemMediaState;
  'system:media-seek': boolean;
  'system:media-art': string | null;
  'app:notify': boolean;
  'app:set-fullscreen-guard': boolean;
  'shell:open-external': boolean;
  'capture:screen': CaptureResult | null;
  'shot:overlay': boolean;
  'shot:state': ShotState | null;
  'shot:close': boolean;
  'shot:capture': boolean;
  'capture:long': LongShotResult;
  'capture:pin': boolean;
  'ocr:recognize': OcrResult;
  'translate:text': TranslateResult;
  'translate:ocr-shot': boolean;
  'translate:voice': TranslateVoiceResult;
  'translate:result-open': boolean;
  'translate:result-state': TranslateShotResultPayload | null;
  'translate:result-close': boolean;
  'translate:live-start': boolean;
  'translate:live-interactive': boolean;
  'translate:live-close': boolean;
  'translate:live-move': boolean;
  'translate:live-resize': boolean;
  'translate:live-meta': { target: string };
  'translate:live-audio': TranslateVoiceResult;
  'translate:live-show': boolean;
  'translate:live-stop': boolean;
  'translate:live-state': LiveLine[];
  'record:list': RecordState;
  'record:set-dir': RecordState;
  'record:save': RecordSaveResult;
  'record:delete': RecordState;
  'record:select-region': boolean;
  'ocr:shot': boolean;
  'files:save': string | null;
  'dir:pick': string | null;
  'dir:open': boolean;
  'dir:list': DirEntry[];
  'dir:scan': FileScanResult;
  'vault:load': VaultState;
  'vault:save': VaultState;
  'fx:rates': FxRatesResult;
  'pdf:to-word': PdfToWordResult;
  'python:get': PythonEnvInfo;
  'python:set': PythonEnvInfo;
  'vault:pin-status': VaultPinStatus;
  'vault:pin-set': VaultPinResult;
  'vault:pin-verify': VaultPinResult;
  'files:hash': Array<FileScanItem & { hash: string | null }>;
  'files:batch-rename': BatchRenameResult;
  'archive:zip': ArchiveResult;
  'pdf:merge': PdfResult;
  'pdf:split': PdfResult;
  'net:probe': NetProbeResult;
  'lan:start': LanTransferInfo;
  'lan:stop': LanTransferInfo;
  'lan:status': LanTransferInfo;
  'files:read': FileReadResult | null;
  'files:lock-info': FileLockResult;
  'media:transcode': ArchiveResult;
  'files:search': FileScanItem[];
  'shortcuts:apply': Record<string, boolean>;
  'ai:complete': AiCompleteResult;
  'app:update-check': { ok: boolean; version?: string; error?: string };
  'app:update-install': boolean;
  'ai:stream': AiCompleteResult;
  'secret:get': string;
  'secret:set': boolean;
  'secret:encrypt': string;
  'secret:decrypt': string;
}

export type IpcChannel = keyof IpcResponseMap;

export const IPC_CHANNELS: IpcChannel[] = [
  'layout:load',
  'layout:save',
  'layout:export',
  'layout:import',
  'layout:backup-corrupt',
  'apps:launch',
  'apps:rescan',
  'apps:reveal',
  'apps:pick',
  'apps:icons',
  'apps:start-menu',
  'apps:resolve-paths',
  'files:pick',
  'files:info',
  'clipboard:read',
  'clipboard:write',
  'clipboard:image-hash',
  'clipboard:read-image',
  'clipboard:write-image',
  'clipboard:restore-image',
  'files:start-drag',
  'data:snapshot',
  'panel:info',
  'panel:set-collapsed',
  'panel:set-width',
  'panel:set-edge',
  'panel:set-display',
  'displays:list',
  'app:prefs',
  'weather:set-city',
  'weather:refresh',
  'weather:locate',
  'backup:auto',
  'wallpaper:pick',
  'app:status',
  'app:set-auto-start',
  'tray:sync',
  'system:action',
  'desktop:set-icons-hidden',
  'system:audio',
  'system:brightness',
  'system:theme',
  'system:media-info',
  'system:media-seek',
  'system:media-art',
  'app:notify',
  'app:set-fullscreen-guard',
  'shell:open-external',
  'capture:screen',
  'shot:overlay',
  'shot:state',
  'shot:close',
  'shot:capture',
  'capture:long',
  'capture:pin',
  'ocr:recognize',
  'translate:text',
  'translate:ocr-shot',
  'translate:voice',
  'translate:result-open',
  'translate:result-state',
  'translate:result-close',
  'translate:live-start',
  'translate:live-interactive',
  'translate:live-close',
  'translate:live-move',
  'translate:live-resize',
  'translate:live-meta',
  'translate:live-audio',
  'translate:live-show',
  'translate:live-stop',
  'translate:live-state',
  'record:list',
  'record:set-dir',
  'record:save',
  'record:delete',
  'record:select-region',
  'ocr:shot',
  'files:save',
  'dir:pick',
  'dir:open',
  'dir:list',
  'dir:scan',
  'vault:load',
  'vault:save',
  'fx:rates',
  'pdf:to-word',
  'python:get',
  'python:set',
  'vault:pin-status',
  'vault:pin-set',
  'vault:pin-verify',
  'files:hash',
  'files:batch-rename',
  'archive:zip',
  'pdf:merge',
  'pdf:split',
  'net:probe',
  'lan:start',
  'lan:stop',
  'lan:status',
  'files:read',
  'files:lock-info',
  'media:transcode',
  'files:search',
  'shortcuts:apply',
  'ai:complete',
  'app:update-check',
  'app:update-install',
  'ai:stream',
  'secret:get',
  'secret:set',
  'secret:encrypt',
  'secret:decrypt',
];

export const DATA_EVENT = 'data:update';
export const SHELL_EVENT = 'shell:command';
export const PANEL_EVENT = 'panel:update';
export const AI_STREAM_EVENT = 'ai:stream-event';
export const RECORD_REGION_EVENT = 'record:region-event';
export const OCR_SHOT_EVENT = 'ocr:shot-event';
export const TRANSLATE_SHOT_EVENT = 'translate:shot-event';
export const LIVE_EVENT = 'translate:live-event';
export const LIVE_CLOSED_EVENT = 'translate:live-closed';
export interface DesktopApi {
  kind: 'electron' | 'mock';
  invoke<K extends IpcChannel>(channel: K, arg?: IpcRequestMap[K]): Promise<IpcResponseMap[K]>;
  onData(cb: (snapshot: DataSnapshot) => void): () => void;
  onShell(cb: (command: ShellCommand) => void): () => void;
  onPanel(cb: (info: PanelInfo) => void): () => void;
  onAiStream(cb: (event: AiStreamEvent) => void): () => void;
  onRecordRegion(cb: (event: RecordRegionEvent) => void): () => void;
  onOcrShot(cb: (event: OcrShotEvent) => void): () => void;
  onTranslateShot(cb: (event: TranslateShotEvent) => void): () => void;
  onLiveEvent(cb: (event: LiveEvent) => void): () => void;
  onLiveClosed(cb: () => void): () => void;
  /** 拖入文件时拿本地路径（Electron webUtils；浏览器 mock 返回空串） */
  pathForFile?: (file: File) => string;
}
