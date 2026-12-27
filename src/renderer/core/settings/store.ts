import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { PanelEdge, PanelWidth } from '@shared/ipc';
import type { BackupPrefs, BackupSettings } from '@shared/backup';
import { defaultWallpaper, type AccentKey, type ThemeMode, type WallpaperChoice } from '@/core/theme';

export type OpenMode = 'single' | 'double';

export type WorkTimeKey = 'workStart' | 'workLunchStart' | 'workLunchEnd' | 'workEnd';

interface SettingsState {
  autoStart: boolean;
  theme: ThemeMode;
  accent: AccentKey;
  /** 强调色跟随壁纸取色（自动挑最接近的预设强调色） */
  accentAuto: boolean;
  glassBlur: number;
  /** 全局快捷键（Electron accelerator 字符串，空串 = 不绑定） */
  shortcuts: { toggle: string; screenshot: string; record: string; mute: string };
  setShortcut: (action: keyof SettingsState['shortcuts'], value: string) => void;
  /** 最近一次向主进程注册全局快捷键的结果（不持久化） */
  shortcutStatus: Partial<Record<'toggle' | 'screenshot' | 'record' | 'mute', boolean>>;
  setShortcutStatus: (status: Record<string, boolean>) => void;
  /** 自动更新运行时状态（不持久化） */
  updateState: { status: 'idle' | 'available' | 'downloaded' | 'error'; version: string; message: string };
  setUpdateState: (patch: Partial<SettingsState['updateState']>) => void;
  /** 翻译等工具可选使用的 AI 接口（OpenAI 兼容，仅本地保存） */
  aiBaseUrl: string;
  aiModel: string;
  aiKey: string;
  setAiConfig: (patch: { baseUrl?: string; model?: string; key?: string }) => void;
  /** 自动更新源（指向 latest.yml 所在目录，如 https://example.com/fudao/） */
  updateFeedUrl: string;
  setUpdateFeedUrl: (url: string) => void;
  wallpaper: WallpaperChoice;
  /** 自定义壁纸（压缩后的 data URL） */
  wallpaperCustom: string | null;
  /** 面板宽度档位：窄 / 标准 / 宽（同时持久化到主进程 prefs.json） */
  panelWidth: PanelWidth;
  /** 天气城市（空 = 默认北京；同时持久化到主进程 prefs.json） */
  weatherCity: string;
  /** 面板贴左缘还是右缘（持久化在 prefs.json） */
  panelEdge: PanelEdge;
  /** 目标显示器 id（空 = 主屏，持久化在 prefs.json） */
  displayId: string;
  /** 工作时段：上午上班 / 中午下班 / 下午上班 / 晚上下班，HH:MM */
  workStart: string;
  workLunchStart: string;
  workLunchEnd: string;
  workEnd: string;
  /** 应用图标 / 九宫格的打开方式：单击或双击 */
  openMode: OpenMode;
  /** 贴边隐藏：鼠标移出面板后收成屏幕右缘的细条，移到右缘即可展开 */
  edgeHide: boolean;
  /** 隐藏 Windows 桌面图标：由汐云桌面的桌面流接管，退出应用时恢复 */
  hideDesktopIcons: boolean;
  /** 全屏应用避让：前台有全屏窗口时自动收起面板，离开全屏后恢复 */
  fullscreenAutoHide: boolean;
  setAutoStart: (value: boolean) => void;
  setTheme: (theme: ThemeMode) => void;
  setAccent: (accent: AccentKey) => void;
  setAccentAuto: (value: boolean) => void;
  setGlassBlur: (value: number) => void;
  setWallpaper: (wallpaper: WallpaperChoice) => void;
  setWallpaperCustom: (dataUrl: string | null) => void;
  setPanelWidth: (mode: PanelWidth) => void;
  setWeatherCity: (city: string) => void;
  setWorkTime: (key: WorkTimeKey, value: string) => void;
  setOpenMode: (mode: OpenMode) => void;
  setEdgeHide: (value: boolean) => void;
  setHideDesktopIcons: (value: boolean) => void;
  setFullscreenAutoHide: (value: boolean) => void;
  /** 主进程偏好回填（启动时调用，不反向触发 IPC） */
  hydratePrefs: (prefs: {
    panelWidth?: PanelWidth;
    weatherCity?: string;
    panelEdge?: PanelEdge;
    displayId?: string;
  }) => void;
  /** 导入备份时整块写回偏好（只覆盖备份里存在的字段） */
  applyBackup: (settings?: BackupSettings, prefs?: BackupPrefs) => void;
}

