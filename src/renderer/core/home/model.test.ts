import { describe, expect, it } from 'vitest';
import type { AppInfo, AppKind, HomeItem } from '@shared/schema';
import {
  autoFolderName,
  buildInitialHomeApps,
  categoryOf,
  detachAppFromFolder,
  folderNameError,
  insertAt,
  mergeHomeItems,
  moveBeside,
  moveById,
  moveTo,
  removeAppFromFolder,
  renameFolderInList,
  reorderFolderApps,
  syncHomeApps,
  toAppRef,
} from './model';

function app(name: string, type: AppKind = 'shortcut', id = `id:${name}`): AppInfo {
  return { id, name, path: `C:/Desktop/${name}`, type };
}

function item(name: string, type: AppKind = 'shortcut'): HomeItem {
  return { kind: 'app', ...app(name, type) };
}

function folder(id: string, name: string, members: AppInfo[]): HomeItem {
  return { kind: 'folder', id, name, apps: members.map(toAppRef) };
}

describe('分类与自动命名', () => {
  it('按名称关键词判断分类', () => {
    expect(categoryOf('微信')).toBe('办公');
    expect(categoryOf('Visual Studio Code')).toBe('开发');
    expect(categoryOf('PotPlayer 64 bit')).toBe('娱乐');
    expect(categoryOf('未知的东西')).toBe('其他');
  });

  it('两个同分类应用合并取分类名，否则叫「九宫格」，单个不达多数', () => {
    expect(autoFolderName([app('微信'), app('钉钉')])).toBe('办公');
    expect(autoFolderName([app('微信'), app('浏览器')])).toBe('九宫格');
    expect(autoFolderName([app('微信')])).toBe('九宫格');
    expect(autoFolderName([])).toBe('九宫格');
  });
});

describe('默认整理 buildInitialHomeApps（有序图标流）', () => {
  it('系统应用 ≥2 收进「系统」九宫格排第一，桌面项按桌面顺序跟在后面', () => {
    const { items, changed } = buildInitialHomeApps([
      app('计算器', 'system', 'sys:计算器'),
      app('Chrome'),
      app('记事本', 'system', 'sys:记事本'),
      app('预算表.csv', 'file'),
      app('项目资料', 'dir'),
    ]);
    expect(changed).toBe(true);
    expect(items.map((i) => i.kind === 'folder' ? `【${i.name}】${i.apps.map((a) => a.name).join(',')}` : i.name)).toEqual([
      '【系统】计算器,记事本',
      'Chrome',
      '预算表.csv',
      '项目资料',
    ]);
  });

  it('系统应用只有 1 个时直接作为独立图标，且排在桌面项前面', () => {
    const { items } = buildInitialHomeApps([app('Chrome'), app('计算器', 'system', 'sys:计算器')]);
    expect(items.map((i) => i.name)).toEqual(['计算器', 'Chrome']);
  });

  it('空输入返回空列表且不标记改动；重复 id 去重', () => {
    expect(buildInitialHomeApps([])).toEqual({ items: [], changed: false });
    const { items } = buildInitialHomeApps([app('Chrome'), app('Chrome')]);
    expect(items).toHaveLength(1);
  });
});

describe('桌面同步 syncHomeApps', () => {
  const base: HomeItem[] = [
    folder('grid:sys', '系统', [app('计算器', 'system', 'sys:计算器'), app('记事本', 'system', 'sys:记事本')]),
    item('Chrome'),
    item('预算表.csv', 'file'),
  ];

  it('桌面删除的项移除，名称变化的原地更新，顺序不变', () => {
    const result = syncHomeApps(base, [
      app('计算器', 'system', 'sys:计算器'),
      app('记事本', 'system', 'sys:记事本'),
      app('Google Chrome', 'shortcut', 'id:Chrome'),
    ]);
    expect(result.removed).toBe(1);
    expect(result.added).toBe(0);
    expect(result.changed).toBe(true);
    expect(result.items.map((i) => i.id)).toEqual(['grid:sys', 'id:Chrome']);
    expect(result.items[1]).toMatchObject({ name: 'Google Chrome' });
  });

  it('桌面上新增的项按桌面顺序追加到末尾', () => {
    const result = syncHomeApps(base, [
      app('计算器', 'system', 'sys:计算器'),
      app('记事本', 'system', 'sys:记事本'),
      app('Chrome'),
      app('预算表.csv', 'file'),
      app('官网.url', 'shortcut'),
      app('项目资料', 'dir'),
    ]);
    expect(result.changed).toBe(true);
    expect(result.added).toBe(2);
    expect(result.items.map((i) => i.name)).toEqual(['系统', 'Chrome', '预算表.csv', '官网.url', '项目资料']);
  });

  it('九宫格成员减少：≥2 保留、剩 1 还原为独立图标、剩 0 删除', () => {
    const many = [app('计算器', 'system', 'sys:计算器'), app('记事本', 'system', 'sys:记事本'), app('画图', 'system', 'sys:画图')];
    const two = syncHomeApps(
      [folder('grid:sys', '系统', many), item('Chrome')],
      [app('计算器', 'system', 'sys:计算器'), app('记事本', 'system', 'sys:记事本'), app('Chrome')],
    );
    expect(two.items[0]).toMatchObject({ kind: 'folder' });
    expect(two.items[0].kind === 'folder' ? two.items[0].apps.map((a) => a.id) : []).toEqual(['sys:计算器', 'sys:记事本']);

    const one = syncHomeApps(
      [folder('grid:sys', '系统', many), item('Chrome')],
      [app('记事本', 'system', 'sys:记事本'), app('Chrome')],
    );
    expect(one.items[0]).toEqual({ kind: 'app', id: 'sys:记事本', name: '记事本', path: 'C:/Desktop/记事本', type: 'system' });
    expect(one.items[1]).toMatchObject({ name: 'Chrome' });

    const zero = syncHomeApps(
      [folder('grid:sys', '系统', many), item('Chrome')],
      [app('Chrome')],
    );
    expect(zero.items.map((i) => i.name)).toEqual(['Chrome']);
    expect(zero.removed).toBe(3);
  });

  it('没有变化时 changed 为 false 且返回原数组引用', () => {
    const result = syncHomeApps(base, [
      app('计算器', 'system', 'sys:计算器'),
      app('记事本', 'system', 'sys:记事本'),
      app('Chrome'),
      app('预算表.csv', 'file'),
    ]);
    expect(result.changed).toBe(false);
    expect(result.added).toBe(0);
    expect(result.removed).toBe(0);
    expect(result.items).toBe(base);
  });
});

