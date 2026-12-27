import { createPortal } from 'react-dom';
import './onboarding.css';

/** 首次启动引导：三步说清楚怎么找回来、菜单在哪、怎么整理。只出现一次 */
export function Onboarding({ onClose }: { onClose: () => void }) {
  const edgeText =
    (typeof document !== 'undefined' && document.documentElement.dataset.panelEdge) === 'left'
      ? '屏幕左缘'
      : '屏幕右缘';
  return createPortal(
    <div className="onboard-backdrop" data-modal data-interactive>
      <div className="onboard" role="dialog" aria-modal="true" aria-label="欢迎使用汐云">
        <div className="onboard__eyebrow">欢迎使用汐云</div>
        <h2 className="onboard__title">三件小事，用起来就顺了</h2>
        <ol className="onboard__steps">
          <li>
            <b>1</b>
            <div>
              <strong>面板会自动贴边收起</strong>
              <span>鼠标移出后缩成{edgeText}的细条，移到细条或点一下就能展开。</span>
            </div>
          </li>
          <li>
            <b>2</b>
            <div>
              <strong>所有入口都在「···」里</strong>
              <span>右上角「···」或右键空白处：搜索、整理、同步桌面、全部应用、设置。</span>
            </div>
          </li>
          <li>
            <b>3</b>
            <div>
              <strong>搜索和整理都有快捷键</strong>
              <span>Ctrl + K 搜应用，Ctrl + E 整理布局；拖动图标可调整顺序。</span>
            </div>
          </li>
        </ol>
        <button type="button" className="onboard__ok" autoFocus onClick={onClose}>
          知道了，开始用
        </button>
        <div className="onboard__hint">这些说明之后也能在 设置 → 快捷键 里查看</div>
      </div>
    </div>,
    document.querySelector('.panel') ?? document.body,
  );
}
