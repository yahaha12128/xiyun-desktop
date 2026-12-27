import { useEffect, useState } from 'react';
import { PluginCenter } from './PluginCenter';

/**
 * 工具箱宿主：监听工具箱打开请求，并在面板里弹出插件中心。
 */
export function PluginHost() {
  const [pluginOpen, setPluginOpen] = useState(false);
  const [pluginInitial, setPluginInitial] = useState<string | undefined>(undefined);

  useEffect(() => {
    const onOpen = (event: Event) => {
      const id = (event as CustomEvent<string>).detail;
      setPluginInitial(id || undefined);
      setPluginOpen(true);
    };
    window.addEventListener('fudao:open-plugin', onOpen);
    return () => window.removeEventListener('fudao:open-plugin', onOpen);
  }, []);

  if (!pluginOpen) return null;

  return (
    <PluginCenter
      initialPlugin={pluginInitial}
      onClose={() => {
        setPluginOpen(false);
        setPluginInitial(undefined);
      }}
    />
  );
}
