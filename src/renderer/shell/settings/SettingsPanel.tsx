import { useEffect, useRef, useState } from 'react';
import type { KeyboardEvent as ReactKeyboardEvent } from 'react';
import type { DisplayInfo, PanelEdge, PanelWidth } from '@shared/ipc';
import { parseLayout } from '@shared/schema';
import { isBackupBundle, parseBackup } from '@shared/backup';
import { buildBackupBundle } from '@/core/backup/bundle';
import { APP_MILESTONE } from '@shared/version';
import { api } from '@/bridge/api';
import { useDataStore } from '@/bridge/data';
import { useAgendaStore } from '@/core/agenda/store';
import { DEFAULT_WORK_SCHEDULE, normalizeSchedule } from '@/core/home/workday';
import { useLayoutStore } from '@/core/layout/store';
import { useSettingsStore, type OpenMode } from '@/core/settings/store';
import {
  ACCENTS,
  WALLPAPERS,
  shrinkImageDataUrl,
  type AccentKey,
  type ThemeMode,
} from '@/core/theme';
import { useUiStore } from '@/core/ui/store';
import { ConfirmButton } from '@/ui/ConfirmButton';
import { useFocusTrap } from '@/ui/useFocusTrap';
import { toast } from '@/ui/toast';
import './settings.css';

type Tab = 'appearance' | 'behavior' | 'ai' | 'shortcuts' | 'data' | 'about';
type ShortcutAction = 'toggle' | 'screenshot' | 'record' | 'mute';

const TABS: Array<{ id: Tab; label: string; title: string }> = [
  { id: 'appearance', label: '外观', title: '外观与壁纸' },
  { id: 'behavior', label: '面板', title: '面板与行为' },
  { id: 'ai', label: '翻译接口', title: '翻译与 AI 接口' },
  { id: 'shortcuts', label: '快捷键', title: '快捷键与手势' },
  { id: 'data', label: '数据', title: '数据与备份' },
  { id: 'about', label: '关于', title: '关于汐云' },
];

const WIDTH_OPTIONS: Array<{ value: PanelWidth; label: string }> = [
  { value: 'compact', label: '窄' },
  { value: 'standard', label: '标准' },
  { value: 'wide', label: '宽' },
];

const WIDTH_LABEL: Record<PanelWidth, string> = {
  compact: '窄',
  standard: '标准',
  wide: '宽',
};

const CITY_PRESETS = ['北京', '上海', '广州', '深圳', '杭州', '成都', '武汉', '西安'];

const SHORTCUTS: Array<[string, string]> = [
  ['Ctrl + E', '进入 / 退出整理模式'],
  ['Ctrl + Z', '撤销上一步改动'],
  ['Ctrl + K', '打开全局搜索'],
  ['Ctrl + ,', '打开设置'],
  ['Esc', '关闭浮层 / 退出整理 / 取消快捷键录制'],
];

const GESTURES: Array<[string, string]> = [
  ['滚动面板', '此刻 → 今天 → 桌面 → 工具，一条纵向流'],
  ['点按九宫格图标', '前 8 个直接打开应用；第 9 格「更多」展开全部'],
  ['把图标拖到另一个图标中心', '合并成一个大文件夹'],
  ['拖到边缘或空白', '调整图标顺序'],
  ['整理模式里拖动卡片', '调整卡片顺序；卡片右上角切换「整行 / 半宽」'],
  ['右键图标或空白', '搜索、全部应用、整理、同步桌面、设置、收起'],
  ['鼠标移出面板', '开启贴边隐藏时收成细条；移到所在侧屏幕边缘展开'],
];

const SHORTCUT_DEFAULTS: Record<ShortcutAction, string> = {
  toggle: 'Control+Alt+Space',
  screenshot: '',
  record: '',
  mute: '',
};

const SPECIAL_KEYS: Record<string, string> = {
  ' ': 'Space',
  ArrowUp: 'Up',
  ArrowDown: 'Down',
  ArrowLeft: 'Left',
  ArrowRight: 'Right',
  Escape: 'Esc',
  Enter: 'Enter',
  Tab: 'Tab',
  Backspace: 'Backspace',
  Delete: 'Delete',
  '+': 'Plus',
  '-': 'Minus',
  ',': 'Comma',
  '.': 'Period',
  '/': 'Slash',
  ';': 'Semicolon',
  "'": 'Quote',
  '`': '`',
};

function acceleratorFromEvent(event: ReactKeyboardEvent): string | null {
  if (['Control', 'Alt', 'Shift', 'Meta'].includes(event.key)) return null;
  const parts: string[] = [];
  if (event.ctrlKey) parts.push('Control');
  if (event.altKey) parts.push('Alt');
  if (event.shiftKey) parts.push('Shift');
  if (event.metaKey) parts.push('Super');
  let key = SPECIAL_KEYS[event.key] ?? event.key;
  if (key.length === 1) key = key.toUpperCase();
  parts.push(key);
  return parts.join('+');
}

interface SegmentedProps<T extends string> {
  value: T;
  options: Array<{ value: T; label: string }>;
  onChange: (value: T) => void;
  ariaLabel: string;
}

