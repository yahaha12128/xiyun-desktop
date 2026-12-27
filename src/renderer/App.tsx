import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '@/bridge/api';
import { initDataStream, useData, useDataStore } from '@/bridge/data';
import { flushLayoutSave, useLayoutStore } from '@/core/layout/store';
import { useAgendaStore } from '@/core/agenda/store';
import { upcomingReminders } from '@/core/agenda/reminders';
import { buildBackupBundle } from '@/core/backup/bundle';
import { useIconStore } from '@/core/apps/icons';
import { initMagneticButtons } from '@/ui/magnetic';
import { useSettingsStore } from '@/core/settings/store';
import { accentForWallpaper, accentFromImage, applyAppearance, type AccentKey } from '@/core/theme';
import { useUiStore } from '@/core/ui/store';
import { PluginHost } from '@/plugins/PluginHost';
import { useViewportStore } from '@/core/viewport/store';
import { Desktop } from '@/shell/Desktop';
import { EditBar } from '@/shell/EditBar';
import { CommandPalette } from '@/shell/palette/CommandPalette';
import { SettingsPanel } from '@/shell/settings/SettingsPanel';
import { isImeComposing } from '@/ui/keyboard';
import { Onboarding } from '@/ui/Onboarding';
import { ToastHost } from '@/ui/ToastHost';
import { toast } from '@/ui/toast';

