import type { ReactNode } from 'react';

interface MiniPanelProps {
  title: string;
  children: ReactNode;
  /** 额外的定位类名（个别组件需要贴着某个位置展开） */
  className?: string;
}

/** 组件内齿轮小面板：统一外观，内容由各组件决定 */
export function MiniPanel({ title, children, className }: MiniPanelProps) {
  return (
    <div className={`pop-panel${className ? ` ${className}` : ''}`} role="dialog" aria-label={title}>
      <div className="pop-panel__title">{title}</div>
      {children}
    </div>
  );
}
