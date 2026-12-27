import { useEffect, useState } from 'react';
import type { WidgetProps } from '@/core/registry/types';
import '../shared/tool.css';
import './countdown.css';

interface CountdownSettings {
  title?: string;
  /** datetime-local 格式：YYYY-MM-DDTHH:mm */
  target?: string;
}

function defaultTarget(): string {
  const now = new Date();
  const year = now.getMonth() === 0 && now.getDate() === 1 ? now.getFullYear() : now.getFullYear() + 1;
  return `${year}-01-01T00:00`;
}

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

/** 倒计时 / 纪念日：距离目标时刻还有多久（过了就显示已过去多久） */
export function Countdown({ instance, updateSettings }: WidgetProps<CountdownSettings>) {
  const settings = instance.settings as CountdownSettings;
  const [editing, setEditing] = useState(!settings.target);
  const [title, setTitle] = useState(settings.title ?? '元旦');
  const [targetDraft, setTargetDraft] = useState(settings.target ?? defaultTarget());
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const targetMs = settings.target ? new Date(settings.target).getTime() : NaN;
  const valid = Number.isFinite(targetMs);
  const diff = targetMs - now;
  const past = valid && diff < 0;
  const abs = Math.abs(diff);
  const days = Math.floor(abs / 86_400_000);
  const hours = Math.floor((abs % 86_400_000) / 3_600_000);
  const minutes = Math.floor((abs % 3_600_000) / 60_000);
  const seconds = Math.floor((abs % 60_000) / 1000);

  const save = () => {
    const cleanTarget = targetDraft.trim();
    if (!cleanTarget || !Number.isFinite(new Date(cleanTarget).getTime())) return;
    updateSettings({ title: title.trim().slice(0, 16) || '倒计时', target: cleanTarget });
    setEditing(false);
  };

  return (
    <div className="tool count">
      <div className="tool__head">
        <span className="tool__spacer" />
        {!editing && (
          <button
            type="button"
            className="tool__icon-btn"
            title="修改倒计时"
            aria-label="修改倒计时"
            onClick={() => {
              setTitle(settings.title ?? '元旦');
              setTargetDraft(settings.target ?? defaultTarget());
              setEditing(true);
            }}
          >
            ⚙
          </button>
        )}
      </div>
      {editing ? (
        <div className="count__form">
          <div className="tool__row">
            <input
              className="tool__input"
              value={title}
              placeholder="名称（如：元旦 / 生日）"
              maxLength={16}
              onChange={(event) => setTitle(event.target.value)}
            />
          </div>
          <div className="tool__row">
            <input
              type="datetime-local"
              className="tool__input"
              value={targetDraft}
              aria-label="目标时间"
              onChange={(event) => setTargetDraft(event.target.value)}
            />
            <button type="button" className="tool__btn" onClick={save}>
              保存
            </button>
          </div>
        </div>
      ) : valid ? (
        <div className="count__body" data-countdown>
          <div className="count__label">
            {past ? `「${settings.title}」已过去` : `距离「${settings.title}」还有`}
          </div>
          <div className="count__value">
            <b>{days}</b>
            <span>天</span>
            <em>
              {pad(hours)}:{pad(minutes)}:{pad(seconds)}
            </em>
          </div>
        </div>
      ) : (
        <p className="tool__empty">目标时间无效，点右上角 ⚙ 重新设置</p>
      )}
    </div>
  );
}
