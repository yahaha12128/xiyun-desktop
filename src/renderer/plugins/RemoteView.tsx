import { useState } from 'react';
import { Frame, type PluginViewProps } from './PluginKit';
import './toolsNew.css';

/** 远程连接方案预览：先出方案，确认安全边界后再实现真正连接 */
export function RemoteView({ close }: PluginViewProps) {
  const [tab, setTab] = useState<'phone' | 'pc'>('phone');
  return (
    <Frame title="远程连接（方案预览）" onBack={close}>
      <div className="plugin-toolbar">
        <button type="button" className={`tool__btn${tab === 'phone' ? ' is-active' : ''}`} onClick={() => setTab('phone')}>手机连接电脑</button>
        <button type="button" className={`tool__btn${tab === 'pc' ? ' is-active' : ''}`} onClick={() => setTab('pc')}>电脑连接电脑</button>
      </div>
      {tab === 'phone' ? (
        <div className="remote-card">
          <h4>手机连接电脑（建议先做）</h4>
          <p className="plugin-note">场景：人在床上 / 会议中，用手机看电脑屏幕、操作鼠标键盘、发给电脑文件。</p>
          <ul>
            <li>电脑端点「开启连接」生成二维码 + 6 位一次性配对码；手机和电脑必须在同一个 Wi-Fi。</li>
            <li>手机浏览器扫码即可打开控制页，无需装 App；页面通过局域网直连电脑，不走公网。</li>
            <li>电脑端共享屏幕（WebRTC 或局域网 MJPEG/H.264），手机端显示画面 + 触控板 / 键盘 / 滚轮。</li>
            <li>键鼠操作由电脑端本地注入（Windows SendInput），只接受已配对设备的指令。</li>
            <li>安全：一次性配对码有效期 5 分钟、连接需确认、可随时断开、默认只绑定局域网 IP；不开放公网端口。</li>
            <li>难点：Windows 键鼠注入、跨手机浏览器触摸手势、屏幕低延迟编码；工作量中等。</li>
          </ul>
        </div>
      ) : (
        <div className="remote-card">
          <h4>电脑连接电脑（第二阶段）</h4>
          <p className="plugin-note">场景：从另一台电脑远程控制本机，或让同事临时协助。</p>
          <ul>
            <li>两台电脑都装汐云桌面：一方「发起连接」生成临时码，另一方输入配对码 / 扫码确认。</li>
            <li>优先局域网 P2P 直连（WebRTC DataChannel + 视频流）；跨公网时需要 STUN/TURN 中继服务器。</li>
            <li>功能：屏幕共享、键鼠控制、文件传输、剪贴板同步、会话结束自动断开。</li>
            <li>安全：端到端加密、每次会话独立验证码、被控端始终显示「正在被控制」浮层、可一键切断。</li>
            <li>难点：NAT 穿透、跨网延迟、权限与安全审计、无人值守模式；工作量大，建议排在手机连接之后。</li>
          </ul>
        </div>
      )}
      <p className="plugin-error">当前仅展示方案，尚未开放实际连接功能；确认范围与安全边界后再接入。</p>
    </Frame>
  );
}