describe('合并成九宫格 mergeHomeItems', () => {
  it('两个相邻应用合并：生成九宫格并占据目标位置，被拖条目移除', () => {
    const items = [item('微信'), item('钉钉'), item('Chrome')];
    const merged = mergeHomeItems(items, 'id:微信', 'id:钉钉');
    expect(merged?.map((i) => i.name)).toEqual(['办公', 'Chrome']);
    const grid = merged?.[0];
    expect(grid?.kind).toBe('folder');
    expect(grid?.kind === 'folder' ? grid.apps.map((a) => a.name) : []).toEqual(['微信', '钉钉']);
  });

  it('应用拖进九宫格：并入成员，九宫格位置不变', () => {
    const items = [folder('g', '系统', [app('计算器', 'system', 'sys:计算器')]), item('Chrome'), item('Chrome')];
    const unique = [folder('g', '系统', [app('计算器', 'system', 'sys:计算器')]), item('Chrome'), item('预算表.csv', 'file')];
    const merged = mergeHomeItems(unique, 'id:预算表.csv', 'g');
    expect(merged?.map((i) => i.name)).toEqual(['系统', 'Chrome']);
    const grid = merged?.[0];
    expect(grid?.kind === 'folder' ? grid.apps.map((a) => a.name) : []).toEqual(['计算器', '预算表.csv']);
    // 两个九宫格合并时同一成员只保留一次
    const dup = mergeHomeItems(
      [
        folder('g', '系统', [app('计算器', 'system', 'sys:计算器'), app('记事本', 'system', 'sys:记事本')]),
        folder('g2', '办公', [app('记事本', 'system', 'sys:记事本'), app('画图', 'system', 'sys:画图')]),
      ],
      'g2',
      'g',
    );
    expect(dup?.map((i) => i.name)).toEqual(['系统']);
    expect(dup?.[0].kind === 'folder' ? dup[0].apps.map((a) => a.id) : []).toEqual([
      'sys:计算器',
      'sys:记事本',
      'sys:画图',
    ]);
  });

  it('九宫格拖到单个应用上：九宫格吞下该应用并占用其位置', () => {
    const items = [folder('g', '系统', [app('计算器', 'system', 'sys:计算器')]), item('Chrome')];
    const merged = mergeHomeItems(items, 'g', 'id:Chrome');
    expect(merged).toHaveLength(1);
    expect(merged?.[0]).toMatchObject({ kind: 'folder', id: 'g', name: '系统' });
    expect(merged?.[0].kind === 'folder' ? merged[0].apps.map((a) => a.name) : []).toEqual(['计算器', 'Chrome']);
  });

  it('两个九宫格合并：成员合并，目标保留原名', () => {
    const items = [
      folder('g1', '系统', [app('计算器', 'system', 'sys:计算器'), app('记事本', 'system', 'sys:记事本')]),
      folder('g2', '办公', [app('微信'), app('钉钉')]),
    ];
    const merged = mergeHomeItems(items, 'g1', 'g2');
    expect(merged).toHaveLength(1);
    expect(merged?.[0]).toMatchObject({ id: 'g2', name: '办公' });
    expect(merged?.[0].kind === 'folder' ? merged[0].apps.map((a) => a.name) : []).toEqual(['微信', '钉钉', '计算器', '记事本']);
  });

  it('同一个条目或不存在时返回 null', () => {
    const items = [item('微信')];
    expect(mergeHomeItems(items, 'id:微信', 'id:微信')).toBeNull();
    expect(mergeHomeItems(items, 'id:微信', 'nope')).toBeNull();
  });
});

