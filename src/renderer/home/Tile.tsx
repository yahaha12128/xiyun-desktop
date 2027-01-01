import {
  useRef,
  type DragEvent as ReactDragEvent,
  type HTMLAttributes,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react';
import type { AppKind, HomeItem } from '@shared/schema';
import { useIconMeta, useIconStore } from '@/core/apps/icons';
import { colorOf, FOLDER_COLOR, glyphOf } from '@/core/apps/visual';
import type { OpenMode } from '@/core/settings/store';
import './home.css';

/** 小米式大文件夹直接点按的前 8 个位置 */
export const FOLDER_QUICK_SLOTS = 8;

/** 双击打开模式下，两次点击间隔不超过这个毫秒数才算双击 */
const DOUBLE_TAP_MS = 450;

/** 自绘文件夹图标：拿不到系统图标时也统一成暖金玻璃文件夹，而不是空白或通用白纸 */
function FolderGlyph() {
  return (
    <svg className="app-icon__folder" viewBox="0 0 48 48" fill="none" aria-hidden="true">
      <path
        d="M8.5 15.5A4.5 4.5 0 0 1 13 11h8.1c1.3 0 2.5.5 3.4 1.4l2.4 2.4c.6.6 1.4 1 2.3 1h6.8a4.5 4.5 0 0 1 4.5 4.5v12A4.5 4.5 0 0 1 36 36.8H13a4.5 4.5 0 0 1-4.5-4.5v-16.8Z"
        fill="currentColor"
        fillOpacity="0.94"
      />
      <path
        d="M13 18.2h22"
        stroke="rgba(255,255,255,0.55)"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
    </svg>
  );
}

/** 单个应用 / 文件 / 文件夹图标：有原应用图标时用原图标，否则回退到自绘 / 渐变色 + 类型字形 */
export function AppIcon({
  name,
  path,
  kind,
}: {
  name: string;
  path?: string;
  kind?: AppKind | string;
}) {
  const icon = useIconStore((s) => (path ? s.icons[path] ?? null : null));
  const meta = useIconMeta(icon);
  if (icon) {
    return (
      <span
        className={`app-icon app-icon--img${meta?.irregular ? ' is-irregular' : ''}`}
        style={meta?.irregular ? { ['--c' as string]: meta.color } : undefined}
        aria-hidden="true"
      >
        <img className="app-icon__img" src={icon} alt="" draggable={false} />
      </span>
    );
  }
  if (kind === 'dir') {
    return (
      <span className="app-icon app-icon--dir" style={{ ['--c' as string]: FOLDER_COLOR }} aria-hidden="true">
        <FolderGlyph />
      </span>
    );
  }
  const glyph = glyphOf(name, kind);
  const color = colorOf(name, kind);
  return (
    <span className="app-icon" style={{ ['--c' as string]: color }} aria-hidden="true">
      <span
        className={`app-icon__glyph${glyph.length > 1 ? ' app-icon__glyph--text' : ''}`}
        data-glyph-len={glyph.length}
      >
        {glyph}
      </span>
    </span>
  );
}

const MORE_GLYPH = (
  <svg viewBox="0 0 16 16" width="58%" height="58%" fill="none" aria-hidden="true">
    <rect x="2.4" y="2.4" width="4.6" height="4.6" rx="1.2" fill="currentColor" />
    <rect x="9" y="2.4" width="4.6" height="4.6" rx="1.2" fill="currentColor" />
    <rect x="2.4" y="9" width="4.6" height="4.6" rx="1.2" fill="currentColor" />
    <rect x="9" y="9" width="4.6" height="4.6" rx="1.2" fill="currentColor" opacity="0.45" />
  </svg>
);

interface FolderMiniApp {
  id: string;
  name: string;
  path?: string;
  type?: AppKind;
}

function MiniAppCell({
  app,
  editing,
  openMode,
  onLaunch,
}: {
  app: FolderMiniApp;
  editing?: boolean;
  openMode: OpenMode;
  onLaunch?: (app: FolderMiniApp) => void;
}) {
  const icons = useIconStore((s) => s.icons);
  const icon = app.path ? icons[app.path] ?? null : null;
  const meta = useIconMeta(icon);
  const glyph = glyphOf(app.name, app.type);
  const irregular = !!meta?.irregular;
  const style = { ['--c' as string]: irregular ? meta!.color : colorOf(app.name, app.type) };
  const cls = `folder-face__mini${icon ? ' has-img' : ''}${irregular ? ' is-irregular' : ''}`;
  const inner = icon ? (
    <img src={icon} alt="" draggable={false} />
  ) : (
    <span className={`folder-face__glyph${glyph.length > 1 ? ' is-text' : ''}`}>{glyph}</span>
  );
  if (editing) {
    return (
      <span className={cls} style={style}>
        {inner}
      </span>
    );
  }
  return (
    <button
      type="button"
      className={`${cls} folder-face__mini--tap`}
      style={style}
      title={`${openMode === 'double' ? '双击' : '打开'} ${app.name}`}
      aria-label={`${openMode === 'double' ? '双击' : '打开'} ${app.name}`}
      data-mini-app={app.id}
      onPointerDown={(event) => event.stopPropagation()}
      onClick={(event) => {
        event.stopPropagation();
        onLaunch?.(app);
      }}
    >
      {inner}
    </button>
  );
}

interface FolderFaceProps {
  name: string;
  apps: FolderMiniApp[];
  editing?: boolean;
  openMode?: OpenMode;
  onLaunchApp?: (path: string) => void;
  onOpenMore?: () => void;
}

/**
 * 小米式大文件夹面板：3×3 格子里前 8 个直接点按，第 9 格「更多」打开完整九宫格浮层。
 * 空位不画占位边框（透明占位格只用来保持九宫格位置）；整理模式下所有小格退化为纯图标。
 */
export function FolderFace({ name, apps, editing, openMode = 'single', onLaunchApp, onOpenMore }: FolderFaceProps) {
  const quick = apps.slice(0, FOLDER_QUICK_SLOTS);
  const interactive = !editing;
  const lastTapRef = useRef<{ id: string; at: number } | null>(null);

  const launch = (app: FolderMiniApp) => {
    if (!app.path) return;
    if (openMode === 'single') {
      onLaunchApp?.(app.path);
      return;
    }
    const now = Date.now();
    const last = lastTapRef.current;
    if (last && last.id === app.id && now - last.at <= DOUBLE_TAP_MS) {
      lastTapRef.current = null;
      onLaunchApp?.(app.path);
    } else {
      lastTapRef.current = { id: app.id, at: now };
    }
  };

  return (
    <span className="folder-face" aria-hidden={interactive ? undefined : true}>
      {Array.from({ length: FOLDER_QUICK_SLOTS }).map((_, index) => {
        const app = quick[index];
        if (!app) {
          // 空位保持透明占位（不画虚线框），让「更多」仍固定在九宫格右下角
          return <span key={`empty-${index}`} className="folder-face__slot" aria-hidden="true" />;
        }
        return (
          <MiniAppCell
            key={app.id}
            app={app}
            editing={editing}
            openMode={openMode}
            onLaunch={launch}
          />
        );
      })}
      {interactive ? (
        <button
          type="button"
          className="folder-face__mini folder-face__more"
          title={`打开「${name}」全部 ${apps.length} 个`}
          aria-label={`打开「${name}」全部 ${apps.length} 个`}
          data-folder-more
          onPointerDown={(event) => event.stopPropagation()}
          onClick={(event) => {
            event.stopPropagation();
            onOpenMore?.();
          }}
        >
          {MORE_GLYPH}
        </button>
      ) : (
        <span className="folder-face__mini folder-face__more" data-folder-more>
          {MORE_GLYPH}
        </span>
      )}
    </span>
  );
}

/** 兼容旧调用名：TileFace 也用于拖拽幽灵与九宫格浮层 */
export function TileFace({
  item,
  editing,
  openMode,
  onLaunchMini,
  onOpenFolder,
}: {
  item: HomeItem;
  editing?: boolean;
  openMode?: OpenMode;
  onLaunchMini?: (path: string) => void;
  onOpenFolder?: () => void;
}) {
  if (item.kind === 'app') {
    return <AppIcon name={item.name} path={item.path} kind={item.type} />;
  }
  return (
    <FolderFace
      name={item.name}
      apps={item.apps}
      editing={editing}
      openMode={openMode}
      onLaunchApp={onLaunchMini}
      onOpenMore={onOpenFolder}
    />
  );
}

export interface HomeTileProps {
  item: HomeItem;
  selected?: boolean;
  editing?: boolean;
  openMode?: OpenMode;
  /** 普通模式下允许系统原生拖拽，把文件 / 快捷方式拖进其他窗口 */
  draggable?: boolean;
  onDragStart?: (id: string, event: ReactDragEvent<HTMLDivElement>) => void;
  onPointerDown?: (id: string, event: ReactPointerEvent) => void;
  onActivate?: (id: string) => void;
  onRemove?: (id: string) => void;
  onLaunchMini?: (path: string) => void;
  onOpenFolder?: (id: string) => void;
}

function HomeTileShell({
  children,
  className,
  ...rest
}: {
  children: ReactNode;
  className: string;
} & HTMLAttributes<HTMLDivElement>) {
  return (
    <div role="button" tabIndex={0} className={className} {...rest}>
      {children}
    </div>
  );
}

export function HomeTile({
  item,
  selected,
  editing,
  openMode = 'single',
  draggable,
  onDragStart,
  onPointerDown,
  onActivate,
  onRemove,
  onLaunchMini,
  onOpenFolder,
}: HomeTileProps) {
  const folder = item.kind === 'folder';
  return (
    <HomeTileShell
      className={`home-tile${folder ? ' home-tile--folder' : ''}${selected ? ' is-selected' : ''}${
        editing ? ' is-editing' : ''
      }`}
      data-tile-id={item.id}
      data-tile-kind={item.kind}
      data-big-folder={folder ? 'true' : undefined}
      aria-label={
        folder ? `${item.name} 大文件夹，${item.apps.length} 个应用，前 8 个可直接打开` : item.name
      }
      title={folder ? `${item.name} · 大文件夹（${item.apps.length}）｜前 8 个可直接点按` : item.name}
      draggable={draggable}
      onDragStart={(event) => {
        if (draggable) onDragStart?.(item.id, event);
      }}
      onPointerDown={(event) => onPointerDown?.(item.id, event)}
      onKeyDown={(event) => {
        if (event.target !== event.currentTarget) return;
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          onActivate?.(item.id);
        }
      }}
    >
      <TileFace
        item={item}
        editing={editing}
        openMode={openMode}
        onLaunchMini={onLaunchMini}
        onOpenFolder={folder ? () => onOpenFolder?.(item.id) : undefined}
      />
      <span className="home-tile__label">{item.name}</span>
      {onRemove && (
        <button
          type="button"
          className="home-tile__remove"
          aria-label={folder ? `解散 ${item.name} 九宫格` : `移除 ${item.name}`}
          title={folder ? `解散 ${item.name} 九宫格（图标回到手边，可撤销）` : `移除 ${item.name}（可撤销）`}
          onPointerDown={(event) => event.stopPropagation()}
          onClick={(event) => {
            event.stopPropagation();
            onRemove(item.id);
          }}
        >
          ×
        </button>
      )}
    </HomeTileShell>
  );
}

export function DragGhost({ item, x, y }: { item: HomeItem; x: number; y: number }) {
  return (
    <div className="tile-ghost" style={{ left: x, top: y }}>
      <TileFace item={item} editing />
    </div>
  );
}
