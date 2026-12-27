import { useEffect, useMemo, useState } from 'react';
import { Frame, copyText, type PluginViewProps } from './PluginKit';
import './toolsNew.css';

function cleanWord(word: string): string {
  return word.trim().replace(/\s+/g, '');
}

/** 同义词查询：本地同义词词库，不联网 */
export function SynonymView({ close }: PluginViewProps) {
  const [word, setWord] = useState('高兴');
  const [data, setData] = useState<Record<string, string[]> | null>(null);
  const query = cleanWord(word);
  useEffect(() => {
    let alive = true;
    void import('./synonyms.json').then((mod) => {
      if (alive) setData((mod.default as unknown as Record<string, string[]>) || {});
    }).catch(() => { if (alive) setData({}); });
    return () => { alive = false; };
  }, []);
  const result = useMemo(() => {
    if (!query || !data) return { exact: [] as string[], reverse: false, suggestions: [] as string[] };
    const exact = ((data ?? {})[query] ?? []).filter((item) => item && item !== query);
    if (exact.length) return { exact, reverse: false, suggestions: [] as string[] };
    // 词库是单向的：也可以通过"哪些词把查询词列为同义词"反查（如 开心 → 高兴）
    const reverseKeys = Object.entries(data ?? {})
      .filter(([key, list]) => key !== query && Array.isArray(list) && list.includes(query))
      .map(([key]) => key)
      .slice(0, 20);
    if (reverseKeys.length) return { exact: reverseKeys, reverse: true, suggestions: [] as string[] };
    const suggestions = Object.keys(data ?? {}).filter((key) => key.includes(query) || query.includes(key)).slice(0, 18);
    return { exact: [], reverse: false, suggestions };
  }, [query, data]);

  return (
    <Frame title="同义词查询" onBack={close}>
      <div className="plugin-row">
        <input
          className="tool__input"
          value={word}
          placeholder="输入词语，例如：开心、美丽、快速"
          onChange={(event) => setWord(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') setWord((value) => value.trim());
          }}
        />
      </div>
      {result.exact.length > 0 && (
        <>
          <p className="plugin-note">「{query}」的同义词{result.reverse ? '（反查）' : ''}：</p>
          <div className="syn-list">
            {result.exact.map((item) => (
              <button key={item} type="button" className="syn-word" onClick={() => void copyText(item)} title="点击复制">
                {item}
              </button>
            ))}
          </div>
        </>
      )}
      {query && result.exact.length === 0 && (
        <>
          <p className="plugin-error">本地词库没有直接收录「{query}」。</p>
          {result.suggestions.length > 0 && (
            <>
              <p className="plugin-note">试试这些相关词：</p>
              <div className="syn-list">
                {result.suggestions.map((item) => (
                  <button key={item} type="button" className="syn-word" onClick={() => setWord(item)}>
                    {item}
                  </button>
                ))}
              </div>
            </>
          )}
        </>
      )}
      {!query && <p className="plugin-note">输入一个中文词语即可查同义词；点击词条可复制。</p>}
      <p className="plugin-note">{data ? `本地词库共 ${Object.keys(data).length.toLocaleString()} 组词条，离线可用。` : '正在加载本地词库…'}</p>
    </Frame>
  );
}
