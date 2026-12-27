/**
 * 磁吸主按钮：指针进入主按钮附近时，按钮轻微朝指针偏移（上限 8px，离开弹回）。
 * 只对 .btn--primary 生效；减少动态效果时直接跳过。
 */
export function initMagneticButtons(): () => void {
  if (typeof window === 'undefined' || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    return () => undefined;
  }
  let raf = 0;
  let px = 0;
  let py = 0;
  let active = false;
  const apply = () => {
    raf = 0;
    if (!active) return;
    const buttons = Array.from(document.querySelectorAll<HTMLElement>('.btn--primary'));
    for (const button of buttons) {
      const rect = button.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const dx = px - cx;
      const dy = py - cy;
      const dist = Math.hypot(dx, dy);
      if (dist < 78 && dist > 0.5) {
        const strength = (1 - dist / 78) * 0.35;
        const mx = Math.max(-8, Math.min(8, dx * strength));
        const my = Math.max(-8, Math.min(8, dy * strength));
        button.style.setProperty('--mag-x', `${mx.toFixed(2)}px`);
        button.style.setProperty('--mag-y', `${my.toFixed(2)}px`);
      } else {
        button.style.removeProperty('--mag-x');
        button.style.removeProperty('--mag-y');
      }
    }
  };
  const onMove = (event: PointerEvent) => {
    px = event.clientX;
    py = event.clientY;
    active = true;
    if (!raf) raf = requestAnimationFrame(apply);
  };
  const clear = () => {
    active = false;
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    document.querySelectorAll<HTMLElement>('.btn--primary').forEach((button) => {
      button.style.removeProperty('--mag-x');
      button.style.removeProperty('--mag-y');
    });
  };
  window.addEventListener('pointermove', onMove, { passive: true });
  document.documentElement.addEventListener('pointerleave', clear);
  return () => {
    window.removeEventListener('pointermove', onMove);
    document.documentElement.removeEventListener('pointerleave', clear);
    clear();
  };
}
