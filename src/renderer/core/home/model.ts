import type { AppInfo, HomeItem, FolderItem, AppKind } from '@shared/schema';
import { newId } from '@/core/layout/defaults';

export type Category = '办公' | '开发' | '娱乐' | '系统' | '设计' | '其他';
export const CATEGORIES: Category[] = ['办公', '开发', '娱乐', '系统', '设计', '其他'];

const KEYWORDS: Record<Exclude<Category, '其他'>, string[]> = {
  办公: [
    '微信', '邮件', '钉钉', '飞书', '日历', 'word', 'excel', 'powerpoint', 'ppt', 'wps',
    '笔记', '待办', '会议', '文档', 'outlook', 'teams', '便签', '企业微信', 'office', 'onedrive',
  ],
  开发: [
    'code', 'visual studio', '终端', 'terminal', 'cmd', '命令提示符', 'powershell', 'git',
    'github', 'python', 'node', 'java', '开发', '数据库', 'mysql', 'postgres', 'docker',
    'postman', 'idea', 'pycharm', 'webstorm', 'sublime', 'vim', 'android studio', 'xshell', 'putty',
  ],
  娱乐: [
    '音乐', '视频', '播放', '游戏', 'steam', '网易云', 'qq音乐', '爱奇艺', 'bilibili', '哔哩',
    '抖音', '相册', '照片', '影音', 'potplayer', 'vlc', '酷狗',
  ],
  系统: [
    '设置', '控制面板', '计算器', '记事本', '画图', '文件资源管理器', '资源管理器', '任务管理器',
    '回收站', '截图', '系统信息', '运行', 'explorer', 'settings', '命令提示符', 'cmd', 'powershell',
  ],
  设计: ['设计', 'photoshop', 'figma', 'blender', '剪映', 'illustrator', 'premiere', 'canva', 'sketch', '建模'],
};

export function categoryOf(name: string): Category {
  const lower = name.toLowerCase();
  for (const category of CATEGORIES) {
    if (category === '其他') continue;
    if (KEYWORDS[category].some((word) => lower.includes(word))) return category;
  }
  return '其他';
}

/** 系统内置应用：只认主进程标记的 type，不再按名称猜测（桌面文件可能恰好叫「设置」） */
export function isSystemApp(app: AppInfo): boolean {
  return (app.type ?? 'shortcut') === 'system';
}

export function isDesktopApp(app: AppInfo): boolean {
  return (app.type ?? 'shortcut') !== 'system';
}

export function dedupeApps<T extends { id: string }>(apps: T[]): T[] {
  const seen = new Set<string>();
  const out: T[] = [];
  for (const app of apps) {
    if (seen.has(app.id)) continue;
    seen.add(app.id);
    out.push(app);
  }
  return out;
}

/** 把数据源的 AppInfo 收成布局里存的精简结构（不存图标） */
export function toAppRef(app: AppInfo): AppInfo {
  const ref: AppInfo = {
    id: app.id,
    name: app.name,
    path: app.path,
    type: (app.type ?? 'shortcut') as AppKind,
  };
  if (app.manual) ref.manual = true;
  return ref;
}

export function autoFolderName(apps: Array<{ name: string }>): string {
  if (!apps.length) return '九宫格';
  const tally = new Map<Category, number>();
  for (const app of apps) {
    const category = categoryOf(app.name);
    tally.set(category, (tally.get(category) ?? 0) + 1);
  }
  const sorted = [...tally.entries()].sort((a, b) => b[1] - a[1]);
  const [topCategory, topCount] = sorted[0];
  if (topCategory !== '其他' && topCount >= 2) return topCategory;
  return '九宫格';
}

export function appsOf(item: HomeItem): AppInfo[] {
  return item.kind === 'folder' ? item.apps : [toAppRef(item)];
}

