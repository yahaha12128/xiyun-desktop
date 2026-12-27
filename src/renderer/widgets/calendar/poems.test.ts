import { describe, expect, it } from 'vitest';
import { POEMS, poemFor, poemIndexFor } from './poems';

describe('日历诗词', () => {
  it('内置诗句都有内容与出处', () => {
    expect(POEMS.length).toBeGreaterThanOrEqual(30);
    for (const poem of POEMS) {
      expect(poem.text.trim().length).toBeGreaterThan(4);
      expect(poem.author.trim().length).toBeGreaterThan(0);
      expect(poem.title.trim().length).toBeGreaterThan(0);
    }
  });

  it('同一天稳定返回同一句', () => {
    const a = poemFor('2026-12-22');
    const b = poemFor('2026-12-22');
    expect(a).toEqual(b);
    expect(poemFor('2026-12-22', 0)).toEqual(a);
  });

  it('换一句按偏移轮换并能从末尾绕回开头', () => {
    const base = poemIndexFor('2026-12-22');
    const titles = new Set<string>();
    for (let i = 0; i < POEMS.length; i += 1) {
      titles.add(poemFor('2026-12-22', i).text);
    }
    expect(titles.size).toBe(POEMS.length);
    expect(poemFor('2026-12-22', POEMS.length)).toEqual(POEMS[base]);
    expect(poemFor('2026-12-22', -1)).toEqual(POEMS[(base - 1 + POEMS.length) % POEMS.length]);
  });
});
