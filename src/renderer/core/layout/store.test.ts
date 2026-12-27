import { afterEach, describe, expect, it } from 'vitest';
import type { AppInfo, FolderItem } from '@shared/schema';
import { resetLayoutStoreForTest, useLayoutStore } from './store';

function app(name: string, type: AppInfo['type'] = 'shortcut', id = `id:${name}`): AppInfo {
  return { id, name, path: `C:/Desktop/${name}`, type };
}

const state = () => useLayoutStore.getState();
const names = () => state().doc.widgets.map((w) => `${w.section}:${w.type}:${w.span}`);

afterEach(() => {
  resetLayoutStoreForTest();
});

describe('布局 store · 纵向流组件', () => {
  it('默认布局：待办在「今天」，音乐/番茄钟/便签/控制中心在「工具」', () => {
    expect(names()).toEqual([
      'today:todo:2',
      'tools:music:2',
      'tools:pomodoro:1',
      'tools:notes:1',
      'tools:quick:2',
    ]);
  });

  it('addWidget 按类型归段并按默认宽度落位，span 夹取到 1–2', () => {
    const calendar = state().addWidget('calendar', 2);
    expect(calendar.section).toBe('today');
    expect(names()).toEqual([
      'today:todo:2',
      'today:calendar:2',
      'tools:music:2',
      'tools:pomodoro:1',
      'tools:notes:1',
      'tools:quick:2',
    ]);
    const sysmon = state().addWidget('sysmon', 9);
    expect(sysmon.section).toBe('tools');
    expect(state().doc.widgets.find((w) => w.id === sysmon.id)).toMatchObject({ span: 2, section: 'tools' });
    expect(state().doc.widgets[state().doc.widgets.length - 1].type).toBe('sysmon');
  });

  it('setWidgetSpan 切换整行/半宽，可撤销，修改设置不破坏结构', () => {
    const id = state().doc.widgets.find((w) => w.type === 'pomodoro')!.id;
    state().setWidgetSpan(id, 2);
    expect(state().doc.widgets.find((w) => w.id === id)?.span).toBe(2);
    expect(state().undoStack).toHaveLength(1);
    state().undo();
    expect(state().doc.widgets.find((w) => w.id === id)?.span).toBe(1);
    state().setWidgetSpan(id, 5);
    expect(state().doc.widgets.find((w) => w.id === id)?.span).toBe(2);
  });

  it('删除组件后可撤销；退出整理模式清空撤销栈', () => {
    const id = state().doc.widgets[0].id;
    state().setEditMode(true);
    state().removeWidget(id);
    expect(state().doc.widgets.some((w) => w.id === id)).toBe(false);
    state().undo();
    expect(state().doc.widgets.some((w) => w.id === id)).toBe(true);
    state().removeWidget(id);
    expect(state().undoStack).toHaveLength(1);
    state().setEditMode(false);
    expect(state().undoStack).toHaveLength(0);
  });

  it('moveWidgetBeside：同段排序、跨段改归属并插入目标旁、同 id 不动', () => {
    const before = names();
    const notes = state().doc.widgets.find((w) => w.type === 'notes')!.id;
    const music = state().doc.widgets.find((w) => w.type === 'music')!.id;
    state().moveWidgetBeside(notes, music, 'before');
    expect(names()).toEqual([
      'today:todo:2',
      'tools:notes:1',
      'tools:music:2',
      'tools:pomodoro:1',
      'tools:quick:2',
    ]);
    // 把工具段卡片拖到「今天」待办之前 → 改归属 today 并排在最前
    const quick = state().doc.widgets.find((w) => w.type === 'quick')!.id;
    const todo = state().doc.widgets.find((w) => w.type === 'todo')!.id;
    state().moveWidgetBeside(quick, todo, 'before');
    expect(state().doc.widgets[0]).toMatchObject({ id: quick, section: 'today' });
    expect(state().doc.widgets[1].id).toBe(todo);
    const snapshot = state().doc.widgets.map((w) => w.id);
    state().moveWidgetBeside(todo, todo, 'after');
    expect(state().doc.widgets.map((w) => w.id)).toEqual(snapshot);
    expect(before).not.toEqual(names());
  });
});