export function containsApp(items: HomeItem[], appId: string): boolean {
  return items.some(
    (item) =>
      (item.kind === 'app' && item.id === appId) ||
      (item.kind === 'folder' && item.apps.some((a) => a.id === appId)),
  );
}

/**
 * 默认整理手边图标流：
 * - 内置系统应用（≥2 个）统一收进一个「系统」九宫格，排在第一个；
 * - 桌面同步来的快捷方式、文件、文件夹全部以单个图标呈现，按桌面顺序排在后面。
 */
export function buildInitialHomeApps(apps: AppInfo[]): { items: HomeItem[]; changed: boolean } {
  const unique = dedupeApps(apps);
  if (!unique.length) return { items: [], changed: false };
  const system = unique.filter((app) => isSystemApp(app));
  const others = unique.filter((app) => !isSystemApp(app));

  const items: HomeItem[] = [];
  if (system.length >= 2) {
    const folder: FolderItem = {
      kind: 'folder',
      id: newId('grid'),
      name: '系统',
      apps: system.map(toAppRef),
    };
    items.push(folder);
  } else {
    for (const app of system) items.push({ kind: 'app', ...toAppRef(app) });
  }
  for (const app of others) {
    if (items.length >= 160) break;
    items.push({ kind: 'app', ...toAppRef(app) });
  }
  return { items, changed: true };
}

/**
 * 把手边图标流与当前桌面同步项对齐：
 * - 桌面已删除的快捷方式 / 文件（无论在图标流里还是九宫格里）一起移除；
 * - 名称变化的原地更新；九宫格只剩 1 个成员时还原成独立图标，空了就删掉；
 * - 桌面上新增、面板里还没有的项，按桌面顺序追加到流末尾；
 * - 用户的排列顺序、九宫格归属与组件都不受影响。
 */
export function syncHomeApps(
  items: HomeItem[],
  apps: AppInfo[],
): { items: HomeItem[]; changed: boolean; added: number; removed: number } {
  const desktop = apps.filter((app) => !isSystemApp(app));
  const system = apps.filter((app) => isSystemApp(app));
  const desktopById = new Map(desktop.map((app) => [app.id, app]));
  const systemById = new Map(system.map((app) => [app.id, app]));
  const refresh = (app: AppInfo): AppInfo | null => {
    // 手动添加的应用 / 文件不依赖桌面：永远保留
    if (app.manual) return toAppRef(app);
    if (isSystemApp(app)) {
      const hit = systemById.get(app.id);
      return hit ? toAppRef(hit) : null;
    }
    const hit = desktopById.get(app.id);
    return hit ? toAppRef(hit) : null;
  };

  let removed = 0;
  const next: HomeItem[] = [];
  for (const item of items) {
    if (item.kind === 'app') {
      const fresh = refresh(item);
      if (!fresh) {
        removed += 1;
        continue;
      }
      next.push({ ...item, name: fresh.name, path: fresh.path, type: fresh.type });
      continue;
    }
    const members: AppInfo[] = [];
    for (const member of item.apps) {
      const fresh = refresh(member);
      if (fresh) members.push(fresh);
      else removed += 1;
    }
    if (members.length === item.apps.length) {
      next.push({ ...item, apps: members });
    } else if (members.length >= 2) {
      next.push({ ...item, apps: members });
    } else if (members.length === 1) {
      next.push({ kind: 'app', ...members[0] });
    }
    // members.length === 0：整个九宫格一起移除
  }

  const present = new Set<string>();
  const presentPaths = new Set<string>();
  for (const item of next) {
    if (item.kind === 'app') {
      present.add(item.id);
      presentPaths.add(item.path.toLowerCase());
    } else {
      for (const app of item.apps) {
        present.add(app.id);
        presentPaths.add(app.path.toLowerCase());
      }
    }
  }

  let added = 0;
  for (const app of desktop) {
    if (present.has(app.id) || presentPaths.has(app.path.toLowerCase())) continue;
    if (next.length >= 200) break;
    next.push({ kind: 'app', ...toAppRef(app) });
    present.add(app.id);
    presentPaths.add(app.path.toLowerCase());
    added += 1;
  }

  const changed = removed > 0 || added > 0 || JSON.stringify(next) !== JSON.stringify(items);
  if (!changed) return { items, changed: false, added: 0, removed: 0 };
  return { items: next, changed, added, removed };
}

