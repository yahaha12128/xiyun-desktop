import { z } from 'zod';

/** 桌面同步来的条目种类：快捷方式 / 文件 / 文件夹 / 系统内置应用 */
export const appKindSchema = z.enum(['shortcut', 'file', 'dir', 'system']);

export const appInfoSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  path: z.string(),
  type: appKindSchema.optional().default('shortcut'),
  /** 用户手动添加的应用 / 文件：桌面同步时不会被移除 */
  manual: z.boolean().optional(),
});

/**
 * 布局 v4：纵向流（此刻 / 今天 / 手边 / 工具）。
 * 不再有分页与坐标：组件用「段 + 数组顺序」排布，图标用数组顺序排进 4 列网格。
 * 卡片流以 2 列为基准：span 1 = 半宽，span 2 = 整行。
 */
export const LAYOUT_VERSION = 4;
export const CARD_SPAN_MAX = 2;

export const widgetSectionSchema = z.enum(['today', 'tools']);
export type WidgetSection = z.infer<typeof widgetSectionSchema>;

export const widgetInstanceSchema = z.object({
  id: z.string().min(1),
  type: z.string().min(1),
  /** 归属段：today（今天）或 tools（工具） */
  section: widgetSectionSchema.default('tools'),
  /** 卡片宽度：1 = 半宽，2 = 整行 */
  span: z.number().int().min(1).max(CARD_SPAN_MAX).default(1),
  settings: z.record(z.unknown()).default({}),
});

/** 九宫格：内部沿用 folder 这一 kind，界面统一叫「九宫格」 */
export const folderSchema = z.object({
  kind: z.literal('folder'),
  id: z.string().min(1),
  name: z.string().min(1),
  apps: z.array(appInfoSchema),
});

export const appSchema = z.object({
  kind: z.literal('app'),
  id: z.string().min(1),
  name: z.string().min(1),
  path: z.string(),
  type: appKindSchema.optional().default('shortcut'),
  manual: z.boolean().optional(),
});

export const homeItemSchema = z.discriminatedUnion('kind', [appSchema, folderSchema]);

export const layoutDocSchema = z.object({
  version: z.literal(LAYOUT_VERSION),
  /** 面板上的组件（顺序即流内顺序，按 section 分组渲染） */
  widgets: z.array(widgetInstanceSchema),
  /** 手边图标流：应用 / 文件 / 九宫格，顺序即网格顺序 */
  apps: z.array(homeItemSchema).default([]),
  /** 是否已经按桌面同步结果整理过；用户重置布局后会重新整理一次 */
  appsSeeded: z.boolean().default(false),
});

export type AppKind = z.infer<typeof appKindSchema>;
export type AppInfo = z.infer<typeof appInfoSchema>;
export type AppItem = z.infer<typeof appSchema>;
export type FolderItem = z.infer<typeof folderSchema>;
export type HomeItem = z.infer<typeof homeItemSchema>;
export type WidgetInstance = z.infer<typeof widgetInstanceSchema>;
export type LayoutDoc = z.infer<typeof layoutDocSchema>;

/** 旧版（v3）布局里的占位字段，迁移时丢弃 */
const PLACEMENT_KEYS = ['page', 'x', 'y', 'w', 'h'] as const;

function stripKeys<T extends Record<string, unknown>>(raw: T): Record<string, unknown> {
  const out: Record<string, unknown> = { ...raw };
  for (const key of PLACEMENT_KEYS) delete out[key];
  return out;
}

/** 已被「此刻」吸收的组件：迁移时从组件流里移除（时间 / 天气 / 下班进度改由顶部 Hero 固定呈现） */
const HERO_TYPES = new Set(['clock', 'weather']);

