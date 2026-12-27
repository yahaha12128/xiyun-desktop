import { useEffect, useRef, useState } from 'react';
import type { KeyboardEvent as ReactKeyboardEvent, ReactNode } from 'react';
import { api } from '@/bridge/api';
import { useData, useDataStore } from '@/bridge/data';
import { useIconStore } from '@/core/apps/icons';
import { colorOf, glyphOf } from '@/core/apps/visual';
import { useLayoutStore } from '@/core/layout/store';
import { registry } from '@/core/registry';
import { useSettingsStore } from '@/core/settings/store';
import { WALLPAPERS } from '@/core/theme';
import { useUiStore } from '@/core/ui/store';
import { toast } from '@/ui/toast';
import { useFocusTrap } from '@/ui/useFocusTrap';
import { isImeComposing } from '@/ui/keyboard';
import { calculate } from '@/plugins/ToolsViews';
import { evaluateExpression, fuzzyScore } from './search';
import './palette.css';

interface PaletteItem {
  id: string;
  group: string;
  title: string;
  subtitle?: string;
  icon: ReactNode;
  run: () => void;
}

interface CommandDef {
  id: string;
  title: string;
  subtitle?: string;
  icon: string;
  keywords: string[];
  run: () => void;
}

export function CommandPalette() {
  const { apps } = useData();
  const editMode = useLayoutStore((s) => s.editMode);
  const setEditMode = useLayoutStore((s) => s.setEditMode);
  const addWidget = useLayoutStore((s) => s.addWidget);
  const theme = useSettingsStore((s) => s.theme);
  const setTheme = useSettingsStore((s) => s.setTheme);
  const wallpaper = useSettingsStore((s) => s.wallpaper);
  const wallpaperCustom = useSettingsStore((s) => s.wallpaperCustom);
  const setWallpaper = useSettingsStore((s) => s.setWallpaper);
  const autoStart = useSettingsStore((s) => s.autoStart);
  const setAutoStart = useSettingsStore((s) => s.setAutoStart);
  const edgeHide = useSettingsStore((s) => s.edgeHide);
  const setEdgeHide = useSettingsStore((s) => s.setEdgeHide);
  const setSettingsOpen = useUiStore((s) => s.setSettingsOpen);
  const icons = useIconStore((s) => s.icons);

  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const [fileHits, setFileHits] = useState<Array<{ path: string; name: string; size: number }>>([]);
  const [translateHit, setTranslateHit] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const barRef = useRef<HTMLDivElement>(null);
  useFocusTrap(barRef, { initialFocus: '.palette__input' });

  const close = () => useUiStore.getState().setPaletteOpen(false);

  useEffect(() => {
    inputRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        useUiStore.getState().setPaletteOpen(false);
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);

  useEffect(() => {
    setActive(0);
  }, [query]);

  // 本地文件搜索（桌面 / 文档 / 下载）
  useEffect(() => {
    const q = query.trim();
    if (api.kind !== 'electron' || q.length < 2) {
      setFileHits([]);
      return undefined;
    }
    let alive = true;
    const timer = window.setTimeout(() => {
      void api
        .invoke('files:search', q)
        .then((hits) => {
          if (alive) setFileHits(hits);
        })
        .catch(() => {
          if (alive) setFileHits([]);
        });
    }, 260);
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
  }, [query]);

  // 输入「译 你好」直接翻译
  useEffect(() => {
    const match = /^(?:译|翻译|tr|translate)\s+(.+)$/i.exec(query.trim());
    if (!match || api.kind !== 'electron') {
      setTranslateHit('');
      return undefined;
    }
    let alive = true;
    const timer = window.setTimeout(() => {
      void api
        .invoke('translate:text', { text: match[1], from: 'auto', to: 'zh-CN' })
        .then((res) => {
          if (alive) setTranslateHit(res.ok ? res.text : '');
        })
        .catch(() => undefined);
    }, 320);
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
  }, [query]);

  const launch = (path: string, name: string) => {
    close();
    void api
      .invoke('apps:launch', path)
      .then((ok) => {
        if (!ok) toast(`启动「${name}」失败：快捷方式可能已失效`, { tone: 'error' });
      })
      .catch(() => toast('启动失败：无法与主进程通信', { tone: 'error' }));
  };

  const commands: CommandDef[] = [
    {
      id: 'settings',
      title: '打开设置',
      subtitle: '外观与壁纸 · 行为 · 数据',
      icon: '⚙',
      keywords: ['settings', 'config', 'shezhi', '偏好', '配置'],
      run: () => {
        close();
        setSettingsOpen(true);
      },
    },
    {
      id: 'edit',
      title: editMode ? '完成整理' : '整理模式',
      subtitle: 'Ctrl + E',
      icon: editMode ? '✓' : '✎',
      keywords: ['edit', 'bianji', '整理', '布局', '拖动', '移动'],
      run: () => {
        close();
        setEditMode(!editMode);
      },
    },
    {
      id: 'sync',
      title: '同步桌面与文件',
      subtitle: '重新读取桌面上的快捷方式、文件与文件夹',
      icon: '⟳',
      keywords: ['sync', 'tongbu', '同步', '桌面', '刷新', '文件'],
      run: () => {
        close();
        void api
          .invoke('apps:rescan')
          .then(async () => {
            await new Promise((resolve) => setTimeout(resolve, 160));
            useLayoutStore.getState().syncDesktop(useDataStore.getState().snapshot.apps);
            toast('已同步桌面与文件', { tone: 'success' });
          })
          .catch(() => toast('同步失败：无法与主进程通信', { tone: 'error' }));
      },
    },
    {
      id: 'edge-hide',
      title: edgeHide ? '关闭贴边隐藏' : '开启贴边隐藏',
      subtitle: edgeHide ? '当前：鼠标移出后自动收成右缘细条' : '当前：面板常驻展开',
      icon: '⇥',
      keywords: ['edge', 'hide', 'tiebian', '贴边', '隐藏', '收起', '自动'],
      run: () => {
        close();
        setEdgeHide(!edgeHide);
        toast(!edgeHide ? '已开启贴边隐藏' : '已关闭贴边隐藏', { tone: 'info' });
      },
    },
    {
      id: 'theme-dark',
      title: '主题：深色',
      subtitle: theme === 'dark' ? '当前' : '深空蓝紫',
      icon: '◐',
      keywords: ['theme', 'dark', 'shense', '主题', '深色', '夜间'],
      run: () => {
        setTheme('dark');
        toast('已切换为深色主题');
        close();
      },
    },
    {
      id: 'theme-light',
      title: '主题：浅色',
      subtitle: theme === 'light' ? '当前' : '明亮清爽',
      icon: '◑',
      keywords: ['theme', 'light', 'qianse', '主题', '浅色', '白天'],
      run: () => {
        setTheme('light');
        toast('已切换为浅色主题');
        close();
      },
    },
    {
      id: 'theme-system',
      title: '主题：跟随系统',
      subtitle: theme === 'system' ? '当前' : '随 Windows 深浅色自动切换',
      icon: '◒',
      keywords: ['theme', 'system', 'suixitong', '主题', '跟随', '自动'],
      run: () => {
        setTheme('system');
        toast('已切换为跟随系统主题');
        close();
      },
    },
  ];

  for (const preset of WALLPAPERS) {
    commands.push({
      id: `wall-${preset.id}`,
      title: `壁纸：${preset.name}`,
      subtitle: wallpaper === preset.id ? '当前' : '预设壁纸',
      icon: '◈',
      keywords: ['wallpaper', 'bizhi', '壁纸', '背景', preset.id, preset.name],
      run: () => {
        setWallpaper(preset.id);
        toast(`已切换壁纸：${preset.name}`);
        close();
      },
    });
  }
  if (wallpaperCustom) {
    commands.push({
      id: 'wall-custom',
      title: '壁纸：自定义图片',
      subtitle: wallpaper === 'custom' ? '当前' : '使用你选择的本地图片',
      icon: '◈',
      keywords: ['wallpaper', 'bizhi', '壁纸', '自定义', '图片', 'custom'],
      run: () => {
        setWallpaper('custom');
        toast('已切换为自定义壁纸');
        close();
      },
    });
  }

  const openPlugin = (pluginId: string) => {
    close();
    window.dispatchEvent(new CustomEvent('fudao:open-plugin', { detail: pluginId }));
  };
  for (const [id, name, keywords] of [
    ['shot', '截图', 'exa jietu screen shot'],
    ['translate', '翻译', 'fanyi translate'],
    ['record', '录屏', 'luping record'],
    ['ocr', 'OCR 截图识字', 'ocr shizi 文字识别'],
    ['calc', '计算器', 'jisuanqi'],
    ['unit', '单位换算', 'danwei huansuan unit'],
    ['pdf', 'PDF 工具', 'pdf hebing chaifen'],
    ['invoice', '发票 / 票据整理', 'fapiao piaoju'],
    ['diff', '文档对比', 'wendang duibi diff'],
    ['scan', '扫描件增强', 'saomiao jian zengqiang'],
    ['lan', '局域网快传', 'juyuwang kuaichuan'],
    ['qr', '二维码生成与识别', 'erweima qr'],
    ['passwords', '密码生成器', 'mima shengchengqi'],
    ['fx', '汇率换算', 'huilv huansuan'],
    ['pdfstamp', 'PDF 盖章', 'pdf gaizhang'],
    ['pdf2word', 'PDF 转 Word', 'pdf word'],
    ['img2pdf', '图片转 PDF', 'tupian pdf'],
    ['inputtest', '键盘 / 手柄测试', 'jianpan shoubing ceshi'],
    ['rmb', '数字转人民币大写', 'renminbi daxie'],
    ['age', '年龄计算器', 'nianling jisuanqi'],
    ['synonym', '同义词查询', 'tongyici'],
    ['timer', '计时器及秒表', 'jishiqi miaobiao'],
    ['horoscope', '星座运势测算', 'xingzuo yunshi'],
] as const) {
    commands.push({
      id: `plugin-${id}`,
      title: `工具：${name}`,
      subtitle: '打开插件工具箱',
      icon: '❖',
      keywords: ['tool', 'plugin', 'gongju', id, ...keywords.split(' ')],
      run: () => openPlugin(id),
    });
  }
  for (const [action, title, keywords] of [
    ['lock', '锁屏', 'suoping lock'],
    ['sleep', '睡眠', 'shuimian sleep'],
    ['recycle', '打开回收站', 'huishouzhan recycle'],
    ['taskmgr', '任务管理器', 'renwu taskmgr'],
  ] as const) {
    commands.push({
      id: `sys-${action}`,
      title: `系统：${title}`,
      subtitle: '系统操作',
      icon: '⏻',
      keywords: ['system', 'xitong', ...keywords.split(' ')],
      run: () => {
        close();
        void api
          .invoke('system:action', { action } as never)
          .then((ok) => {
            if (!ok) toast(`执行失败：${title}`, { tone: 'error' });
          })
          .catch(() => toast('无法与主进程通信', { tone: 'error' }));
      },
    });
  }

  if (api.kind === 'electron') {
    commands.push({
      id: 'autostart',
      title: autoStart ? '关闭开机自启' : '开启开机自启',
      subtitle: '登录 Windows 后自动启动汐云',
      icon: '⏻',
      keywords: ['autostart', 'ziqi', '自启', '开机', '启动'],
      run: () => {
        close();
        void api
          .invoke('app:set-auto-start', !autoStart)
          .then((next) => {
            setAutoStart(next);
            toast(next ? '已开启开机自启' : '已关闭开机自启', { tone: 'success' });
          })
          .catch(() => toast('设置开机自启失败', { tone: 'error' }));
      },
    });
  }

  for (const def of registry) {
    commands.push({
      id: `add-${def.id}`,
      title: `添加组件：${def.name}`,
      subtitle: `${def.defaultSize.w >= 3 ? '整行' : '半宽'}卡片`,
      icon: '＋',
      keywords: ['add', 'tianjia', '添加', '组件', def.id, def.name],
      run: () => {
        close();
        addWidget(def.id, def.defaultSize.w >= 3 ? 2 : 1);
        toast(`已添加「${def.name}」`, { tone: 'success' });
      },
    });
  }

  const q = query.trim();
  const items: PaletteItem[] = [];

  const pushCommands = (list: CommandDef[]) => {
    for (const command of list) {
      items.push({
        id: command.id,
        group: q ? '命令' : '快捷命令',
        title: command.title,
        subtitle: command.subtitle,
        icon: <span className="palette__cmd-icon">{command.icon}</span>,
        run: command.run,
      });
    }
  };

  const appItem = (app: { id: string; name: string; path: string }, group: string): PaletteItem => {
    const icon = icons[app.path];
    return {
      id: `app-${app.id}`,
      group,
      title: app.name,
      subtitle: app.path,
      icon: icon ? (
        <span className="palette__app-icon palette__app-icon--img">
          <img src={icon} alt="" draggable={false} />
        </span>
      ) : (
        <span className="palette__app-icon" style={{ background: colorOf(app.name) }}>
          {glyphOf(app.name)}
        </span>
      ),
      run: () => launch(app.path, app.name),
    };
  };

  if (q) {
    const calc = evaluateExpression(q);
    const unit = calc === null ? calculate(q).text : '';
    const calcResult = calc ?? (unit ? unit.split('=').slice(1).join('=').trim() : null);
    if (calcResult !== null) {
      items.push({
        id: 'calc',
        group: '计算',
        title: `${q} = ${calcResult}`,
        subtitle: '回车复制结果',
        icon: <span className="palette__cmd-icon">=</span>,
        run: () => {
          close();
          const copy = navigator.clipboard?.writeText(calcResult);
          if (copy && typeof copy.then === 'function') {
            void copy
              .then(() => toast(`已复制结果：${calcResult}`, { tone: 'success' }))
              .catch(() => toast(`结果是 ${calcResult}`));
          } else {
            toast(`结果是 ${calcResult}`);
          }
        },
      });
    }

    if (translateHit) {
      items.push({
        id: 'translate-result',
        group: '翻译',
        title: translateHit,
        subtitle: '回车复制译文',
        icon: <span className="palette__cmd-icon">译</span>,
        run: () => {
          close();
          void api
            .invoke('clipboard:write', translateHit)
            .then(() => toast('已复制译文', { tone: 'success' }))
            .catch(() => undefined);
        },
      });
    }

    for (const hit of fileHits.slice(0, 6)) {
      items.push({
        id: `file-${hit.path}`,
        group: '文件',
        title: hit.name,
        subtitle: hit.path,
        icon: <span className="palette__cmd-icon">▤</span>,
        run: () => launch(hit.path, hit.name),
      });
    }

    const matchedCommands = commands
      .map((command) => ({
        command,
        score: Math.max(
          fuzzyScore(q, command.title),
          ...command.keywords.map((keyword) => fuzzyScore(q, keyword) * 0.8),
        ),
      }))
      .filter((entry) => entry.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 6);
    pushCommands(matchedCommands.map((entry) => entry.command));

    const matchedApps = apps
      .map((app) => ({
        app,
        score: Math.max(fuzzyScore(q, app.name), fuzzyScore(q, app.path) * 0.35),
      }))
      .filter((entry) => entry.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 6);
    for (const { app } of matchedApps) items.push(appItem(app, '应用'));

    items.push({
      id: 'web',
      group: '网页',
      title: `用浏览器搜索「${q}」`,
      subtitle: 'Bing',
      icon: <span className="palette__cmd-icon">↗</span>,
      run: () => {
        close();
        void api
          .invoke('shell:open-external', `https://www.bing.com/search?q=${encodeURIComponent(q)}`)
          .then((ok) => {
            if (!ok) toast('无法打开浏览器', { tone: 'error' });
          })
          .catch(() => toast('无法与主进程通信', { tone: 'error' }));
      },
    });
  } else {
    for (const app of apps.slice(0, 4)) items.push(appItem(app, '常用应用'));
    pushCommands(commands.slice(0, 7));
  }

  const safeActive = items.length > 0 ? Math.min(active, items.length - 1) : 0;

  useEffect(() => {
    const el = listRef.current?.querySelector<HTMLElement>('.palette__item.is-active');
    el?.scrollIntoView({ block: 'nearest' });
  }, [safeActive, items.length]);

  const onInputKeyDown = (event: ReactKeyboardEvent<HTMLInputElement>) => {
    // 输入法组词中：回车用于选词、方向键用于选候选，绝不能当成执行 / 切换选项
    if (isImeComposing(event)) return;
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (items.length > 0) setActive((safeActive + 1) % items.length);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      if (items.length > 0) setActive((safeActive - 1 + items.length) % items.length);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      items[safeActive]?.run();
    }
  };

  return (
    <div
      className="overlay-backdrop palette-backdrop"
      data-modal
      data-interactive
      onPointerDown={(event) => {
        if (event.target === event.currentTarget) close();
      }}
    >
      <div className="cmdbar" ref={barRef} role="dialog" aria-modal="true" aria-label="全局搜索">
        <div className="palette__search">
          <svg className="palette__search-icon" viewBox="0 0 24 24" width="17" height="17" aria-hidden="true">
            <circle cx="11" cy="11" r="6.5" fill="none" stroke="currentColor" strokeWidth="1.8" />
            <path d="M16 16l4.5 4.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          </svg>
          <input
            ref={inputRef}
            className="palette__input"
            value={query}
            placeholder="搜索桌面应用、文件、组件、壁纸，或直接输入算式…"
            aria-label="搜索内容"
            spellCheck={false}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={onInputKeyDown}
          />
          <kbd className="palette__esc">Esc</kbd>
        </div>

        <div className="palette__list scroll-thin" ref={listRef} role="listbox" aria-label="搜索结果">
          {items.length === 0 ? (
            <div className="palette__empty">没有找到匹配的应用或命令</div>
          ) : (
            items.map((item, index) => {
              const showGroup = index === 0 || items[index - 1].group !== item.group;
              return (
                <div key={item.id}>
                  {showGroup && <div className="palette__group">{item.group}</div>}
                  <button
                    type="button"
                    role="option"
                    aria-selected={index === safeActive}
                    className={`palette__item${index === safeActive ? ' is-active' : ''}`}
                    onMouseEnter={() => setActive(index)}
                    onClick={() => item.run()}
                  >
                    <span className="palette__icon">{item.icon}</span>
                    <span className="palette__text">
                      <span className="palette__title">{item.title}</span>
                      {item.subtitle && <span className="palette__subtitle">{item.subtitle}</span>}
                    </span>
                    <span className="palette__enter">↵</span>
                  </button>
                </div>
              );
            })
          )}
        </div>

        <footer className="palette__foot">
          <span>↑↓ 选择</span>
          <span>Enter 执行</span>
          <span>Esc 关闭</span>
        </footer>
      </div>
    </div>
  );
}
