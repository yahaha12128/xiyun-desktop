import { describe, expect, it } from 'vitest';
import type { HomeItem } from '@shared/schema';
import { autoGroupHomeItems, autoGroupKeyOf } from './model';

const file = (id: string, name: string, path = `C:/Users/me/Desktop/${name}`): HomeItem => ({
  kind: 'app',
  id,
  name,
  path,
  type: 'file',
});

describe('autoGroupHomeItems', () => {
  it('classifies by extension and type', () => {
    expect(autoGroupKeyOf({ name: 'a.lnk', path: 'a.lnk', type: 'shortcut' })).toBe('shortcut');
    expect(autoGroupKeyOf({ name: 'new', path: 'C:/x/new', type: 'dir' })).toBe('dir');
    expect(autoGroupKeyOf({ name: 'report.docx', path: 'report.docx', type: 'file' })).toBe('docs');
    expect(autoGroupKeyOf({ name: 'pic.JPG', path: 'pic.JPG', type: 'file' })).toBe('images');
    expect(autoGroupKeyOf({ name: 'demo.mp4', path: 'demo.mp4', type: 'file' })).toBe('media');
    expect(autoGroupKeyOf({ name: 'pack.zip', path: 'pack.zip', type: 'file' })).toBe('archives');
    expect(autoGroupKeyOf({ name: 'x.bin', path: 'x.bin', type: 'file' })).toBe('other');
  });

  it('groups at least two loose files and keeps existing folders untouched', () => {
    const items: HomeItem[] = [
      {
        kind: 'folder',
        id: 'system',
        name: '系统',
        apps: [{ id: 's1', name: '设置', path: 'settings', type: 'system' }],
      },
      file('d1', 'a.docx'),
      file('i1', 'p.png'),
      file('d2', 'b.pdf'),
      file('one', 'solo.bin'),
    ];
    const result = autoGroupHomeItems(items);
    expect(result.items[0]).toEqual(items[0]);
    const docs = result.items.find((item) => item.kind === 'folder' && item.name === '文档');
    const images = result.items.find((item) => item.kind === 'folder' && item.name === '图片');
    expect(docs && docs.kind === 'folder' ? docs.apps.map((a) => a.id).sort() : []).toEqual(['d1', 'd2']);
    expect(images).toBeUndefined(); // 只有一个图片，不建组
    expect(result.items.some((item) => item.kind === 'app' && item.id === 'one')).toBe(true);
    expect(result.groups).toBe(1);
    expect(result.moved).toBe(2);
  });

  it('appends new members to an existing same-name folder', () => {
    const items: HomeItem[] = [
      {
        kind: 'folder',
        id: 'docs',
        name: '文档',
        apps: [{ id: 'old', name: 'old.txt', path: 'old.txt', type: 'file' }],
      },
      file('n1', 'a.md'),
      file('n2', 'b.md'),
    ];
    const result = autoGroupHomeItems(items);
    expect(result.groups).toBe(0);
    expect(result.moved).toBe(2);
    const folder = result.items[0];
    expect(folder.kind).toBe('folder');
    expect(folder.kind === 'folder' ? folder.apps.map((a) => a.id) : []).toEqual(['old', 'n1', 'n2']);
  });

  it('does nothing when every category has fewer than two items', () => {
    const items: HomeItem[] = [file('d1', 'a.docx'), file('i1', 'b.png')];
    const result = autoGroupHomeItems(items);
    expect(result.items).toBe(items);
    expect(result.moved).toBe(0);
  });
});