export default function App() {
  const loaded = useLayoutStore((s) => s.loaded);
  const init = useLayoutStore((s) => s.init);
  const syncDesktop = useLayoutStore((s) => s.syncDesktop);
  const editMode = useLayoutStore((s) => s.editMode);
  const setEditMode = useLayoutStore((s) => s.setEditMode);
  const undo = useLayoutStore((s) => s.undo);
  const theme = useSettingsStore((s) => s.theme);
  const accent = useSettingsStore((s) => s.accent);
  const accentAuto = useSettingsStore((s) => s.accentAuto);
  const glassBlur = useSettingsStore((s) => s.glassBlur);
  const wallpaper = useSettingsStore((s) => s.wallpaper);
  const wallpaperCustom = useSettingsStore((s) => s.wallpaperCustom);
  const edgeHide = useSettingsStore((s) => s.edgeHide);
  const hideDesktopIcons = useSettingsStore((s) => s.hideDesktopIcons);
  const fullscreenAutoHide = useSettingsStore((s) => s.fullscreenAutoHide);
  const shortcuts = useSettingsStore((s) => s.shortcuts);
  const settingsOpen = useUiStore((s) => s.settingsOpen);
  const paletteOpen = useUiStore((s) => s.paletteOpen);
  const collapsed = useUiStore((s) => s.collapsed);
  const setCollapsed = useUiStore((s) => s.setCollapsed);
  const { apps } = useData();
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [testMode, setTestMode] = useState(false);
  const [panelEdge, setPanelEdge] = useState<'left' | 'right'>('right');
  const [autoAccent, setAutoAccent] = useState<AccentKey>(accent);
  const activeDisplayRef = useRef<string | null>(null);
  const displayLayoutsRef = useRef<Record<string, unknown> | null>(null);
  if (typeof window !== 'undefined' && !displayLayoutsRef.current) {
    try {
      displayLayoutsRef.current = JSON.parse(localStorage.getItem('fudao.displayLayouts') || '{}') as Record<string, unknown>;
    } catch {
      displayLayoutsRef.current = {};
    }
  }

  useEffect(() => {
    void init();
    const off = initDataStream();
    return () => {
      off();
    };
  }, [init]);

  // 首次启动引导：真实使用且没看过时出现；测试模式跳过
  useEffect(() => {
    if (api.kind !== 'electron') return undefined;
    let alive = true;
    void api
      .invoke('app:status')
      .then((status) => {
        if (!alive) return;
        setTestMode(Boolean(status.testMode));
        if (status.testMode) return;
        if (localStorage.getItem('fudao.onboarded') !== '1') setShowOnboarding(true);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);

  // 面板尺寸（主进程告知）：1/4 屏宽 × 工作区全高
  useEffect(() => {
    if (api.kind !== 'electron') return undefined;
    let alive = true;
    const accept = (info: {
      width: number;
      height: number;
      collapsed: boolean;
      edge?: 'left' | 'right';
      widthMode?: 'compact' | 'standard' | 'wide';
      displayId?: string;
    }) => {
      useViewportStore.getState().setPanelSize(info.width, info.height);
      setCollapsed(info.collapsed);
      const edge = info.edge ?? 'right';
      setPanelEdge(edge);
      document.documentElement.dataset.panelEdge = edge;
      if (info.widthMode) {
        useSettingsStore.getState().hydratePrefs({ panelWidth: info.widthMode, panelEdge: edge });
      }
      // 每块显示器一份布局快照：切屏前记住旧屏，切屏后恢复目标屏的组件 / 图标布局
      const key = info.displayId || 'primary';
      const layouts = displayLayoutsRef.current ?? {};
      if (activeDisplayRef.current === null) {
        activeDisplayRef.current = key;
        if (!layouts[key]) layouts[key] = useLayoutStore.getState().doc;
      } else if (activeDisplayRef.current !== key) {
        const previous = activeDisplayRef.current;
        layouts[previous] = useLayoutStore.getState().doc;
        activeDisplayRef.current = key;
        const target = layouts[key];
        if (target) {
          try {
            useLayoutStore.getState().replaceLayout(target as never);
          } catch {
            /* 旧快照不可用时保持当前布局 */
          }
        } else {
          layouts[key] = useLayoutStore.getState().doc;
        }
        try {
          localStorage.setItem('fudao.displayLayouts', JSON.stringify(layouts));
        } catch {
          /* ignore */
        }
      }
      displayLayoutsRef.current = layouts;
    };
    void api
      .invoke('panel:info')
      .then((info) => {
        if (alive) accept(info);
      })
      .catch(() => undefined);
    const off = api.onPanel((info) => accept(info));
    return () => {
      alive = false;
      off();
    };
  }, [setCollapsed]);

  // 当前显示器的布局变动写入它的快照
  useEffect(() => {
    if (api.kind !== 'electron') return undefined;
    const unsubscribe = useLayoutStore.subscribe((state, previous) => {
      if (state.doc === previous.doc) return;
      const key = activeDisplayRef.current;
      if (!key) return;
      const layouts = displayLayoutsRef.current;
      if (!layouts) return;
      layouts[key] = state.doc;
      try {
        localStorage.setItem('fudao.displayLayouts', JSON.stringify(layouts));
      } catch {
        /* ignore */
      }
    });
    return unsubscribe;
  }, []);

  // 手动添加的应用不在桌面扫描结果里：启动 / 导入布局后把缺失的图标补回来
  const docApps = useLayoutStore((s) => s.doc.apps);
  useEffect(() => {
    if (api.kind !== 'electron') return;
    const manualPaths = docApps
      .flatMap((item) => (item.kind === 'folder' ? item.apps : [item]))
      .filter((app) => app.manual)
      .map((app) => app.path);
    const missing = manualPaths.filter((p) => !useIconStore.getState().icons[p]);
    if (!missing.length) return;
    let alive = true;
    void api
      .invoke('apps:icons', missing)
      .then((record) => {
        if (!alive) return;
        for (const [p, icon] of Object.entries(record)) {
          if (icon) useIconStore.getState().setIcon(p, icon);
        }
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [docApps]);

  // 全屏避让开关同步给主进程
  useEffect(() => {
    if (api.kind !== 'electron') return;
    void api.invoke('app:set-fullscreen-guard', fullscreenAutoHide).catch(() => undefined);
  }, [fullscreenAutoHide]);

  // 日程提醒：提前 10 分钟与到点各弹一次静默通知；每 30 秒重新对一次表，防止休眠 / 改系统时间后漂移
  useEffect(() => {
    if (api.kind !== 'electron') return undefined;
    const timers = new Map<string, number>();
    const fired = new Set<string>();
    const schedule = () => {
      const now = Date.now();
      const events = useAgendaStore.getState().events;
      const alive = new Set(events.map((event) => event.id));
      // 日程被删 / 改了时间：清掉已经排队的旧定时器
      for (const [key, timer] of timers) {
        const id = key.split(':')[0];
        if (!alive.has(id) || !upcomingReminders(events, now).some((item) => item.key === key)) {
          window.clearTimeout(timer);
          timers.delete(key);
        }
      }
      for (const item of upcomingReminders(events, now)) {
        if (fired.has(item.key) || timers.has(item.key)) continue;
        const delay = Math.max(0, item.fireAt - now);
        if (delay > 2_000_000_000) continue;
        const timer = window.setTimeout(() => {
          timers.delete(item.key);
          if (fired.has(item.key)) return;
          const stillThere = useAgendaStore.getState().events.some((event) => event.id === item.eventId);
          if (!stillThere) return;
          fired.add(item.key);
          void api.invoke('app:notify', { title: item.title, body: item.body }).catch(() => undefined);
          toast(item.body, {
            tone: 'info',
            action: {
              label: '稍后 10 分钟',
              onClick: () => {
                window.setTimeout(() => {
                  if (!useAgendaStore.getState().events.some((event) => event.id === item.eventId)) return;
                  void api
                    .invoke('app:notify', { title: item.title, body: `${item.body}（稍后提醒）` })
                    .catch(() => undefined);
                }, 10 * 60 * 1000);
              },
            },
          });
        }, delay + 50);
        timers.set(item.key, timer);
      }
    };
    schedule();
    const ticker = window.setInterval(schedule, 30_000);
    const off = useAgendaStore.subscribe(() => schedule());
    return () => {
      window.clearInterval(ticker);
      off();
      for (const timer of timers.values()) window.clearTimeout(timer);
      timers.clear();
    };
  }, []);

  // 待办截止提醒：到点前不打扰，过期 90 秒内还没完成就静默通知一次；可稍后 10 分钟
  useEffect(() => {
    const fired = new Set<string>();
    const check = () => {
      const widgets = useLayoutStore.getState().doc.widgets.filter((widget) => widget.type === 'todo');
      const now = Date.now();
      for (const widget of widgets) {
        const items = (widget.settings as { items?: unknown }).items;
        if (!Array.isArray(items)) continue;
        for (const raw of items) {
          const item = raw as { id?: unknown; text?: unknown; done?: unknown; due?: unknown };
          if (!item || item.done || typeof item.id !== 'string' || typeof item.due !== 'string') continue;
          const at = new Date(item.due).getTime();
          if (!Number.isFinite(at) || at > now || now - at > 90_000) continue;
          const key = `${item.id}:${item.due}`;
          if (fired.has(key)) continue;
          fired.add(key);
          const title = '待办提醒';
          const body = String(item.text ?? '有一条待办到点了');
          void api.invoke('app:notify', { title, body }).catch(() => undefined);
          toast(body, {
            tone: 'info',
            action: {
              label: '稍后 10 分钟',
              onClick: () => {
                window.setTimeout(() => {
                  void api.invoke('app:notify', { title, body: `${body}（稍后提醒）` }).catch(() => undefined);
                }, 10 * 60 * 1000);
              },
            },
          });
        }
      }
    };
    check();
    const timer = window.setInterval(check, 30_000);
    return () => window.clearInterval(timer);
  }, []);

  // 主进程偏好（面板宽度档位 / 天气城市）回填到本地设置
  useEffect(() => {
    if (api.kind !== 'electron') return undefined;
    let alive = true;
    void api
      .invoke('app:prefs')
      .then((prefs) => {
        if (alive) useSettingsStore.getState().hydratePrefs(prefs);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);

  // 自动备份：启动后 8 秒写一份，之后每 30 分钟检查一次；内容没变就不写，主进程只保留最近 7 份（测试模式不写）
  const lastBackupRef = useRef('');
  useEffect(() => {
    if (!loaded || api.kind !== 'electron' || testMode) return undefined;
    const save = () => {
      const bundle = buildBackupBundle();
      const { exportedAt: _exportedAt, ...rest } = bundle;
      const signature = JSON.stringify(rest);
      if (signature === lastBackupRef.current) return;
      lastBackupRef.current = signature;
      void api.invoke('backup:auto', bundle).catch(() => undefined);
    };
    const first = window.setTimeout(save, 8000);
    const timer = window.setInterval(save, 30 * 60 * 1000);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(timer);
    };
  }, [loaded, testMode]);

  // 桌面同步：首次整理（系统应用收进九宫格，桌面项单个呈现），之后随桌面增删自动对齐
  const appsKeyRef = useRef('');
  useEffect(() => {
    if (!loaded || !apps.length) return;
    const key = apps.map((app) => `${app.id}|${app.name}|${app.type}`).join('\n');
    if (key === appsKeyRef.current) return;
    appsKeyRef.current = key;
    syncDesktop(apps);
  }, [loaded, apps, syncDesktop]);

  // 关窗 / 刷新前把等待防抖的布局保存立刻发出
  useEffect(() => {
    const onUnload = () => flushLayoutSave();
    window.addEventListener('beforeunload', onUnload);
    window.addEventListener('pagehide', onUnload);
    return () => {
      window.removeEventListener('beforeunload', onUnload);
      window.removeEventListener('pagehide', onUnload);
    };
  }, []);

  // 强调色跟随壁纸：预设壁纸直接查表，自定义壁纸从图片像素里挑最接近的预设色
  useEffect(() => {
    if (!accentAuto) {
      setAutoAccent(accent);
      return undefined;
    }
    let alive = true;
    if (wallpaper === 'custom' && wallpaperCustom) {
      void accentFromImage(wallpaperCustom).then((key) => {
        if (alive) setAutoAccent(key);
      });
    } else {
      setAutoAccent(accentForWallpaper(wallpaper));
    }
    return () => {
      alive = false;
    };
  }, [accentAuto, accent, wallpaper, wallpaperCustom]);

  // 外观：主题 / 强调色 / 毛玻璃强度 / 壁纸；跟随系统时监听系统深浅色变化
  const effectiveAccent = accentAuto ? autoAccent : accent;
  useEffect(() => {
    applyAppearance({ theme, accent: effectiveAccent, glassBlur, wallpaper, wallpaperCustom });
    if (theme !== 'system' || typeof window.matchMedia !== 'function') return undefined;
    const media = window.matchMedia('(prefers-color-scheme: light)');
    const onChange = () => applyAppearance({ theme, accent: effectiveAccent, glassBlur, wallpaper, wallpaperCustom });
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, [theme, effectiveAccent, glassBlur, wallpaper, wallpaperCustom]);

  // 贴边兜底：只要主进程把窗口缩到了细条宽度，就强制进入折叠态以显示边缘箭头
  useEffect(() => {
    if (api.kind !== 'electron') return undefined;
    const sync = () => {
      if (window.innerWidth > 80 || useUiStore.getState().collapsed) return;
      void api
        .invoke('panel:info')
        .then((info) => {
          if (info.collapsed) useUiStore.getState().setCollapsed(true);
        })
        .catch(() => {
          if (window.innerWidth <= 40) useUiStore.getState().setCollapsed(true);
        });
    };
    window.addEventListener('resize', sync);
    return () => window.removeEventListener('resize', sync);
  }, []);

  // ---------- 贴边隐藏 ----------

  const collapseTimer = useRef<number | null>(null);
  const collapseAnim = useRef<number | null>(null);
  const pressedRef = useRef(false);

  const cancelCollapse = useCallback(() => {
    if (collapseTimer.current !== null) {
      window.clearTimeout(collapseTimer.current);
      collapseTimer.current = null;
    }
  }, []);

  const collapseNow = useCallback(() => {
    if (useUiStore.getState().collapsed) return;
    // 设置 / 搜索 / 九宫格等弹层还开着时绝不收起，避免面板滑走后弹层把边缘箭头区域顶掉
    if (document.querySelector('[data-modal]')) return;
    if (collapseAnim.current !== null) window.clearTimeout(collapseAnim.current);
    if (api.kind !== 'electron') {
      setCollapsed(true);
      return;
    }
    // 先播放面板滑出动画，结束后主进程再把窗口缩成屏幕右缘的细条
    setCollapsed(true);
    collapseAnim.current = window.setTimeout(() => {
      collapseAnim.current = null;
      void api.invoke('panel:set-collapsed', true).catch(() => undefined);
    }, 320);
  }, [setCollapsed]);

  const expandNow = useCallback(() => {
    if (collapseTimer.current !== null) {
      window.clearTimeout(collapseTimer.current);
      collapseTimer.current = null;
    }
    if (collapseAnim.current !== null) {
      window.clearTimeout(collapseAnim.current);
      collapseAnim.current = null;
      // 动画尚未结束、主进程还没缩窗口：直接恢复即可
      setCollapsed(false);
      return;
    }
    if (!useUiStore.getState().collapsed) return;
    if (api.kind !== 'electron') {
      setCollapsed(false);
      return;
    }
    void api
      .invoke('panel:set-collapsed', false)
      .then((info) => {
        useViewportStore.getState().setPanelSize(info.width, info.height);
        setCollapsed(false);
      })
      .catch(() => setCollapsed(false));
  }, [setCollapsed]);

  useEffect(() => {
    if (edgeHide) return undefined;
    cancelCollapse();
    if (useUiStore.getState().collapsed) expandNow();
    return undefined;
  }, [edgeHide, cancelCollapse, expandNow]);

  useEffect(() => {
    if (api.kind !== 'electron' || !edgeHide) return undefined;
    const canAutoCollapse = () => {
      if (!useSettingsStore.getState().edgeHide) return false;
      if (useLayoutStore.getState().editMode) return false;
      if (pressedRef.current) return false;
      if (document.querySelector('[data-modal], [data-ctx-menu]')) return false;
      // 正在输入（便签 / 待办 / 日历 / 天气城市）时绝不收起，否则鼠标一移开打字就被打断；
      // 但如果窗口已经失焦（用户切去别的应用），则不再拦着收起，避免输入框残留焦点让贴边隐藏失效
      const active = document.activeElement as HTMLElement | null;
      if (
        active &&
        document.hasFocus() &&
        (active.tagName === 'INPUT' ||
          active.tagName === 'TEXTAREA' ||
          active.tagName === 'SELECT' ||
          active.isContentEditable)
      ) {
        return false;
      }
      return true;
    };
    const scheduleCollapse = () => {
      cancelCollapse();
      collapseTimer.current = window.setTimeout(() => {
        collapseTimer.current = null;
        if (canAutoCollapse()) collapseNow();
      }, 650);
    };
    const onLeave = () => scheduleCollapse();
    const onEnter = () => cancelCollapse();
    const onDown = () => {
      pressedRef.current = true;
      cancelCollapse();
    };
    const onUp = () => {
      pressedRef.current = false;
    };
    const rootEl = document.documentElement;
    rootEl.addEventListener('mouseleave', onLeave);
    rootEl.addEventListener('mouseenter', onEnter);
    window.addEventListener('pointerdown', onDown, true);
    window.addEventListener('pointerup', onUp, true);
    window.addEventListener('pointercancel', onUp, true);
    // 打开九宫格 / 设置 / 搜索等弹层时，立刻取消已经排队的收起计时
    const modalObserver = new MutationObserver(() => {
      if (document.querySelector('[data-modal], [data-ctx-menu]')) cancelCollapse();
    });
    modalObserver.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['data-modal', 'data-ctx-menu'],
    });
    return () => {
      cancelCollapse();
      modalObserver.disconnect();
      rootEl.removeEventListener('mouseleave', onLeave);
      rootEl.removeEventListener('mouseenter', onEnter);
      window.removeEventListener('pointerdown', onDown, true);
      window.removeEventListener('pointerup', onUp, true);
      window.removeEventListener('pointercancel', onUp, true);
    };
  }, [edgeHide, cancelCollapse, collapseNow]);

  // 万一在弹层还开着时面板已经进入收起状态（如被外部指令收起），把弹层按 Esc 关掉，别挡着边缘箭头
  useEffect(() => {
    if (!collapsed) return;
    if (!document.querySelector('[data-modal]')) return;
    window.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true }),
    );
  }, [collapsed]);

  // AI API Key 走系统 safeStorage 加密存储：启动从主进程取回，改动时加密写回
  const aiKey = useSettingsStore((s) => s.aiKey);
  const aiKeyLoadedRef = useRef(false);
  useEffect(() => {
    if (api.kind !== 'electron') {
      aiKeyLoadedRef.current = true;
      return;
    }
    let alive = true;
    void api
      .invoke('secret:get')
      .then((key) => {
        if (!alive) return;
        useSettingsStore.getState().setAiConfig({ key });
        aiKeyLoadedRef.current = true;
      })
      .catch(() => {
        aiKeyLoadedRef.current = true;
      });
    return () => {
      alive = false;
    };
  }, []);
  useEffect(() => {
    if (api.kind !== 'electron' || !aiKeyLoadedRef.current) return undefined;
    const timer = window.setTimeout(() => {
      void api.invoke('secret:set', aiKey).catch(() => undefined);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [aiKey]);

  // 隐藏 Windows 桌面图标：默认开启，由设置开关控制；退出应用时主进程恢复
  useEffect(() => {
    if (api.kind !== 'electron') return;
    void api.invoke('desktop:set-icons-hidden', hideDesktopIcons).catch(() => undefined);
  }, [hideDesktopIcons]);

  // 把本地保存的快捷键表同步给主进程（启动 + 每次改动）
  useEffect(() => {
    if (api.kind !== 'electron') return;
    void api
      .invoke('shortcuts:apply', shortcuts)
      .then((status) => useSettingsStore.getState().setShortcutStatus(status ?? {}))
      .catch(() => useSettingsStore.getState().setShortcutStatus({}));
  }, [shortcuts]);

  // 托盘菜单 / 全局快捷键指令
  useEffect(() => {
    if (api.kind !== 'electron') return undefined;
    return api.onShell((command) => {
      const layout = useLayoutStore.getState();
      const settings = useSettingsStore.getState();
      const ui = useUiStore.getState();
      if (command.type === 'set-edit') {
        if (layout.editMode !== command.value) layout.setEditMode(command.value);
      } else if (command.type === 'set-auto-start') {
        settings.setAutoStart(command.value);
      } else if (command.type === 'open-settings') {
        if (command.tab) ui.setSettingsTab(command.tab);
        ui.setSettingsOpen(true);
      } else if (command.type === 'toggle-search') {
        ui.togglePalette();
      } else if (command.type === 'run-plugin') {
        window.dispatchEvent(new CustomEvent('fudao:open-plugin', { detail: command.pluginId }));
      } else if (command.type === 'toggle-mute') {
        void api.invoke('system:action', { action: 'media', key: 'mute' }).catch(() => undefined);
      } else if (command.type === 'open-tools') {
        window.dispatchEvent(new CustomEvent('fudao:open-plugin', { detail: '' }));
      } else if (command.type === 'update-status') {
        useSettingsStore.getState().setUpdateState({
          status: command.status,
          version: command.version ?? '',
          message: command.message ?? '',
        });
        if (command.status === 'error') toast(command.message || '更新失败', { tone: 'error' });
        else toast(command.message || (command.status === 'downloaded' ? '新版本已下载，重启后安装' : '发现新版本'), { tone: 'success' });
      } else if (command.type === 'sync-desktop') {
        void api
          .invoke('apps:rescan')
          .then(async () => {
            await new Promise((resolve) => setTimeout(resolve, 160));
            useLayoutStore.getState().syncDesktop(useDataStore.getState().snapshot.apps);
            toast('已同步桌面与文件', { tone: 'success' });
          })
          .catch(() => toast('同步失败：无法与主进程通信', { tone: 'error' }));
      }
    });
  }, []);

  // 把编辑状态同步给托盘菜单，保证勾选态与界面一致
  useEffect(() => {
    if (api.kind !== 'electron') return;
    void api.invoke('tray:sync', { editMode });
  }, [editMode]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (isImeComposing(event)) return;
      const key = event.key.toLowerCase();
      const ui = useUiStore.getState();
      // 这两个快捷键在输入框里也生效（例如在便签里也能直接呼出搜索）
      if (event.ctrlKey && key === 'k') {
        event.preventDefault();
        if (ui.collapsed) expandNow();
        ui.togglePalette();
        return;
      }
      if (event.ctrlKey && key === ',') {
        event.preventDefault();
        if (ui.collapsed) expandNow();
        ui.toggleSettings();
        return;
      }

      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
      // 浮层打开时把快捷键让给浮层自己处理（Esc 关闭浮层而不是退出编辑）
      if (document.querySelector('[data-modal]')) return;

      if (event.ctrlKey && key === 'e') {
        event.preventDefault();
        if (useUiStore.getState().collapsed) expandNow();
        setEditMode(!useLayoutStore.getState().editMode);
      } else if (event.ctrlKey && !event.shiftKey && key === 'z') {
        event.preventDefault();
        undo();
      } else if (event.key === 'Escape') {
        if (useLayoutStore.getState().editMode) setEditMode(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [setEditMode, undo, expandNow]);

  useEffect(() => initMagneticButtons(), []);

  return (
    <div
      className={`shell${collapsed ? ' is-collapsed' : ''}${editMode ? ' is-editing' : ''}`}
      data-panel-collapsed={collapsed}
    >
      <button
        type="button"
        className="edge"
        data-edge
        aria-label="展开面板"
        title="展开面板"
        onPointerEnter={edgeHide ? expandNow : undefined}
        onMouseEnter={edgeHide ? expandNow : undefined}
        onClick={expandNow}
      >
        <span className="edge__chevron" aria-hidden="true">
          {panelEdge === 'left' ? '›' : '‹'}
        </span>
      </button>
      <div className="panel">
        <div className="panel__sheen" aria-hidden="true" />
        {!edgeHide && !collapsed && (
          <button
            type="button"
            className="manual-collapse"
            data-manual-collapse
            aria-label="收起面板"
            title="收起面板"
            onClick={collapseNow}
          >
            <span aria-hidden="true">{panelEdge === 'left' ? '‹' : '›'}</span>
          </button>
        )}
        {loaded && (
          <>
            <Desktop onCollapse={collapseNow} />
            <PluginHost />
            <EditBar />
            {settingsOpen && <SettingsPanel />}
            {paletteOpen && <CommandPalette />}
            {showOnboarding && (
              <Onboarding
                onClose={() => {
                  localStorage.setItem('fudao.onboarded', '1');
                  setShowOnboarding(false);
                }}
              />
            )}
            <ToastHost />
          </>
        )}
      </div>
    </div>
  );
}