/**
 * 把一个图标拖到另一个图标上：两个应用合成九宫格；拖进九宫格则并入其中。
 * 合并后的九宫格占目标的位置（顺序），被拖条目从流里移除。
 */
export function mergeHomeItems(items: HomeItem[], draggedId: string, targetId: string): HomeItem[] | null {
  const dragged = items.find((i) => i.id === draggedId);
  const target = items.find((i) => i.id === targetId);
  if (!dragged || !target || dragged.id === target.id) return null;
  // 先移除被拖条目，再把目标位置替换成合并结果，避免合并结果复用被拖 id 时被误删
  const rest = items.filter((i) => i.id !== dragged.id);
  const replaceTarget = (replacement: HomeItem) =>
    rest.map((i) => (i.id === target.id ? replacement : i));

  if (dragged.kind === 'folder' && target.kind === 'folder') {
    return replaceTarget({ ...target, apps: dedupeApps([...target.apps, ...dragged.apps]) });
  }
  if (dragged.kind === 'app' && target.kind === 'app') {
    const folder: FolderItem = {
      kind: 'folder',
      id: newId('grid'),
      name: autoFolderName([dragged, target]),
      apps: [toAppRef(dragged), toAppRef(target)],
    };
    return replaceTarget(folder);
  }
  if (target.kind === 'folder') {
    return replaceTarget({ ...target, apps: dedupeApps([...target.apps, ...appsOf(dragged)]) });
  }
  // 拖的是九宫格、目标是单个图标：九宫格吞下目标，占用目标的位置
  const targetFolder = dragged as FolderItem;
  const merged: FolderItem = {
    ...targetFolder,
    apps: dedupeApps([...targetFolder.apps, ...appsOf(target)]),
  };
  return replaceTarget(merged);
}

export function renameFolderInList(items: HomeItem[], folderId: string, name: string): HomeItem[] {
  return items.map((item) =>
    item.id === folderId && item.kind === 'folder' ? { ...item, name } : item,
  );
}

/** 校验九宫格重命名：非空、长度限制、不与同级九宫格重名 */
export function folderNameError(items: HomeItem[], folderId: string, rawName: string): string | null {
  const name = rawName.trim();
  if (!name) return '名称不能为空';
  if (name.length > 12) return '名称最多 12 个字';
  const duplicate = items.some(
    (item) => item.kind === 'folder' && item.id !== folderId && item.name === name,
  );
  return duplicate ? '已有同名九宫格' : null;
}

/**
 * 从九宫格移出一个应用并放回图标流（紧跟在九宫格后面）：
 * - 九宫格剩 2 个以上：九宫格原地保留，被移出的成员排在它后面；
 * - 剩 1 个：九宫格原地还原为这个独立图标，被移出的成员排在后面；
 * - 剩 0 个：九宫格消失，被移出的成员接替它原来的位置。
 */
export function detachAppFromFolder(items: HomeItem[], folderId: string, appId: string): HomeItem[] {
  return items.flatMap((item) => {
    if (item.id !== folderId || item.kind !== 'folder') return [item];
    const member = item.apps.find((app) => app.id === appId);
    if (!member) return [item];
    const remaining = item.apps.filter((app) => app.id !== appId);
    const standalone: HomeItem = { kind: 'app', ...toAppRef(member) };
    if (remaining.length === 0) return [standalone];
    if (remaining.length === 1) return [{ kind: 'app', ...remaining[0] }, standalone];
    return [{ ...item, apps: remaining }, standalone];
  });
}