export const useSettingsStore = create<SettingsState>()(
  persist(
    (set) => ({
      autoStart: false,
      theme: 'system',
      accent: 'blue',
      accentAuto: false,
      glassBlur: 24,
      shortcuts: { toggle: 'Control+Alt+Space', screenshot: '', record: '', mute: '' },
      shortcutStatus: {},
      updateState: { status: 'idle', version: '', message: '' },
      setShortcutStatus: (status) => set({ shortcutStatus: status as SettingsState['shortcutStatus'] }),
      setUpdateState: (patch) => set((state) => ({ updateState: { ...state.updateState, ...patch } })),
      aiBaseUrl: 'https://api.deepseek.com/v1',
      aiModel: 'deepseek-chat',
      aiKey: '',
      updateFeedUrl: '',
      setUpdateFeedUrl: (url) => set({ updateFeedUrl: url.trim().slice(0, 300) }),
      setShortcut: (action, value) =>
        set((state) => ({ shortcuts: { ...state.shortcuts, [action]: value.trim().slice(0, 48) } })),
      setAiConfig: (patch) =>
        set((state) => ({
          aiBaseUrl: patch.baseUrl !== undefined ? patch.baseUrl.trim() : state.aiBaseUrl,
          aiModel: patch.model !== undefined ? patch.model.trim() : state.aiModel,
          aiKey: patch.key !== undefined ? patch.key.trim() : state.aiKey,
        })),
      wallpaper: defaultWallpaper(),
      wallpaperCustom: null,
      panelWidth: 'standard',
      weatherCity: '',
      panelEdge: 'right',
      displayId: '',
      workStart: '09:00',
      workLunchStart: '12:00',
      workLunchEnd: '13:30',
      workEnd: '18:00',
      openMode: 'single',
      edgeHide: true,
      hideDesktopIcons: true,
      fullscreenAutoHide: true,
      setAutoStart: (value) => set({ autoStart: value }),
      setTheme: (theme) => set({ theme }),
      setAccent: (accent) => set({ accent }),
      setAccentAuto: (accentAuto) => set({ accentAuto }),
      setGlassBlur: (value) => set({ glassBlur: Math.max(0, Math.min(40, Math.round(value))) }),
      setWallpaper: (wallpaper) => set({ wallpaper }),
      setWallpaperCustom: (dataUrl) =>
        set(dataUrl ? { wallpaperCustom: dataUrl, wallpaper: 'custom' } : { wallpaperCustom: null, wallpaper: defaultWallpaper() }),
      setPanelWidth: (panelWidth) => set({ panelWidth }),
      setWeatherCity: (weatherCity) => set({ weatherCity: weatherCity.trim().slice(0, 24) }),
      setWorkTime: (key, value) => set({ [key]: value } as Pick<SettingsState, WorkTimeKey>),
      setOpenMode: (openMode) => set({ openMode }),
      setEdgeHide: (edgeHide) => set({ edgeHide }),
      setHideDesktopIcons: (hideDesktopIcons) => set({ hideDesktopIcons }),
      setFullscreenAutoHide: (fullscreenAutoHide) => set({ fullscreenAutoHide }),
      hydratePrefs: (prefs) =>
        set((state) => ({
          panelWidth: prefs.panelWidth ?? state.panelWidth,
          weatherCity: prefs.weatherCity ?? state.weatherCity,
          panelEdge: prefs.panelEdge ?? state.panelEdge,
          displayId: prefs.displayId ?? state.displayId,
        })),
      applyBackup: (settings, prefs) =>
        set((state) => {
          const patch: Partial<SettingsState> = {};
          if (settings) {
            if (settings.theme !== undefined) patch.theme = settings.theme;
            if (settings.accent !== undefined) patch.accent = settings.accent;
            if (settings.accentAuto !== undefined) patch.accentAuto = settings.accentAuto;
            if (settings.glassBlur !== undefined) patch.glassBlur = settings.glassBlur;
            if (settings.wallpaper !== undefined) {
              const custom = settings.wallpaperCustom !== undefined ? settings.wallpaperCustom : state.wallpaperCustom;
              patch.wallpaper = settings.wallpaper === 'custom' && !custom ? state.wallpaper : settings.wallpaper;
              patch.wallpaperCustom = custom;
            } else if (settings.wallpaperCustom !== undefined) {
              patch.wallpaperCustom = settings.wallpaperCustom;
              if (!settings.wallpaperCustom && state.wallpaper === 'custom') patch.wallpaper = defaultWallpaper();
            }
            if (settings.workStart !== undefined) patch.workStart = settings.workStart;
            if (settings.workLunchStart !== undefined) patch.workLunchStart = settings.workLunchStart;
            if (settings.workLunchEnd !== undefined) patch.workLunchEnd = settings.workLunchEnd;
            if (settings.workEnd !== undefined) patch.workEnd = settings.workEnd;
            if (settings.openMode !== undefined) patch.openMode = settings.openMode;
            if (settings.edgeHide !== undefined) patch.edgeHide = settings.edgeHide;
            if (settings.fullscreenAutoHide !== undefined) patch.fullscreenAutoHide = settings.fullscreenAutoHide;
            if (settings.shortcuts) patch.shortcuts = settings.shortcuts;
            if (settings.aiBaseUrl !== undefined) patch.aiBaseUrl = settings.aiBaseUrl;
            if (settings.aiModel !== undefined) patch.aiModel = settings.aiModel;
            if (settings.updateFeedUrl !== undefined) patch.updateFeedUrl = settings.updateFeedUrl;
          }
          if (prefs?.panelWidth !== undefined) patch.panelWidth = prefs.panelWidth;
          if (prefs?.weatherCity !== undefined) patch.weatherCity = prefs.weatherCity.trim().slice(0, 24);
          if (prefs?.panelEdge !== undefined) patch.panelEdge = prefs.panelEdge;
          if (prefs?.displayId !== undefined) patch.displayId = prefs.displayId;
          return patch;
        }),
    }),
    {
      name: 'fudao.settings',
      // 自启状态以系统登录项为准，不写进本地缓存，避免与主进程状态不一致
      partialize: (state) => ({
        theme: state.theme,
        accent: state.accent,
        accentAuto: state.accentAuto,
        glassBlur: state.glassBlur,
        shortcuts: state.shortcuts,
        aiBaseUrl: state.aiBaseUrl,
        aiModel: state.aiModel,
        updateFeedUrl: state.updateFeedUrl,
        wallpaper: state.wallpaper,
        wallpaperCustom: state.wallpaperCustom,
        panelWidth: state.panelWidth,
        weatherCity: state.weatherCity,
        panelEdge: state.panelEdge,
        displayId: state.displayId,
        workStart: state.workStart,
        workLunchStart: state.workLunchStart,
        workLunchEnd: state.workLunchEnd,
        workEnd: state.workEnd,
        openMode: state.openMode,
        edgeHide: state.edgeHide,
        hideDesktopIcons: state.hideDesktopIcons,
        fullscreenAutoHide: state.fullscreenAutoHide,
      }),
    },
  ),
);