/** 版本迁移：key 为来源版本，返回升级后的原始对象 */
const MIGRATIONS: Record<number, (raw: unknown) => unknown> = {
  // v2 的 apps 是旧版「全部扫描应用」的整理结果，语义已变为「桌面同步项」，
  // 迁移时保留组件与待办等数据，清空主屏条目后由桌面重新同步。
  2: (raw) => ({
    ...(raw as Record<string, unknown>),
    version: 3,
    apps: [],
    appsSeeded: false,
  }),
  // v3 → v4：分页栅格 → 纵向流。
  // - 去掉 page/x/y/w/h，组件改为 section + span（旧的 4 列宽 → 整行，2 列宽 → 半宽）；
  // - 时钟 / 天气并入「此刻」，从组件流里移除；
  // - 待办 / 日历归入「今天」，其余归入「工具」；
  // - 主屏条目去掉坐标，保留原有顺序。
  3: (raw) => {
    const src = raw as Record<string, unknown>;
    const widgets = Array.isArray(src.widgets) ? src.widgets : [];
    const apps = Array.isArray(src.apps) ? src.apps : [];
    return {
      version: 4,
      widgets: widgets.flatMap((entry) => {
        const item = entry as Record<string, unknown>;
        const type = typeof item.type === 'string' ? item.type : '';
        if (!type || HERO_TYPES.has(type)) return [];
        const w = typeof item.w === 'number' ? item.w : 2;
        const section = type === 'todo' || type === 'calendar' ? 'today' : 'tools';
        const span = w >= 3 ? 2 : 1;
        return [
          {
            id: item.id,
            type,
            section,
            span,
            settings: item.settings && typeof item.settings === 'object' ? item.settings : {},
          },
        ];
      }),
      apps: apps.map((entry) => {
        const item = entry as Record<string, unknown>;
        if (item.kind === 'folder') return stripKeys(item);
        return stripKeys(item);
      }),
      appsSeeded: typeof src.appsSeeded === 'boolean' ? src.appsSeeded : false,
    };
  },
};

/**
 * 语义校验：形状合法之外，还要求标识唯一、卡片宽度在 1–2 之间、九宫格成员不重复。
 * 流式布局没有坐标与重叠问题，位置由数组顺序决定。
 */
export function layoutIssues(doc: LayoutDoc): string[] {
  const issues: string[] = [];
  const ids = new Set<string>();
  const addId = (id: string, what: string) => {
    if (ids.has(id)) issues.push(`重复的标识：${id}（${what}）`);
    ids.add(id);
  };
  for (const w of doc.widgets) {
    addId(w.id, '组件');
    if (!Number.isInteger(w.span) || w.span < 1 || w.span > CARD_SPAN_MAX) {
      issues.push(`卡片宽度超出范围：${w.id}（${w.span}）`);
    }
    if (w.section !== 'today' && w.section !== 'tools') {
      issues.push(`未知的段：${w.id}（${String(w.section)}）`);
    }
  }
  for (const item of doc.apps) {
    addId(item.id, item.kind === 'folder' ? '九宫格' : '图标');
    if (item.kind === 'folder') {
      const seen = new Set<string>();
      for (const member of item.apps) {
        if (seen.has(member.id)) issues.push(`九宫格内重复的应用：${item.id} → ${member.id}`);
        seen.add(member.id);
      }
    }
  }
  return issues;
}

/**
 * 解析并校验布局。旧版本（v2 / v3）自动迁移到 v4。
 * 不依赖屏幕尺寸：流式布局没有坐标，也没有行数上限。
 */
export function parseLayout(raw: unknown): LayoutDoc | null {
  if (!raw || typeof raw !== 'object') return null;
  try {
    let data = raw as Record<string, unknown>;
    let version = typeof data.version === 'number' ? data.version : LAYOUT_VERSION;
    let guard = 0;
    while (version < LAYOUT_VERSION && guard < 10) {
      const migrate = MIGRATIONS[version];
      if (!migrate) break;
      data = migrate(data) as Record<string, unknown>;
      version = typeof data.version === 'number' ? data.version : version + 1;
      guard += 1;
    }
    const parsed = layoutDocSchema.safeParse(data);
    if (!parsed.success) return null;
    // 时钟 / 天气已经并入顶部「此刻」，旧布局里残留的这两种组件直接丢弃
    const cleaned: LayoutDoc = {
      ...parsed.data,
      widgets: parsed.data.widgets.filter((widget) => !HERO_TYPES.has(widget.type)),
    };
    return layoutIssues(cleaned).length === 0 ? cleaned : null;
  } catch {
    return null;
  }
}
