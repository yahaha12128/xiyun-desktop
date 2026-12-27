import type { KeyboardEvent as ReactKeyboardEvent } from 'react';

/**
 * 中文输入法组词期间（回车选词、方向键选候选）不应被当成提交 / 快捷键。
 * React 合成事件取 nativeEvent，原生事件就是它自己。
 */
export function isImeComposing(event: KeyboardEvent | ReactKeyboardEvent): boolean {
  const native = 'nativeEvent' in event ? event.nativeEvent : event;
  return native.isComposing === true || native.keyCode === 229;
}
