import type { WidgetDef } from './types';

const modules = import.meta.glob('../../widgets/*/index.ts', { eager: true }) as Record<
  string,
  { def?: WidgetDef }
>;

export const registry: WidgetDef[] = Object.values(modules)
  .map((mod) => mod.def)
  .filter((def): def is WidgetDef => !!def && typeof def.id === 'string');

export function getWidgetDef(type: string): WidgetDef | undefined {
  return registry.find((def) => def.id === type);
}