describe('布局 store · 桌面图标', () => {
  const apps = [
    app('计算器', 'system', 'sys:计算器'),
    app('记事本', 'system', 'sys:记事本'),
    app('Chrome'),
    app('预算表.csv', 'file'),
  ];

  it('seedApps 首次整理：系统应用收进九宫格；syncDesktop 追加新增 / 移除消失', () => {
    useLayoutStore.setState({ loaded: true });
    state().seedApps(apps);
    const first = state().doc;
    expect(first.appsSeeded).toBe(true);
    expect(first.apps.map((i) => (i.kind === 'folder' ? `【${i.name}】${i.apps.length}` : i.name))).toEqual([
      '【系统】2',
      'Chrome',
      '预算表.csv',
    ]);

    const added = state().syncDesktop([...apps, app('官网.url')]);
    expect(added).toMatchObject({ changed: true, added: 1, removed: 0 });
    expect(state().doc.apps.map((i) => i.name)).toEqual(['系统', 'Chrome', '预算表.csv', '官网.url']);
    // 无变化时保持原引用
    const same = state().doc;
    const idle = state().syncDesktop([...apps, app('官网.url')]);
    expect(idle.changed).toBe(false);
    expect(state().doc).toBe(same);

    const removed = state().syncDesktop([app('计算器', 'system', 'sys:计算器'), app('记事本', 'system', 'sys:记事本'), app('Chrome')]);
    expect(removed.removed).toBe(2);
    expect(state().doc.apps.map((i) => i.name)).toEqual(['系统', 'Chrome']);
  });

  it('未加载完成时 syncDesktop 不做任何事', () => {
    const before = state().doc;
    expect(state().syncDesktop(apps)).toEqual({ changed: false, added: 0, removed: 0 });
    expect(state().doc).toBe(before);
  });

  it('合并、移出成员、解散九宫格与撤销', () => {
    useLayoutStore.setState({ loaded: true });
    state().seedApps(apps);
    const chrome = state().doc.apps.find((i) => i.name === 'Chrome')!;
    const budget = state().doc.apps.find((i) => i.name === '预算表.csv')!;
    expect(state().mergeHome(budget.id, chrome.id)).toBe(true);
    const merged = state().doc.apps.find((i) => i.kind === 'folder' && i.name !== '系统') as FolderItem;
    expect(merged.kind).toBe('folder');
    expect(merged.apps.map((a) => a.name)).toEqual(['预算表.csv', 'Chrome']);
    expect(state().doc.apps.map((i) => i.name)).toEqual(['系统', merged.name]);

    // 把成员移出九宫格：九宫格剩 1 个自动还原，被移出的排在后面
    state().removeAppFromHomeFolder(merged.id, chrome.id);
    expect(state().doc.apps.map((i) => i.name)).toEqual(['系统', '预算表.csv', 'Chrome']);
    expect(state().doc.apps[1].kind).toBe('app');

    // 撤销回到刚才的九宫格
    state().undo();
    expect(state().doc.apps.some((i) => i.id === merged.id && i.kind === 'folder')).toBe(true);

    // 解散系统九宫格 → 成员原地展开
    const sys = state().doc.apps.find((i) => i.kind === 'folder' && i.name === '系统') as FolderItem;
    state().dissolveHomeFolder(sys.id);
    expect(state().doc.apps.slice(0, 2).map((i) => i.name)).toEqual(['计算器', '记事本']);
    expect(state().doc.apps.slice(0, 2).every((i) => i.kind === 'app')).toBe(true);
    expect(state().doc.apps.some((i) => i.id === sys.id)).toBe(false);
  });

  it('重命名校验：空名 / 超长 / 重名被拒绝，成功则原位改名', () => {
    useLayoutStore.setState({ loaded: true });
    state().seedApps(apps);
    const sys = state().doc.apps[0];
    expect(state().renameHomeFolder(sys.id, ' ')).toBe('名称不能为空');
    expect(state().renameHomeFolder(sys.id, '一二三四五六七八九十十一十二')).toBe('名称最多 12 个字');
    expect(state().renameHomeFolder(sys.id, '常用')).toBeNull();
    expect(state().doc.apps[0].name).toBe('常用');
  });

  it('moveHomeBeside 调整顺序与九宫格成员排序可持久化到 doc', () => {
    useLayoutStore.setState({ loaded: true });
    state().seedApps(apps);
    const budget = state().doc.apps.find((i) => i.name === '预算表.csv')!;
    const sys = state().doc.apps[0];
    expect(state().moveHomeBeside(budget.id, sys.id, 'before')).toBe(true);
    expect(state().doc.apps[0].id).toBe(budget.id);
    expect(state().moveHomeBeside(budget.id, budget.id, 'before')).toBe(false);

    const folder = state().doc.apps.find((i) => i.kind === 'folder') as FolderItem;
    state().reorderFolderApp(folder.id, 0, 1);
    const after = state().doc.apps.find((i) => i.id === folder.id) as FolderItem;
    expect(after.apps.map((a) => a.name)).toEqual(['记事本', '计算器']);
  });
});
