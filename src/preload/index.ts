import { contextBridge, ipcRenderer, webUtils } from 'electron';
import {
  AI_STREAM_EVENT,
  DATA_EVENT,
  IPC_CHANNELS,
  PANEL_EVENT,
  LIVE_CLOSED_EVENT,
  LIVE_EVENT,
  OCR_SHOT_EVENT,
  RECORD_REGION_EVENT,
  TRANSLATE_SHOT_EVENT,
  SHELL_EVENT,
  type AiStreamEvent,
  type DataSnapshot,
  type DesktopApi,
  type IpcChannel,
  type IpcResponseMap,
  type PanelInfo,
  type LiveEvent,
  type TranslateShotEvent,
  type OcrShotEvent,
  type RecordRegionEvent,
  type ShellCommand,
} from '../shared/ipc';

const allowed = new Set<string>(IPC_CHANNELS);

const invoke = (<K extends IpcChannel>(channel: K, arg?: unknown): Promise<IpcResponseMap[K]> => {
  if (!allowed.has(channel)) {
    return Promise.reject(new Error(`IPC channel blocked: ${String(channel)}`));
  }
  return ipcRenderer.invoke(channel, arg) as Promise<IpcResponseMap[K]>;
}) as DesktopApi['invoke'];

function subscribe<T>(channel: string, cb: (payload: T) => void): () => void {
  const listener = (_event: unknown, payload: T) => cb(payload);
  ipcRenderer.on(channel, listener as Parameters<typeof ipcRenderer.on>[1]);
  return () => {
    ipcRenderer.removeListener(channel, listener as Parameters<typeof ipcRenderer.removeListener>[1]);
  };
}

const api: DesktopApi = {
  kind: 'electron',
  invoke,
  onData: (cb) => subscribe<DataSnapshot>(DATA_EVENT, cb),
  onShell: (cb) => subscribe<ShellCommand>(SHELL_EVENT, cb),
  onPanel: (cb) => subscribe<PanelInfo>(PANEL_EVENT, cb),
  onAiStream: (cb) => subscribe<AiStreamEvent>(AI_STREAM_EVENT, cb),
  onTranslateShot: (cb) => subscribe<TranslateShotEvent>(TRANSLATE_SHOT_EVENT, cb),
  onLiveEvent: (cb) => subscribe<LiveEvent>(LIVE_EVENT, cb),
  onLiveClosed: (cb) => subscribe<void>(LIVE_CLOSED_EVENT, cb),
  onRecordRegion: (cb) => subscribe<RecordRegionEvent>(RECORD_REGION_EVENT, cb),
  onOcrShot: (cb) => subscribe<OcrShotEvent>(OCR_SHOT_EVENT, cb),
  pathForFile: (file) => {
    try {
      return webUtils.getPathForFile(file);
    } catch {
      return '';
    }
  },
};

contextBridge.exposeInMainWorld('desktop', api);