/** 从九宫格移出一个应用（只改九宫格成员，不处理放回；保留给需要纯成员操作的场景） */
export function removeAppFromFolder(items: HomeItem[], folderId: string, appId: string): HomeItem[] {
  return items.flatMap((item) => {
    if (item.id !== folderId || item.kind !== 'folder') return [item];
    const remaining = item.apps.filter((app) => app.id !== appId);
    if (remaining.length === 0) return [];
    if (remaining.length === 1) return [{ kind: 'app' as const, ...remaining[0] }];
    return [{ ...item, apps: remaining }];
  });
}

export function reorder<T>(list: T[], from: number, to: number): T[] {
  if (from === to || from < 0 || from >= list.length) return list;
  const next = list.slice();
  const [moved] = next.splice(from, 1);
  next.splice(Math.max(0, Math.min(to, next.length)), 0, moved);
  return next;
}

/** 把元素移动到指定下标（越界夹取）；与 reorder 的区别是 to 指「移走后的目标位置」 */
export function moveTo<T>(list: T[], from: number, to: number): T[] {
  if (from < 0 || from >= list.length) return list;
  const clamped = Math.max(0, Math.min(to, list.length - 1));
  if (clamped === from) return list;
  const next = list.slice();
  const [moved] = next.splice(from, 1);
  next.splice(clamped, 0, moved);
  return next;
}

export function moveById<T extends { id: string }>(list: T[], id: string, toIndex: number): T[] {
  const from = list.findIndex((item) => item.id === id);
  if (from < 0) return list;
  return moveTo(list, from, toIndex);
}

/** 把条目移动到另一个条目之前 / 之后 */
export function moveBeside<T extends { id: string }>(
  list: T[],
  id: string,
  targetId: string,
  side: 'before' | 'after',
): T[] {
  const moving = list.find((item) => item.id === id);
  const target = list.find((item) => item.id === targetId);
  if (!moving || !target || id === targetId) return list;
  const rest = list.filter((item) => item.id !== id);
  const targetIndex = rest.findIndex((item) => item.id === targetId);
  const insertAt = side === 'before' ? targetIndex : targetIndex + 1;
  const next = rest.slice();
  next.splice(insertAt, 0, moving);
  return next;
}

export function reorderFolderApps(items: HomeItem[], folderId: string, from: number, to: number): HomeItem[] {
  return items.map((item) =>
    item.id === folderId && item.kind === 'folder' ? { ...item, apps: reorder(item.apps, from, to) } : item,
  );
}

/** 在指定位置插入元素（越界自动夹取），用于「移除后撤销」恢复原位 */
export function insertAt<T>(list: T[], index: number, item: T): T[] {
  const next = list.slice();
  next.splice(Math.max(0, Math.min(index, next.length)), 0, item);
  return next;
}

/** ---------- 自动归组（按类型把散落图标收进九宫格） ---------- */
type AutoGroupKey = 'shortcut' | 'dir' | 'docs' | 'images' | 'media' | 'archives' | 'other';

const AUTO_GROUP_LABELS: Record<AutoGroupKey, string> = {
  shortcut: '快捷方式',
  dir: '文件夹',
  docs: '文档',
  images: '图片',
  media: '音视频',
  archives: '压缩包',
  other: '其他文件',
};