describe('九宫格成员移出与重命名', () => {
  it('移出成员：九宫格保留并让成员紧跟其后', () => {
    const grid = folder('g', '系统', [app('计算器', 'system', 'a'), app('记事本', 'system', 'b'), app('画图', 'system', 'c')]);
    const next = detachAppFromFolder([grid, item('Chrome')], 'g', 'b');
    expect(next.map((i) => i.kind === 'folder' ? `${i.name}:${i.apps.map((a) => a.id).join(',')}` : i.name)).toEqual([
      '系统:a,c',
      '记事本',
      'Chrome',
    ]);
  });

  it('只剩 1 个成员时九宫格原地还原为独立图标，移出的成员排在后面', () => {
    const grid = folder('g', '系统', [app('计算器', 'system', 'a'), app('记事本', 'system', 'b')]);
    const next = detachAppFromFolder([grid, item('Chrome')], 'g', 'b');
    expect(next.map((i) => i.name)).toEqual(['计算器', '记事本', 'Chrome']);
    expect(next.every((i) => i.kind === 'app')).toBe(true);
  });

  it('移出最后一个成员时九宫格消失，成员接替原位置', () => {
    const grid = folder('g', '系统', [app('计算器', 'system', 'a')]);
    const next = detachAppFromFolder([grid, item('Chrome')], 'g', 'a');
    expect(next.map((i) => i.name)).toEqual(['计算器', 'Chrome']);
  });

  it('纯成员移除（不处理放回）：剩 1 个变独立图标，剩 0 删除', () => {
    const grid = folder('g', '系统', [app('计算器', 'system', 'a'), app('记事本', 'system', 'b')]);
    const one = removeAppFromFolder([grid], 'g', 'a');
    expect(one).toEqual([{ kind: 'app', ...toAppRef(app('记事本', 'system', 'b')) }]);
    const solo = folder('g', '系统', [app('记事本', 'system', 'b')]);
    expect(removeAppFromFolder([solo], 'g', 'b')).toEqual([]);
  });

  it('重命名校验：空名、超长、重名；成功时原位改名', () => {
    const items = [folder('g1', '系统', [app('计算器', 'system', 'a')]), folder('g2', '办公', [app('微信'), app('钉钉')])];
    expect(folderNameError(items, 'g1', '  ')).toBe('名称不能为空');
    expect(folderNameError(items, 'g1', '一二三四五六七八九十十一十二')).toBe('名称最多 12 个字');
    expect(folderNameError(items, 'g1', '办公')).toBe('已有同名九宫格');
    expect(folderNameError(items, 'g1', '系统')).toBeNull();
    expect(folderNameError(items, 'g1', '常用')).toBeNull();
    expect(renameFolderInList(items, 'g1', '常用')[0]).toMatchObject({ id: 'g1', name: '常用' });
  });

  it('九宫格内部排序', () => {
    const grid = folder('g', '系统', [app('a', 'system'), app('b', 'system'), app('c', 'system')]);
    const next = reorderFolderApps([grid], 'g', 0, 2);
    expect(next[0].kind === 'folder' ? next[0].apps.map((a) => a.name) : []).toEqual(['b', 'c', 'a']);
  });
});

describe('列表移动辅助', () => {
  const list = ['a', 'b', 'c', 'd'];
  it('moveTo 把元素移动到目标下标（越界夹取）', () => {
    expect(moveTo(list, 0, 2)).toEqual(['b', 'c', 'a', 'd']);
    expect(moveTo(list, 3, 0)).toEqual(['d', 'a', 'b', 'c']);
    expect(moveTo(list, 1, 99)).toEqual(['a', 'c', 'd', 'b']);
    expect(moveTo(list, 2, 2)).toBe(list);
  });

  it('moveById / moveBeside / insertAt', () => {
    const items = [item('a'), item('b'), item('c')];
    expect(moveById(items, 'id:c', 0).map((i) => i.name)).toEqual(['c', 'a', 'b']);
    expect(moveById(items, 'missing', 0)).toBe(items);
    expect(moveBeside(items, 'id:a', 'id:c', 'after').map((i) => i.name)).toEqual(['b', 'c', 'a']);
    expect(moveBeside(items, 'id:c', 'id:a', 'before').map((i) => i.name)).toEqual(['c', 'a', 'b']);
    expect(moveBeside(items, 'id:a', 'id:a', 'before')).toBe(items);
    expect(insertAt(['a', 'b'], 1, 'x')).toEqual(['a', 'x', 'b']);
    expect(insertAt(['a', 'b'], 99, 'x')).toEqual(['a', 'b', 'x']);
  });
});
