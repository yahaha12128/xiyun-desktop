import { describe, expect, it } from 'vitest';
import { isBackupBundle, parseBackup, type BackupBundle } from './backup';

const layout = {
  version: 4,
  widgets: [],
  apps: [],
  appsSeeded: true,
};

function bundle(overrides: Partial<BackupBundle> = {}): unknown {
  return {
    kind: 'fudao-backup',
    version: 1,
    exportedAt: '2026-12-22T21:00:00.000Z',
    layout,
    agenda: [{ id: 'ev_1', date: '2026-12-22', time: '09:30', title: '评审' }],
    settings: {
      theme: 'dark',
      accent: 'teal',
      glassBlur: 18,
      wallpaper: 'aurora',
      wallpaperCustom: null,
      workStart: '09:00',
      workLunchStart: '12:00',
      workLunchEnd: '13:30',
      workEnd: '18:00',
      openMode: 'double',
      edgeHide: true,
      fullscreenAutoHide: true,
    },
    prefs: { panelWidth: 'compact', weatherCity: '武汉' },
    ...overrides,
  };
}

describe('backup bundle', () => {
  it('解析完整备份包并生成布局', () => {
    const parsed = parseBackup(bundle());
    expect(parsed).not.toBeNull();
    expect(parsed!.layout.appsSeeded).toBe(true);
    expect(parsed!.bundle.agenda).toHaveLength(1);
    expect(parsed!.bundle.settings?.theme).toBe('dark');
    expect(parsed!.bundle.prefs?.panelWidth).toBe('compact');
  });

  it('旧版本布局也能随备份包一起迁移', () => {
    const legacyLayout = {
      version: 3,
      widgets: [
        { id: 'clock_1', type: 'clock', x: 0, y: 0, w: 2, h: 2, settings: {} },
        { id: 'todo_1', type: 'todo', x: 0, y: 2, w: 4, h: 2, settings: {} },
      ],
      apps: [],
    };
    const parsed = parseBackup(bundle({ layout: legacyLayout }));
    expect(parsed).not.toBeNull();
    expect(parsed!.layout.version).toBe(4);
    expect(parsed!.layout.widgets).toHaveLength(1);
    expect(parsed!.layout.widgets[0]).toMatchObject({ type: 'todo', section: 'today', span: 2 });
  });

  it('缺字段的旧备份给默认值', () => {
    const parsed = parseBackup({ kind: 'fudao-backup', version: 1, layout });
    expect(parsed).not.toBeNull();
    expect(parsed!.bundle.agenda).toEqual([]);
    expect(parsed!.bundle.settings).toBeUndefined();
  });

  it('拒绝非法日程时间 / 非法主题 / 非备份对象', () => {
    expect(parseBackup(bundle({ agenda: [{ id: 'x', date: '2026-12-22', time: '25:99', title: 'x' }] as never }))).toBeNull();
    expect(parseBackup(bundle({ settings: { theme: 'neon' } as never }))).toBeNull();
    expect(parseBackup(layout)).toBeNull();
    expect(parseBackup(null)).toBeNull();
    expect(parseBackup({ kind: 'fudao-backup', version: 2, layout })).toBeNull();
  });

  it('识别是否为统一备份包', () => {
    expect(isBackupBundle(bundle())).toBe(true);
    expect(isBackupBundle(layout)).toBe(false);
    expect(isBackupBundle(null)).toBe(false);
  });
});