const EXT_GROUP: Record<Exclude<AutoGroupKey, 'shortcut' | 'dir' | 'other'>, Set<string>> = {
  docs: new Set(['doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'pdf', 'txt', 'md', 'rtf', 'csv', 'wps', 'et', 'dps']),
  images: new Set(['jpg', 'jpeg', 'png', 'gif', 'webp', 'bmp', 'svg', 'ico', 'heic', 'raw', 'psd']),
  media: new Set(['mp4', 'mkv', 'avi', 'mov', 'wmv', 'flv', 'mp3', 'wav', 'flac', 'm4a', 'ogg', 'aac']),
  archives: new Set(['zip', 'rar', '7z', 'tar', 'gz', 'iso']),
};

export function autoGroupKeyOf(app: { type?: string; name: string; path?: string }): AutoGroupKey {
  const type = app.type ?? 'shortcut';
  if (type === 'shortcut' || type === 'system') return 'shortcut';
  if (type === 'dir') return 'dir';
  const source = app.path && app.path.includes('.') ? app.path : app.name;
  const ext = source.includes('.') ? source.slice(source.lastIndexOf('.') + 1).toLowerCase() : '';
  if (EXT_GROUP.docs.has(ext)) return 'docs';
  if (EXT_GROUP.images.has(ext)) return 'images';
  if (EXT_GROUP.media.has(ext)) return 'media';
  if (EXT_GROUP.archives.has(ext)) return 'archives';
  return 'other';
}

export interface AutoGroupResult {
  items: HomeItem[];
  /** 实际移动进九宫格的散落图标数量 */
  moved: number;
  /** 新创建的九宫格数量（追加到已有同名九宫格不算） */
  groups: number;
}

/**
 * 自动归组：只动顶层散落图标，不改已有九宫格与它们的顺序。
 * 同类型 ≥2 个才合并；若已有同名九宫格（如上次自动归组留下的「快捷方式」），新成员直接并进去。
 */
export function autoGroupHomeItems(items: HomeItem[]): AutoGroupResult {
  const loose = items.filter((item): item is Extract<HomeItem, { kind: 'app' }> => item.kind === 'app');
  const byKey = new Map<AutoGroupKey, Array<Extract<HomeItem, { kind: 'app' }>>>();
  for (const app of loose) {
    const key = autoGroupKeyOf(app);
    const list = byKey.get(key) ?? [];
    list.push(app);
    byKey.set(key, list);
  }
  const keys = new Set([...byKey.entries()].filter(([, list]) => list.length >= 2).map(([key]) => key));
  if (!keys.size) return { items, moved: 0, groups: 0 };

  const existingByKey = new Map<AutoGroupKey, FolderItem>();
  for (const item of items) {
    if (item.kind !== 'folder') continue;
    for (const key of keys) {
      if (item.name === AUTO_GROUP_LABELS[key] && !existingByKey.has(key)) existingByKey.set(key, item);
    }
  }

  const addedToExisting = new Map<string, AppInfo[]>();
  const createdByKey = new Map<AutoGroupKey, FolderItem>();
  let moved = 0;
  for (const key of keys) {
    const members = byKey.get(key) ?? [];
    const existing = existingByKey.get(key);
    if (existing) {
      const knownPaths = new Set(existing.apps.map((app) => app.path.toLowerCase()));
      const fresh = members.filter((app) => !knownPaths.has(app.path.toLowerCase())).map(toAppRef);
      if (fresh.length) {
        addedToExisting.set(existing.id, fresh);
        moved += fresh.length;
      }
    } else {
      createdByKey.set(key, {
        kind: 'folder',
        id: newId('grid'),
        name: AUTO_GROUP_LABELS[key],
        apps: members.map(toAppRef),
      });
      moved += members.length;
    }
  }
  if (moved === 0) return { items, moved: 0, groups: 0 };

  const emitted = new Set<AutoGroupKey>();
  const out: HomeItem[] = [];
  for (const item of items) {
    if (item.kind === 'folder') {
      const additions = addedToExisting.get(item.id);
      out.push(additions ? { ...item, apps: dedupeApps([...item.apps, ...additions]) } : item);
      continue;
    }
    const key = autoGroupKeyOf(item);
    if (!keys.has(key)) {
      out.push(item);
      continue;
    }
    if (existingByKey.has(key)) continue;
    const created = createdByKey.get(key);
    if (created && !emitted.has(key)) {
      emitted.add(key);
      out.push(created);
    }
  }
  return { items: out, moved, groups: createdByKey.size };
}