function Segmented<T extends string>({ value, options, onChange, ariaLabel }: SegmentedProps<T>) {
  return (
    <div className="settings__seg" role="radiogroup" aria-label={ariaLabel}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          role="radio"
          aria-checked={value === option.value}
          className={`settings__seg-item${value === option.value ? ' is-active' : ''}`}
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

function Toggle({
  checked,
  onChange,
  label,
  disabled,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      className={`settings__toggle${checked ? ' is-on' : ''}`}
      onClick={() => onChange(!checked)}
    >
      <span className="settings__knob" />
    </button>
  );
}

export function SettingsPanel() {
  const initialTab = useUiStore((s) => s.settingsTab);
  const setStoreTab = useUiStore((s) => s.setSettingsTab);
  const close = () => useUiStore.getState().setSettingsOpen(false);
  const electron = api.kind === 'electron';

  const tabsRef = useRef<HTMLDivElement>(null);
  const [tabGlow, setTabGlow] = useState({ left: 0, width: 0 });
  const [tab, setTabState] = useState<Tab>(initialTab);
  const setTab = (next: Tab) => {
    setStoreTab(next);
    setTabState(next);
  };
  useEffect(() => {
    void api.invoke('python:get').then((info) => {
      setPythonPath(info.path || '');
      setPythonExists(info.exists);
    }).catch(() => undefined);
  }, []);

  useEffect(() => {
    const measure = () => {
      const nav = tabsRef.current;
      const active = nav?.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]');
      if (!nav || !active) return;
      const nr = nav.getBoundingClientRect();
      const ar = active.getBoundingClientRect();
      setTabGlow({ left: ar.left - nr.left, width: ar.width });
    };
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [tab]);
  const [version, setVersion] = useState('');
  const [picking, setPicking] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [displays, setDisplays] = useState<DisplayInfo[]>([]);
  const [pythonPath, setPythonPath] = useState('');
  const [pythonExists, setPythonExists] = useState(true);
  const [pythonMsg, setPythonMsg] = useState('');

  const theme = useSettingsStore((s) => s.theme);
  const accent = useSettingsStore((s) => s.accent);
  const accentAuto = useSettingsStore((s) => s.accentAuto);
  const glassBlur = useSettingsStore((s) => s.glassBlur);
  const wallpaper = useSettingsStore((s) => s.wallpaper);
  const wallpaperCustom = useSettingsStore((s) => s.wallpaperCustom);
  const openMode = useSettingsStore((s) => s.openMode);
  const edgeHide = useSettingsStore((s) => s.edgeHide);
  const hideDesktopIcons = useSettingsStore((s) => s.hideDesktopIcons);
  const setHideDesktopIcons = useSettingsStore((s) => s.setHideDesktopIcons);
  const fullscreenAutoHide = useSettingsStore((s) => s.fullscreenAutoHide);
  const autoStart = useSettingsStore((s) => s.autoStart);
  const panelWidth = useSettingsStore((s) => s.panelWidth);
  const panelEdge = useSettingsStore((s) => s.panelEdge);
  const displayId = useSettingsStore((s) => s.displayId);
  const weatherCity = useSettingsStore((s) => s.weatherCity);
  const workStart = useSettingsStore((s) => s.workStart);
  const workLunchStart = useSettingsStore((s) => s.workLunchStart);
  const workLunchEnd = useSettingsStore((s) => s.workLunchEnd);
  const workEnd = useSettingsStore((s) => s.workEnd);
  const setTheme = useSettingsStore((s) => s.setTheme);
  const setAccent = useSettingsStore((s) => s.setAccent);
  const setAccentAuto = useSettingsStore((s) => s.setAccentAuto);
  const setGlassBlur = useSettingsStore((s) => s.setGlassBlur);
  const setWallpaper = useSettingsStore((s) => s.setWallpaper);
  const setWallpaperCustom = useSettingsStore((s) => s.setWallpaperCustom);
  const setOpenMode = useSettingsStore((s) => s.setOpenMode);
  const setEdgeHide = useSettingsStore((s) => s.setEdgeHide);
  const setFullscreenAutoHide = useSettingsStore((s) => s.setFullscreenAutoHide);
  const setAutoStart = useSettingsStore((s) => s.setAutoStart);
  const setPanelWidth = useSettingsStore((s) => s.setPanelWidth);
  const setWeatherCity = useSettingsStore((s) => s.setWeatherCity);
  const setWorkTime = useSettingsStore((s) => s.setWorkTime);
  const shortcuts = useSettingsStore((s) => s.shortcuts);
  const setShortcut = useSettingsStore((s) => s.setShortcut);
  const aiBaseUrl = useSettingsStore((s) => s.aiBaseUrl);
  const aiModel = useSettingsStore((s) => s.aiModel);
  const aiKey = useSettingsStore((s) => s.aiKey);
  const setAiConfig = useSettingsStore((s) => s.setAiConfig);
  const updateFeedUrl = useSettingsStore((s) => s.updateFeedUrl);
  const setUpdateFeedUrl = useSettingsStore((s) => s.setUpdateFeedUrl);
  const shortcutStatus = useSettingsStore((s) => s.shortcutStatus);
  const updateState = useSettingsStore((s) => s.updateState);
  const [recording, setRecording] = useState<ShortcutAction | null>(null);
  const [aiTesting, setAiTesting] = useState(false);
  const [updateChecking, setUpdateChecking] = useState(false);

  const onShortcutKey = (event: ReactKeyboardEvent<HTMLButtonElement>, action: ShortcutAction) => {
    if (recording !== action) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      setRecording(null);
      return;
    }
    if (event.key === 'Backspace' && !event.ctrlKey && !event.altKey && !event.shiftKey && !event.metaKey) {
      event.preventDefault();
      event.stopPropagation();
      setShortcut(action, '');
      setRecording(null);
      return;
    }
    const accelerator = acceleratorFromEvent(event);
    if (!accelerator) {
      event.preventDefault();
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    setShortcut(action, accelerator);
    setRecording(null);
  };

  const resetShortcuts = () => {
    (Object.keys(SHORTCUT_DEFAULTS) as ShortcutAction[]).forEach((action) => setShortcut(action, SHORTCUT_DEFAULTS[action]));
    toast('已恢复默认快捷键', { tone: 'success' });
  };

  const testAiConnection = () => {
    if (aiTesting) return;
    setAiTesting(true);
    void api
      .invoke('ai:complete', {
        baseUrl: aiBaseUrl,
        model: aiModel,
        apiKey: aiKey,
        messages: [{ role: 'user', content: '这是连接测试，请只回复：连接成功' }],
      })
      .then((res) => {
        if (res.ok) toast(`AI 连接成功：${res.text.slice(0, 40)}`, { tone: 'success' });
        else toast(res.error || 'AI 连接失败', { tone: 'error' });
      })
      .catch(() => toast('AI 连接失败：无法与主进程通信', { tone: 'error' }))
      .finally(() => setAiTesting(false));
  };

  const runUpdateCheck = () => {
    if (updateChecking) return;
    setUpdateChecking(true);
    void api
      .invoke('app:update-check', updateFeedUrl)
      .then((res) => {
        if (!res.ok) toast(res.error || '检查更新失败', { tone: 'error' });
        else if (res.version) {
          useSettingsStore.getState().setUpdateState({ status: 'available', version: res.version, message: `发现新版本 ${res.version}，正在后台下载…` });
          toast(`已发现新版本 ${res.version}，正在下载…`, { tone: 'success' });
        } else {
          useSettingsStore.getState().setUpdateState({ status: 'idle', version: '', message: '' });
          toast('已是最新版本', { tone: 'info' });
        }
      })
      .catch(() => toast('检查更新失败', { tone: 'error' }))
      .finally(() => setUpdateChecking(false));
  };

  type StoredAiProfile = { id: string; name: string; baseUrl: string; model: string; keyToken: string };
  const [aiProfiles, setAiProfiles] = useState<StoredAiProfile[]>(() => {
    try {
      const raw = JSON.parse(localStorage.getItem('fudao.aiProfiles.v1') || '[]') as unknown;
      return Array.isArray(raw) ? (raw as StoredAiProfile[]).filter((item) => item && typeof item.id === 'string' && typeof item.name === 'string') : [];
    } catch {
      return [];
    }
  });
  const [activeAiProfileId, setActiveAiProfileId] = useState<string>(() => localStorage.getItem('fudao.aiProfile.active') || '');
  useEffect(() => {
    try {
      localStorage.setItem('fudao.aiProfiles.v1', JSON.stringify(aiProfiles));
      localStorage.setItem('fudao.aiProfile.active', activeAiProfileId);
    } catch {
      /* ignore */
    }
  }, [aiProfiles, activeAiProfileId]);
  const persistProfiles = (next: StoredAiProfile[], active: string) => {
    setAiProfiles(next);
    setActiveAiProfileId(active);
  };
  const saveCurrentAsProfile = async () => {
    const fallbackName = aiProfiles.find((item) => item.id === activeAiProfileId)?.name || aiModel || '我的配置';
    const name = window.prompt('给这套 API 配置起个名字', fallbackName);
    if (!name || !name.trim()) return;
    let keyToken = '';
    if (aiKey.trim()) {
      keyToken = await api.invoke('secret:encrypt', aiKey).catch(() => '');
      if (!keyToken) {
        toast('API Key 加密失败，未保存配置', { tone: 'error' });
        return;
      }
    }
    const id = `ai-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    persistProfiles([...aiProfiles, { id, name: name.trim().slice(0, 30), baseUrl: aiBaseUrl.trim(), model: aiModel.trim(), keyToken }], id);
    toast(`已保存配置「${name.trim().slice(0, 30)}」`, { tone: 'success' });
  };
  const switchAiProfile = async (id: string) => {
    if (!id) {
      setActiveAiProfileId('');
      return;
    }
    const profile = aiProfiles.find((item) => item.id === id);
    if (!profile) return;
    let key = '';
    if (profile.keyToken) {
      key = await api.invoke('secret:decrypt', profile.keyToken).catch(() => '');
      if (!key) {
        toast('这套配置的 Key 解密失败，请重新填写并更新配置', { tone: 'error' });
        return;
      }
    }
    setActiveAiProfileId(id);
    setAiConfig({ baseUrl: profile.baseUrl, model: profile.model, key });
    toast(`已切换到「${profile.name}」`, { tone: 'success' });
  };
  const updateAiProfile = async () => {
    if (!activeAiProfileId) return;
    let keyToken = '';
    if (aiKey.trim()) {
      keyToken = await api.invoke('secret:encrypt', aiKey).catch(() => '');
      if (!keyToken) {
        toast('API Key 加密失败，未更新配置', { tone: 'error' });
        return;
      }
    }
    persistProfiles(
      aiProfiles.map((item) => (item.id === activeAiProfileId ? { ...item, baseUrl: aiBaseUrl.trim(), model: aiModel.trim(), keyToken } : item)),
      activeAiProfileId,
    );
    toast('已更新所选配置', { tone: 'success' });
  };
  const deleteAiProfile = () => {
    if (!activeAiProfileId) return;
    const target = aiProfiles.find((item) => item.id === activeAiProfileId);
    persistProfiles(aiProfiles.filter((item) => item.id !== activeAiProfileId), '');
    toast(`已删除配置「${target?.name ?? ''}」（当前输入仍保留）`, { tone: 'info' });
  };

  useEffect(() => {
    bodyRef.current?.scrollTo({ top: 0 });
  }, [tab]);

  const [cityDraft, setCityDraft] = useState(weatherCity);
  const [savingCity, setSavingCity] = useState(false);
  const [restoreParts, setRestoreParts] = useState({
    layout: true,
    agenda: true,
    settings: true,
    prefs: true,
  });

  useEffect(() => {
    setCityDraft(weatherCity);
  }, [weatherCity]);

  const replaceLayout = useLayoutStore((s) => s.replaceLayout);
  const resetLayout = useLayoutStore((s) => s.resetLayout);
  const panelRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  useFocusTrap(panelRef, { initialFocus: '.settings__close' });

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        useUiStore.getState().setSettingsOpen(false);
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);

  useEffect(() => {
    if (api.kind !== 'electron') return undefined;
    let alive = true;
    void api
      .invoke('displays:list')
      .then((list) => {
        if (alive) setDisplays(list);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    let alive = true;
    void api
      .invoke('app:status')
      .then((status) => {
        if (!alive) return;
        setVersion(status.version);
        setAutoStart(status.autoStart);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [setAutoStart]);

  const toggleAutoStart = () => {
    void api
      .invoke('app:set-auto-start', !autoStart)
      .then((next) => {
        setAutoStart(next);
        toast(next ? '已开启开机自启' : '已关闭开机自启', { tone: 'success' });
      })
      .catch(() => toast('设置开机自启失败', { tone: 'error' }));
  };

  const changePanelWidth = (mode: PanelWidth) => {
    if (mode === panelWidth) return;
    setPanelWidth(mode);
    void api
      .invoke('panel:set-width', mode)
      .then(() => toast(`面板宽度：${WIDTH_LABEL[mode]}`, { tone: 'info' }))
      .catch(() => toast('切换宽度失败：无法与主进程通信', { tone: 'error' }));
  };

  const changePanelEdge = (edge: PanelEdge) => {
    if (edge === panelEdge) return;
    useSettingsStore.getState().hydratePrefs({ panelEdge: edge });
    void api
      .invoke('panel:set-edge', edge)
      .then(() => toast(edge === 'left' ? '已贴到屏幕左缘' : '已贴到屏幕右缘', { tone: 'info' }))
      .catch(() => toast('切换贴边位置失败：无法与主进程通信', { tone: 'error' }));
  };

  const changePanelDisplay = (id: string) => {
    if (id === displayId) return;
    useSettingsStore.getState().hydratePrefs({ displayId: id });
    void api
      .invoke('panel:set-display', id)
      .then(() => toast('已切换面板所在显示器', { tone: 'info' }))
      .catch(() => toast('切换显示器失败：无法与主进程通信', { tone: 'error' }));
  };

  const applyWeatherCity = (raw = cityDraft) => {
    if (savingCity) return;
    const city = raw.trim().slice(0, 24);
    setSavingCity(true);
    void api
      .invoke('weather:set-city', city)
      .then((data) => {
        if (!city) {
          if (!data) {
            toast('已恢复默认北京，但暂时没取到天气，请检查网络后重试', { tone: 'info' });
            return;
          }
          setWeatherCity('');
          toast('天气城市已恢复为北京', { tone: 'success' });
          return;
        }
        if (!data) {
          toast(`没找到「${city}」的天气，请换个城市名试试`, { tone: 'error' });
          return;
        }
        setWeatherCity(city);
        if (data.city && data.city !== city) {
          toast(`已定位到「${data.city}」`, { tone: 'success' });
        } else {
          toast(`天气城市已改为「${data.city || city}」`, { tone: 'success' });
        }
      })
      .catch(() => toast('设置失败：无法与主进程通信', { tone: 'error' }))
      .finally(() => setSavingCity(false));
  };

  const schedule = normalizeSchedule({
    start: workStart,
    lunchStart: workLunchStart,
    lunchEnd: workLunchEnd,
    end: workEnd,
  });
  const scheduleValid =
    schedule.start === workStart &&
    schedule.lunchStart === workLunchStart &&
    schedule.lunchEnd === workLunchEnd &&
    schedule.end === workEnd;

  const pickWallpaper = () => {
    if (picking) return;
    setPicking(true);
    void api
      .invoke('wallpaper:pick')
      .then(async (dataUrl) => {
        if (!dataUrl) return;
        const shrunk = await shrinkImageDataUrl(dataUrl);
        setWallpaperCustom(shrunk);
        toast('已更换自定义壁纸', { tone: 'success' });
      })
      .catch(() => toast('读取图片失败，请选择 png / jpg / webp 图片', { tone: 'error' }))
      .finally(() => setPicking(false));
  };

  const exportLayout = () => {
    const bundle = buildBackupBundle();
    void api
      .invoke('layout:export', bundle)
      .then((path) => {
        if (path) toast(`已导出备份到 ${path}`, { tone: 'success' });
      })
      .catch(() => toast('导出失败：无法写入文件', { tone: 'error' }));
  };

  const importLayout = () => {
    const parts = restoreParts;
    if (!parts.layout && !parts.agenda && !parts.settings && !parts.prefs) {
      toast('请先勾选至少一项要恢复的内容', { tone: 'error' });
      return;
    }
    void api
      .invoke('layout:import')
      .then((raw) => {
        if (raw === null || raw === undefined) return;
        const labels: string[] = [];
        // 新格式：统一备份包（布局 + 日程 + 偏好 + 主进程偏好）
        if (isBackupBundle(raw)) {
          const parsed = parseBackup(raw);
          if (!parsed) {
            toast('导入失败：备份文件内容不完整或已损坏', { tone: 'error' });
            return;
          }
          const { bundle, layout } = parsed;
          if (parts.layout) {
            replaceLayout(layout);
            labels.push('布局');
          }
          if (parts.agenda) {
            useAgendaStore.getState().replace(bundle.agenda);
            labels.push('日程');
          }
          if (parts.settings || parts.prefs) {
            useSettingsStore
              .getState()
              .applyBackup(parts.settings ? bundle.settings : undefined, parts.prefs ? bundle.prefs : undefined);
            if (parts.settings) labels.push('外观与偏好');
          }
          if (parts.prefs) {
            labels.push('面板设置');
            if (bundle.prefs?.panelWidth) {
              void api.invoke('panel:set-width', bundle.prefs.panelWidth).catch(() => undefined);
            }
            if (bundle.prefs?.weatherCity !== undefined) {
              void api.invoke('weather:set-city', bundle.prefs.weatherCity).catch(() => undefined);
            }
            if (bundle.prefs?.panelEdge) {
              void api.invoke('panel:set-edge', bundle.prefs.panelEdge).catch(() => undefined);
            }
            if (bundle.prefs?.displayId !== undefined) {
              void api.invoke('panel:set-display', bundle.prefs.displayId).catch(() => undefined);
            }
          }
          close();
          toast(`已恢复：${labels.join('、') || '无'}（布局可按 Ctrl + Z 撤销）`, { tone: 'success' });
          return;
        }
        // 兼容旧版：纯布局 JSON
        if (!parts.layout) {
          toast('这是旧版纯布局备份，只包含布局；请勾选「布局与组件」再导入', { tone: 'error' });
          return;
        }
        const doc = parseLayout(raw);
        if (!doc) {
          toast('导入失败：不是有效的备份或布局文件', { tone: 'error' });
          return;
        }
        replaceLayout(doc);
        close();
        toast('已导入布局（旧格式，不含日程与偏好），按 Ctrl + Z 可撤销', { tone: 'success' });
      })
      .catch(() => toast('导入失败：无法读取文件', { tone: 'error' }));
  };

  const syncNow = () => {
    if (syncing) return;
    setSyncing(true);
    void api
      .invoke('apps:rescan')
      .then(async () => {
        await new Promise((resolve) => setTimeout(resolve, 160));
        const result = useLayoutStore.getState().syncDesktop(useDataStore.getState().snapshot.apps);
        toast(
          result.added || result.removed
            ? `已同步桌面：新增 ${result.added} 项，移除 ${result.removed} 项`
            : '已同步桌面与文件',
          { tone: 'success' },
        );
      })
      .catch(() => toast('同步失败：无法与主进程通信', { tone: 'error' }))
      .finally(() => setSyncing(false));
  };

  const activeAccent = ACCENTS.find((item) => item.key === accent) ?? ACCENTS[0];
  const currentTab = TABS.find((item) => item.id === tab) ?? TABS[0];

  return (
    <div
      className="overlay-backdrop settings-backdrop"
      data-modal
      data-interactive
      onPointerDown={(event) => {
        if (event.target === event.currentTarget) close();
      }}
    >
      <div className="settings-panel" ref={panelRef} role="dialog" aria-modal="true" aria-label="设置">
        <header className="settings__head">
          <div className="settings__head-text">
            <h2 className="settings__title">{currentTab.title}</h2>
          </div>
          <button
            type="button"
            className="settings__close"
            aria-label="关闭设置"
            title="关闭 (Esc)"
            onClick={close}
          >
            ×
          </button>
        </header>

        <nav className="settings__tabs" role="tablist" aria-label="设置分类" ref={tabsRef}>
          <span className="settings__tab-glow" aria-hidden="true" style={{ transform: `translateX(${tabGlow.left}px)`, width: tabGlow.width || undefined }} />
          {TABS.map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={tab === item.id}
              className={`settings__tab${tab === item.id ? ' is-active' : ''}`}
              onClick={() => setTab(item.id)}
            >
              {item.label}
            </button>
          ))}
        </nav>

        <div className="settings__body scroll-thin" ref={bodyRef}>
          {tab === 'appearance' && (
            <>
              <section className="settings__block">
                <div className="settings__block-head">
                  <div className="settings__label">壁纸</div>
                  
                </div>
                <div className="settings__wallpapers" role="radiogroup" aria-label="壁纸">
                  {WALLPAPERS.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      role="radio"
                      aria-checked={wallpaper === item.id}
                      aria-label={`壁纸：${item.name}`}
                      title={item.name}
                      className={`wallpaper-opt${wallpaper === item.id ? ' is-active' : ''}`}
                      onClick={() => setWallpaper(item.id)}
                    >
                      <span
                        className={`wallpaper-opt__thumb wallpaper-opt__thumb--${item.id}`}
                        style={{
                          background:
                            item.id === 'transparent'
                              ? 'linear-gradient(135deg, rgba(255,255,255,0.16), rgba(255,255,255,0.03))'
                              : item.background,
                        }}
                      />
                      <span className="wallpaper-opt__name">{item.name}</span>
                    </button>
                  ))}
                </div>
                <div className="settings__inline-actions">
                  {wallpaperCustom ? (
                    <>
                      {wallpaper !== 'custom' && (
                        <button type="button" className="btn btn--ghost" onClick={() => setWallpaper('custom')}>
                          使用自定义图片
                        </button>
                      )}
                      <button type="button" className="btn btn--ghost" onClick={pickWallpaper} disabled={picking}>
                        {picking ? '读取中…' : '更换图片…'}
                      </button>
                      <button type="button" className="btn btn--ghost" onClick={() => setWallpaperCustom(null)}>
                        移除自定义
                      </button>
                    </>
                  ) : (
                    <button type="button" className="btn btn--ghost" onClick={pickWallpaper} disabled={picking}>
                      {picking ? '读取中…' : '选择本地图片…'}
                    </button>
                  )}
                </div>
              </section>

              <section className="settings__block">
                <div className="settings__row">
                  <div className="settings__row-text">
                    <div className="settings__label">主题</div>
                    
                  </div>
                  <Segmented<ThemeMode>
                    ariaLabel="主题"
                    value={theme}
                    onChange={setTheme}
                    options={[
                      { value: 'system', label: '跟随' },
                      { value: 'dark', label: '深色' },
                      { value: 'light', label: '浅色' },
                    ]}
                  />
                </div>

                <div className="settings__row">
                  <div className="settings__row-text">
                    <div className="settings__label">强调色 · {accentAuto ? '跟随壁纸' : activeAccent.label}</div>
                    
                  </div>
                  <div className={`settings__swatches${accentAuto ? ' is-auto' : ''}`} role="radiogroup" aria-label="强调色">
                    {ACCENTS.map((item) => (
                      <button
                        key={item.key}
                        type="button"
                        role="radio"
                        aria-checked={!accentAuto && accent === item.key}
                        aria-label={item.label}
                        title={item.label}
                        className={`settings__swatch${!accentAuto && accent === item.key ? ' is-active' : ''}`}
                        style={{ background: item.swatch }}
                        onClick={() => {
                          setAccentAuto(false);
                          setAccent(item.key as AccentKey);
                        }}
                      />
                    ))}
                  </div>
                </div>

                <div className="settings__row">
                  <div className="settings__row-text">
                    <div className="settings__label">强调色跟随壁纸</div>
                    
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={accentAuto}
                    aria-label="强调色跟随壁纸"
                    className={`settings__toggle${accentAuto ? ' is-on' : ''}`}
                    onClick={() => setAccentAuto(!accentAuto)}
                  >
                    <span className="settings__knob" />
                  </button>
                </div>

                <div className="settings__row">
                  <div className="settings__row-text">
                    <div className="settings__label">毛玻璃强度</div>
                    <div className="settings__hint">
                      当前 {glassBlur}px{glassBlur === 0 ? '（已关闭背景模糊）' : ''}
                    </div>
                  </div>
                  <input
                    type="range"
                    className="settings__range"
                    min={0}
                    max={40}
                    step={4}
                    value={glassBlur}
                    aria-label="毛玻璃强度"
                    onChange={(event) => setGlassBlur(Number(event.target.value))}
                  />
                </div>
              </section>

              <section className="settings__block">
                <div className="settings__row">
                  <div className="settings__row-text">
                    <div className="settings__label">面板尺寸</div>
                    
                  </div>
                  <Segmented<PanelWidth>
                    ariaLabel="面板尺寸"
                    value={panelWidth}
                    onChange={changePanelWidth}
                    options={WIDTH_OPTIONS}
                  />
                </div>
                <div className="settings__widths" aria-hidden="true">
                  {WIDTH_OPTIONS.map((option) => (
                    <div key={option.value} className={`settings__width-col settings__width-col--${option.value}`}>
                      <span
                        className={`settings__width-bar settings__width-bar--${option.value}${
                          option.value === panelWidth ? ' is-active' : ''
                        }`}
                      />
                      <em>{option.label}</em>
                    </div>
                  ))}
                </div>
              </section>

              <section className="settings__block">
                <div className="settings__row">
                  <div className="settings__row-text">
                    <div className="settings__label">贴边位置</div>
                    
                  </div>
                  <Segmented<PanelEdge>
                    ariaLabel="贴边位置"
                    value={panelEdge}
                    onChange={changePanelEdge}
                    options={[
                      { value: 'left', label: '左缘' },
                      { value: 'right', label: '右缘' },
                    ]}
                  />
                </div>
                <div className="settings__row">
                  <div className="settings__row-text">
                    <div className="settings__label">所在显示器</div>
                    
                  </div>
                  <select
                    className="settings__select"
                    aria-label="所在显示器"
                    value={displayId}
                    onChange={(event) => changePanelDisplay(event.target.value)}
                  >
                    <option value="">跟随主屏</option>
                    {displays.map((display) => (
                      <option key={display.id} value={display.id}>
                        {display.label}
                      </option>
                    ))}
                  </select>
                </div>
              </section>
            </>
          )}

          {tab === 'behavior' && (
            <>
              <section className="settings__block">
                <div className="settings__block-head">
                  <div className="settings__label">工作时段</div>
                  
                </div>
                <div className="settings__times">
                  {(
                    [
                      ['workStart', '上午上班', workStart],
                      ['workLunchStart', '中午下班', workLunchStart],
                      ['workLunchEnd', '下午上班', workLunchEnd],
                      ['workEnd', '晚上下班', workEnd],
                    ] as const
                  ).map(([key, label, value]) => (
                    <label key={key} className="settings__time-field">
                      <span>{label}</span>
                      <input
                        type="time"
                        className="settings__time"
                        value={value}
                        step={300}
                        aria-label={label}
                        onChange={(event) => {
                          const next = event.target.value;
                          if (/^\d{2}:\d{2}$/.test(next)) setWorkTime(key, next);
                        }}
                      />
                    </label>
                  ))}
                </div>
                <div className="settings__inline-actions">
                  <span className={`settings__form-hint${scheduleValid ? '' : ' is-error'}`} data-schedule-hint>
                    {scheduleValid
                      ? `当前：${schedule.start}–${schedule.lunchStart} · ${schedule.lunchEnd}–${schedule.end}`
                      : '顺序需满足：上班 < 中午下班 ≤ 下午上班 < 下班（顺序不对时按默认 09:00–12:00 · 13:30–18:00 显示）'}
                  </span>
                  <button
                    type="button"
                    className="btn btn--ghost"
                    title="恢复默认工作时段"
                    onClick={() => {
                      setWorkTime('workStart', DEFAULT_WORK_SCHEDULE.start);
                      setWorkTime('workLunchStart', DEFAULT_WORK_SCHEDULE.lunchStart);
                      setWorkTime('workLunchEnd', DEFAULT_WORK_SCHEDULE.lunchEnd);
                      setWorkTime('workEnd', DEFAULT_WORK_SCHEDULE.end);
                      toast('已恢复默认工作时段', { tone: 'info' });
                    }}
                  >
                    恢复默认
                  </button>
                </div>
              </section>

              <section className="settings__block">
                <div className="settings__block-head">
                  <div className="settings__label">天气城市</div>
                  
                </div>
                <div className="settings__city-row">
                  <input
                    type="text"
                    className="settings__input"
                    value={cityDraft}
                    maxLength={24}
                    placeholder="例如：上海 / 杭州 / 成都"
                    aria-label="天气城市"
                    spellCheck={false}
                    onChange={(event) => setCityDraft(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter') {
                        event.preventDefault();
                        applyWeatherCity();
                      }
                    }}
                  />
                  <button type="button" className="btn btn--primary" onClick={() => applyWeatherCity()} disabled={savingCity}>
                    {savingCity ? '定位中…' : '应用'}
                  </button>
                  <button
                    type="button"
                    className="btn btn--ghost"
                    title="按当前网络 IP 粗略定位城市"
                    disabled={savingCity}
                    onClick={() => {
                      if (savingCity) return;
                      setSavingCity(true);
                      void api
                        .invoke('weather:locate')
                        .then((data) => {
                          if (!data) {
                            toast('定位失败，请手动填写城市', { tone: 'error' });
                            return;
                          }
                          const next = data.city === '北京' ? '' : data.city;
                          setCityDraft(next);
                          useSettingsStore.getState().hydratePrefs({ weatherCity: next });
                          toast(`已定位到 ${data.city}`, { tone: 'success' });
                        })
                        .catch(() => toast('定位失败：无法与主进程通信', { tone: 'error' }))
                        .finally(() => setSavingCity(false));
                    }}
                  >
                    自动定位
                  </button>
                </div>
                <div className="settings__cities">
                  {CITY_PRESETS.map((city) => (
                    <button
                      key={city}
                      type="button"
                      className={`settings__city-chip${
                        weatherCity === city || (city === '北京' && weatherCity === '') ? ' is-active' : ''
                      }`}
                      onClick={() => {
                        // 北京就是默认城市：选它时把 weatherCity 存成空串，不再多出一个重复的「默认北京」chip
                        const next = city === '北京' ? '' : city;
                        setCityDraft(next);
                        applyWeatherCity(next);
                      }}
                    >
                      {city}
                    </button>
                  ))}
                </div>
              </section>

              <section className="settings__block">
                <div className="settings__row">
                  <div className="settings__row-text">
                    <div className="settings__label">应用打开方式</div>
                    
                  </div>
                  <Segmented<OpenMode>
                    ariaLabel="应用打开方式"
                    value={openMode}
                    onChange={setOpenMode}
                    options={[
                      { value: 'single', label: '单击打开' },
                      { value: 'double', label: '双击打开' },
                    ]}
                  />
                </div>

                <div className="settings__row">
                  <div className="settings__row-text">
                    <div className="settings__label">贴边隐藏</div>
                    
                  </div>
                  <Toggle
                    checked={edgeHide}
                    onChange={(next) => {
                      setEdgeHide(next);
                      toast(next ? '已开启贴边隐藏' : '已关闭贴边隐藏，面板将常驻展开', { tone: 'info' });
                    }}
                    label="贴边隐藏"
                  />
                </div>

                <div className="settings__row">
                  <div className="settings__row-text">
                    <div className="settings__label">隐藏 Windows 桌面图标</div>
                    <div className="settings__hint">默认隐藏系统桌面图标，由汐云桌面的桌面流接管；关闭开关立即恢复，退出程序时也会恢复</div>
                  </div>
                  <Toggle
                    checked={hideDesktopIcons}
                    onChange={(next) => {
                      setHideDesktopIcons(next);
                      toast(next ? '已隐藏 Windows 桌面图标' : '已恢复 Windows 桌面图标', { tone: 'info' });
                    }}
                    label="隐藏 Windows 桌面图标"
                  />
                </div>

                <div className="settings__row">
                  <div className="settings__row-text">
                    <div className="settings__label">全屏时自动收起</div>
                    
                  </div>
                  <Toggle
                    checked={fullscreenAutoHide}
                    onChange={setFullscreenAutoHide}
                    label="全屏时自动收起"
                  />
                </div>

                <div className="settings__row">
                  <div className="settings__row-text">
                    <div className="settings__label">开机自启</div>
                    
                  </div>
                  <Toggle
                    checked={autoStart}
                    disabled={!electron}
                    onChange={() => {
                      if (electron) toggleAutoStart();
                    }}
                    label="开机自启"
                  />
                </div>
              </section>

            </>
          )}

          {tab === 'ai' && (
            <>
              <section className="settings__block">
                <div className="settings__block-head">
                  <div className="settings__label">接口配置</div>
                  
                </div>
                <div className="settings__row">
                  <div className="settings__row-text"><div className="settings__label">Base URL</div></div>
                  <input className="settings__input settings__shortcut-input" value={aiBaseUrl} placeholder="https://api.deepseek.com/v1" onChange={(event) => setAiConfig({ baseUrl: event.target.value })} />
                </div>
                <div className="settings__row">
                  <div className="settings__row-text"><div className="settings__label">模型</div></div>
                  <input className="settings__input settings__shortcut-input" value={aiModel} placeholder="deepseek-chat" onChange={(event) => setAiConfig({ model: event.target.value })} />
                </div>
                <div className="settings__row">
                  <div className="settings__row-text"><div className="settings__label">API Key</div></div>
                  <input className="settings__input settings__shortcut-input" type="password" value={aiKey} placeholder="sk-…" autoComplete="off" onChange={(event) => setAiConfig({ key: event.target.value })} />
                </div>
                <div className="settings__inline-actions">
                  <button type="button" className="btn btn--ghost" onClick={testAiConnection} disabled={aiTesting || !aiKey.trim()}>
                    {aiTesting ? '测试中…' : '测试连接'}
                  </button>
                  
                </div>
              </section>

              <section className="settings__block">
                <div className="settings__row settings__row--profiles">
                  <div className="settings__row-text">
                    <div className="settings__label">多套 API 配置</div>
                    
                  </div>
                  <div className="settings__profile-actions">
                    <select
                      className="settings__input settings__shortcut-input"
                      aria-label="选择 API 配置"
                      value={activeAiProfileId}
                      onChange={(event) => void switchAiProfile(event.target.value)}
                    >
                      <option value="">（当前未保存的配置）</option>
                      {aiProfiles.map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.name}
                        </option>
                      ))}
                    </select>
                    <div className="settings__profile-buttons">
                      <button type="button" className="btn" onClick={() => void saveCurrentAsProfile()}>保存当前为配置</button>
                      <button type="button" className="btn btn--ghost" onClick={() => void updateAiProfile()} disabled={!activeAiProfileId}>更新所选</button>
                      <button type="button" className="btn btn--ghost" onClick={deleteAiProfile} disabled={!activeAiProfileId}>删除</button>
                    </div>
                  </div>
                </div>
              </section>
            </>
          )}

          {tab === 'shortcuts' && (
            <>
              <section className="settings__block">
                <div className="settings__block-head">
                  <div className="settings__label">全局快捷键</div>
                  
                </div>
                {([
                  ['toggle', '唤出搜索'],
                  ['screenshot', '截图'],
                  ['record', '录屏'],
                  ['mute', '静音'],
                ] as const).map(([key, label]) => {
                  const isRecording = recording === key;
                  const value = shortcuts[key];
                  const status = shortcutStatus[key];
                  return (
                    <div className="settings__row settings__shortcut-row" key={key}>
                      <div className="settings__row-text">
                        <div className="settings__label">{label}</div>
                        <div className={`settings__hint settings__shortcut-status${value && status === false ? ' is-bad' : value && status === true ? ' is-good' : ''}`}>
                          {isRecording
                            ? '按下组合键…（Esc 取消，Backspace 清空）'
                            : !value
                              ? '未绑定'
                              : status === true
                                ? '已生效'
                                : status === false
                                  ? '未生效：可能被其他程序占用或格式不支持'
                                  : '正在应用…'}
                        </div>
                      </div>
                      <div className="settings__shortcut-actions">
                        <button
                          type="button"
                          className={`settings__shortcut-rec${isRecording ? ' is-recording' : ''}${value ? '' : ' is-empty'}`}
                          title="点击后按下新的快捷键"
                          onClick={() => setRecording(key)}
                          onKeyDown={(event) => onShortcutKey(event, key)}
                          onBlur={() => setRecording((current) => (current === key ? null : current))}
                        >
                          {isRecording ? '按下按键…' : value || '未绑定'}
                        </button>
                        {value && !isRecording && (
                          <button
                            type="button"
                            className="settings__shortcut-clear"
                            aria-label={`清除${label}快捷键`}
                            title="清除绑定"
                            onClick={() => setShortcut(key, '')}
                          >
                            ×
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
                <div className="settings__inline-actions">
                  <button type="button" className="btn btn--ghost" onClick={resetShortcuts}>恢复默认快捷键</button>
                  
                </div>
              </section>

              <section className="settings__block settings__block--help">
                <div className="settings__section-title">应用内快捷键</div>
                <div className="settings__shortcuts">
                  {SHORTCUTS.map(([keys, text]) => (
                    <div key={keys} className="settings__shortcut">
                      <kbd>{keys}</kbd>
                      <span>{text}</span>
                    </div>
                  ))}
                </div>

                <div className="settings__section-title">手势与鼠标操作</div>
                <div className="settings__shortcuts">
                  {GESTURES.map(([keys, text]) => (
                    <div key={keys} className="settings__shortcut">
                      <kbd className="settings__shortcut-gesture">{keys}</kbd>
                      <span>{text}</span>
                    </div>
                  ))}
                </div>
              </section>
            </>
          )}

          {tab === 'data' && (
            <>
              <section className="settings__block">
                <div className="settings__row">
                  <div className="settings__row-text">
                    <div className="settings__label">同步桌面</div>
                    
                  </div>
                  <button type="button" className="btn" onClick={syncNow} disabled={syncing}>
                    {syncing ? '同步中…' : '立即同步'}
                  </button>
                </div>

                <div className="settings__row">
                  <div className="settings__row-text">
                    <div className="settings__label">导出备份</div>
                    
                  </div>
                  <button type="button" className="btn" onClick={exportLayout}>
                    导出 JSON
                  </button>
                </div>

                <div className="settings__row">
                  <div className="settings__row-text">
                    <div className="settings__label">导入备份</div>
                    
                  </div>
                  <button type="button" className="btn" onClick={importLayout}>
                    选择文件…
                  </button>
                </div>

                <div className="settings__parts" role="group" aria-label="选择要恢复的内容">
                  {(
                    [
                      ['layout', '布局与组件'],
                      ['agenda', '日程'],
                      ['settings', '外观与高级偏好'],
                      ['prefs', '面板设置'],
                    ] as const
                  ).map(([key, label]) => (
                    <label key={key} className="settings__part">
                      <input
                        type="checkbox"
                        checked={restoreParts[key]}
                        onChange={(event) =>
                          setRestoreParts((prev) => ({ ...prev, [key]: event.target.checked }))
                        }
                      />
                      {label}
                    </label>
                  ))}
                </div>

                <div className="settings__row settings__row--stack settings__row--python">
                  <div className="settings__row-text">
                    <div className="settings__label">Python 运行环境（截图 OCR / 实时翻译 / PDF 转 Word）</div>
                    <p className="settings__desc">默认使用 ComfyUI 的 Python 环境；移动或删除 ComfyUI 后可在这里改成其他含 RapidOCR、Whisper、pdf2docx 的 python.exe。</p>
                  </div>
                  <div className="settings__inline-actions">
                    <input className="settings__input settings__shortcut-input" value={pythonPath} onChange={(event) => setPythonPath(event.target.value)} placeholder="python.exe 的完整路径" />
                    <button type="button" className="btn" onClick={async () => { const picked = await api.invoke('files:pick'); if (picked[0]) { setPythonPath(picked[0].path); setPythonExists(true); } }}>选择…</button>
                    <button type="button" className="btn btn--primary" onClick={async () => { const info = await api.invoke('python:set', { path: pythonPath }); setPythonPath(info.path || pythonPath); setPythonExists(!!info.exists); setPythonMsg(info.error || (info.exists ? '已保存' : '文件不存在')); if (!info.error) toast('Python 运行环境已保存', { tone: 'success' }); }}>保存</button>
                  </div>
                  {!pythonExists && <p className="plugin-error">当前路径不存在，OCR / 翻译 / PDF 转 Word 可能不可用。</p>}
                  {pythonMsg && <p className="settings__desc">{pythonMsg}</p>}
                </div>

                <div className="settings__row settings__row--danger">
                  <div className="settings__row-text">
                    <div className="settings__label">恢复默认布局</div>
                    
                  </div>
                  <ConfirmButton
                    label="重置"
                    confirmLabel="确认重置？"
                    className="btn"
                    onConfirm={() => {
                      resetLayout();
                      toast('已恢复默认布局，面板已按桌面重新整理', { tone: 'info' });
                    }}
                  />
                </div>
              </section>
            </>
          )}

          {tab === 'about' && (
            <div className="settings__about">
              <img className="settings__about-logo" src="./xiyun-icon.png" alt="" aria-hidden="true" />
              <div className="settings__about-name">汐云桌面</div>
              <div className="settings__about-tagline">汐上云端</div>
              <div className="settings__about-ver">版本 {version || '0.19.63'} · {APP_MILESTONE}</div>
              <div className="settings__block">
                <div className="settings__block-head">
                  <div className="settings__label">更新与安装</div>
                  
                </div>
                <div className="settings__row settings__row--stack">
                  <div className="settings__row-text">
                    <div className="settings__label">当前状态</div>
                    <div className="settings__hint">
                      {updateState.status === 'available'
                        ? `发现新版本 ${updateState.version}，正在后台下载…`
                        : updateState.status === 'downloaded'
                          ? `新版本 ${updateState.version} 已下载，重启即可安装`
                          : updateState.status === 'error'
                            ? updateState.message || '更新失败'
                            : '还没有检查过更新'}
                    </div>
                  </div>
                  <div className="settings__inline-actions">
                    <button type="button" className="btn" onClick={runUpdateCheck} disabled={updateChecking}>
                      {updateChecking ? '检查中…' : '检查更新'}
                    </button>
                    <button
                      type="button"
                      className="btn btn--ghost"
                      disabled={updateState.status !== 'downloaded'}
                      title={updateState.status === 'downloaded' ? '重启并安装更新' : '先检查并等待新版本下载完成'}
                      onClick={() => {
                        void api
                          .invoke('app:update-install')
                          .then((ok) => { if (!ok) toast('还没有下载好的更新', { tone: 'info' }); })
                          .catch(() => undefined);
                      }}
                    >
                      重启安装更新
                    </button>
                  </div>
                </div>
                <details className="plugin-details">
                  <summary>高级：自建更新源</summary>
                  
                  <input
                    className="settings__input"
                    placeholder="https://你的更新服务器/fudao/"
                    value={updateFeedUrl}
                    spellCheck={false}
                    aria-label="更新源地址"
                    onChange={(event) => setUpdateFeedUrl(event.target.value)}
                  />
                </details>
              </div>
            </div>
          )}
        </div>

      </div>
    </div>
  );
}
