import { describe, expect, it } from 'vitest';
import {
  CARD_SPAN_MAX,
  LAYOUT_VERSION,
  layoutIssues,
  parseLayout,
  type HomeItem,
  type LayoutDoc,
  type WidgetInstance,
} from './schema';

function widget(
  id: string,
  type = 'music',
  section: 'today' | 'tools' = 'tools',
  span = 1,
  settings: Record<string, unknown> = {},
): WidgetInstance {
  return { id, type, section, span, settings };
}

function app(id: string): HomeItem {
  return { kind: 'app', id, name: id, path: `p:${id}`, type: 'shortcut' };
}

function folder(id: string, apps: string[] = ['a', 'b']): HomeItem {
  return {
    kind: 'folder',
    id,
    name: id,
    apps: apps.map((name) => ({ id: name, name, path: `p:${name}`, type: 'shortcut' })),
  };
}

function doc(widgets: LayoutDoc['widgets'], apps: LayoutDoc['apps'] = []): LayoutDoc {
  return { version: LAYOUT_VERSION, widgets, apps, appsSeeded: true };
}

describe('parseLayout 语义校验（v4 纵向流）', () => {
  it('接受合法的组件与图标列表，type 缺省为快捷方式，section / span 有默认值', () => {
    const parsed = parseLayout(doc([widget('w1', 'todo', 'today', 2), widget('w2', 'music', 'tools', 2)], [app('x'), folder('f')]));
    expect(parsed).not.toBeNull();
    expect(parsed?.version).toBe(4);
    expect(parsed?.widgets).toHaveLength(2);
    expect(parsed?.apps).toHaveLength(2);

    const loose = parseLayout({
      version: 4,
      widgets: [{ id: 'w', type: 'notes' }],
      apps: [{ kind: 'app', id: 'x', name: 'x', path: 'p:x' }],
    });
    expect(loose?.widgets[0]).toMatchObject({ section: 'tools', span: 1, settings: {} });
    expect(loose?.apps[0]).toMatchObject({ kind: 'app', type: 'shortcut' });
  });

  it('v4 布局里残留的时钟 / 天气组件直接丢弃（已并入此刻）', () => {
    const parsed = parseLayout(
      doc([widget('c', 'clock'), widget('w', 'weather'), widget('m', 'music')]),
    );
    expect(parsed).not.toBeNull();
    expect(parsed?.widgets.map((w) => w.id)).toEqual(['m']);
  });

  it('缺少 apps / appsSeeded 时补默认值', () => {
    const parsed = parseLayout({ version: LAYOUT_VERSION, widgets: [] });
    expect(parsed).not.toBeNull();
    expect(parsed?.apps).toEqual([]);
    expect(parsed?.appsSeeded).toBe(false);
  });

  it('拒绝重复标识（组件之间、组件与图标之间、图标之间）', () => {
    expect(parseLayout(doc([widget('a'), widget('a')]))).toBeNull();
    expect(parseLayout(doc([widget('a')], [app('a')]))).toBeNull();
    expect(parseLayout(doc([], [app('x'), app('x')]))).toBeNull();
    expect(layoutIssues(doc([widget('a'), widget('a')]))[0]).toContain('重复');
  });

  it('拒绝非法的卡片宽度、未知段与形状错误', () => {
    expect(parseLayout(doc([widget('a', 'music', 'tools', CARD_SPAN_MAX + 1)]))).toBeNull();
    expect(parseLayout(doc([widget('a', 'music', 'tools', 0)]))).toBeNull();
    expect(parseLayout(doc([widget('a', 'music', 'other' as 'tools')]))).toBeNull();
    expect(layoutIssues(doc([widget('a', 'music', 'tools', 3)]))[0]).toContain('卡片宽度');
    expect(parseLayout(null)).toBeNull();
    expect(parseLayout({ version: 1, widgets: [] })).toBeNull();
    expect(parseLayout({ version: 99, widgets: [] })).toBeNull();
    expect(parseLayout({ version: 4, widgets: [{ id: 'a', type: '' }] })).toBeNull();
    expect(parseLayout({ version: 4, widgets: [], apps: [{ kind: 'nope', id: 'x' }] })).toBeNull();
    expect(parseLayout({ version: 4, widgets: [], apps: [{ kind: 'folder', id: 'f', name: '空' }] })).toBeNull();
  });

  it('拒绝九宫格内重复成员', () => {
    expect(parseLayout(doc([], [folder('f', ['a', 'a'])]))).toBeNull();
    // 空九宫格形状合法（由界面逻辑负责还原 / 删除）
    expect(parseLayout(doc([], [folder('f', [])]))).not.toBeNull();
  });

  it('v3 分页布局迁移到 v4：丢弃坐标、时钟/天气并入此刻、待办/日历进今天、其余进工具', () => {
    const migrated = parseLayout({
      version: 3,
      widgets: [
        { id: 'c', type: 'clock', page: 0, x: 1, y: 1, w: 2, h: 2, settings: { a: 1 } },
        { id: 'w', type: 'weather', page: 0, x: 3, y: 1, w: 2, h: 2, settings: {} },
        { id: 't', type: 'todo', page: 0, x: 1, y: 3, w: 4, h: 2, settings: { items: [{ id: '1', text: '写周报', done: false }] } },
        { id: 'cal', type: 'calendar', page: 1, x: 1, y: 1, w: 4, h: 3, settings: { events: [] } },
        { id: 'm', type: 'music', page: 1, x: 1, y: 4, w: 4, h: 2, settings: { muted: true } },
        { id: 'n', type: 'notes', page: 1, x: 1, y: 6, w: 2, h: 2, settings: {} },
      ],
      apps: [
        { kind: 'app', id: 'chrome', name: 'Chrome', path: 'p:chrome', type: 'shortcut', page: 0, x: 1, y: 1 },
        { kind: 'folder', id: 'sys', name: '系统', page: 0, x: 2, y: 1, apps: [{ id: 'sys:calc', name: '计算器', path: 'p:calc', type: 'system' }] },
      ],
      appsSeeded: true,
    });
    expect(migrated).not.toBeNull();
    expect(migrated?.version).toBe(4);
    expect(migrated?.widgets.map((w) => w.id)).toEqual(['t', 'cal', 'm', 'n']);
    expect(migrated?.widgets.find((w) => w.id === 't')).toMatchObject({ section: 'today', span: 2 });
    expect(migrated?.widgets.find((w) => w.id === 't')?.settings.items).toHaveLength(1);
    expect(migrated?.widgets.find((w) => w.id === 'cal')).toMatchObject({ section: 'today', span: 2 });
    expect(migrated?.widgets.find((w) => w.id === 'm')).toMatchObject({ section: 'tools', span: 2, settings: { muted: true } });
    expect(migrated?.widgets.find((w) => w.id === 'n')).toMatchObject({ section: 'tools', span: 1 });
    expect(migrated?.apps.map((a) => a.id)).toEqual(['chrome', 'sys']);
    expect(migrated?.apps[0]).not.toHaveProperty('page');
    expect(migrated?.apps[0]).not.toHaveProperty('x');
    expect(migrated?.apps[1]).toMatchObject({ kind: 'folder', apps: [expect.objectContaining({ id: 'sys:calc' })] });
    expect(migrated?.appsSeeded).toBe(true);
  });

  it('v2 旧布局经过 v3 再迁移到 v4：清空旧版「全部应用」列表，保留组件', () => {
    const migrated = parseLayout({
      version: 2,
      widgets: [
        { id: 'w1', type: 'pomodoro', page: 0, x: 1, y: 1, w: 2, h: 2, settings: {} },
        { id: 'w2', type: 'clock', page: 0, x: 3, y: 1, w: 2, h: 2, settings: {} },
      ],
      apps: [{ kind: 'app', id: 'old', name: '旧应用', path: 'p:old', page: 0, x: 3, y: 1 }],
      appsSeeded: true,
    });
    expect(migrated).not.toBeNull();
    expect(migrated?.version).toBe(4);
    expect(migrated?.widgets.map((w) => w.id)).toEqual(['w1']);
    expect(migrated?.widgets[0]).toMatchObject({ section: 'tools', span: 1 });
    expect(migrated?.apps).toEqual([]);
    expect(migrated?.appsSeeded).toBe(false);
    // 旧版里本身损坏的组件（缺 id）不会被迁移洗白
    expect(
      parseLayout({ version: 3, widgets: [{ type: 'music', page: 0, x: 1, y: 1, w: 4, h: 2 }], apps: [] }),
    ).toBeNull();
  });
});
