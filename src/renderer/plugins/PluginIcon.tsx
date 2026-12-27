import type { ReactNode } from 'react';

/**
 * 工具箱线性图标：统一 24×24、1.7 描边、圆角端点，按功能意会而不是用首字。
 * 当前颜色由父级的 color（--accent-strong）决定。
 */
const ICONS: Record<string, ReactNode> = {
  shot: (
    <>
      <path d="M4 8V5.5A1.5 1.5 0 0 1 5.5 4H8M16 4h2.5A1.5 1.5 0 0 1 20 5.5V8M20 16v2.5a1.5 1.5 0 0 1-1.5 1.5H16M8 20H5.5A1.5 1.5 0 0 1 4 18.5V16" />
      <circle cx="12" cy="12" r="3.2" />
    </>
  ),
  color: (
    <>
      <path d="M14.2 4.8l5 5M12.6 6.4l5 5M4 20l.8-4.1L15 5.7a1.8 1.8 0 0 1 2.5 2.5L7.3 18.4z" />
      <path d="M14.6 12.1l2.6 2.6" />
    </>
  ),
  pin: (
    <>
      <path d="M8.5 4h7l-1.2 6 3 3.2H6.7l3-3.2z" />
      <path d="M12 13.2V20" />
    </>
  ),
  ocr: (
    <>
      <path d="M4 8V5.5A1.5 1.5 0 0 1 5.5 4H8M16 4h2.5A1.5 1.5 0 0 1 20 5.5V8M20 16v2.5a1.5 1.5 0 0 1-1.5 1.5H16M8 20H5.5A1.5 1.5 0 0 1 4 18.5V16" />
      <path d="M9 16l3-8 3 8M10 13.5h4" />
    </>
  ),
  record: (
    <>
      <rect x="3" y="6" width="12" height="12" rx="2.2" />
      <path d="M15 10.2l5-2.6v8.8l-5-2.6" />
      <circle cx="9" cy="12" r="2" />
    </>
  ),
  long: (
    <>
      <rect x="7" y="3" width="10" height="18" rx="1.8" />
      <path d="M12 6v10M9.5 13.5L12 16l2.5-2.5" />
    </>
  ),
  translate: (
    <>
      <path d="M4 6h8M8 6v2M5.2 8c.4 3 2.1 5.2 4.6 6.4M10.4 8c-.6 3.4-2.4 5.7-5.4 7" />
      <path d="M13.5 19l3.2-9 3.3 9M14.8 16h4" />
    </>
  ),
  unit: (
    <>
      <path d="M4 7h6M7 4v6" />
      <path d="M14 5h6M14 5l6 6M14 11l6-6" />
      <path d="M4 15h7M4 19h7M15 15h5v4h-5z" />
    </>
  ),
  calc: (
    <>
      <rect x="5" y="3" width="14" height="18" rx="2.2" />
      <path d="M8 7h8" />
      <circle cx="9" cy="12" r="0.8" fill="currentColor" stroke="none" />
      <circle cx="12" cy="12" r="0.8" fill="currentColor" stroke="none" />
      <circle cx="15" cy="12" r="0.8" fill="currentColor" stroke="none" />
      <circle cx="9" cy="16" r="0.8" fill="currentColor" stroke="none" />
      <circle cx="12" cy="16" r="0.8" fill="currentColor" stroke="none" />
      <path d="M15 15v3M13.5 16.5h3" />
    </>
  ),
  qr: (
    <>
      <rect x="4" y="4" width="6" height="6" rx="1" />
      <rect x="14" y="4" width="6" height="6" rx="1" />
      <rect x="4" y="14" width="6" height="6" rx="1" />
      <rect x="15" y="15" width="2" height="2" fill="currentColor" stroke="none" />
      <rect x="18.5" y="14" width="1.8" height="4.5" fill="currentColor" stroke="none" />
      <rect x="14" y="19" width="5" height="1.8" fill="currentColor" stroke="none" />
    </>
  ),
  image: (
    <>
      <rect x="3" y="4" width="18" height="16" rx="2.2" />
      <circle cx="8.2" cy="9" r="1.5" />
      <path d="M4.5 17l4.6-4.8 3.2 3 2.6-2.4 4.6 4.2" />
    </>
  ),
  collage: (
    <>
      <rect x="3" y="3" width="8" height="8" rx="1.4" />
      <rect x="13" y="3" width="8" height="5" rx="1.4" />
      <rect x="13" y="10" width="8" height="11" rx="1.4" />
      <rect x="3" y="13" width="8" height="8" rx="1.4" />
    </>
  ),
  scan: (
    <>
      <circle cx="10.5" cy="10.5" r="6" />
      <path d="M15.2 15.2L20 20M8 11h5M10.5 8.5v5" />
    </>
  ),
  rename: (
    <>
      <path d="M4 20h4L19 9l-4-4L4 16z" />
      <path d="M13.5 6.5l4 4M7 20l-2.6.6L5 18" />
    </>
  ),
  hash: (
    <>
      <path d="M9 4L7.5 20M16.5 4L15 20M4.5 9h15M4 15h15" />
    </>
  ),
  archive: (
    <>
      <path d="M4 7h16v13H4z" />
      <path d="M3 4h18v3H3zM10 11h4" />
    </>
  ),
  pdf: (
    <>
      <path d="M6 3h8l4 4v14H6z" />
      <path d="M14 3v4h4M9 12h6M9 15.5h6M9 18.5h4" />
    </>
  ),
  net: (
    <>
      <path d="M4 10.5a12.5 12.5 0 0 1 16 0M7.2 13.8a8 8 0 0 1 9.6 0M10.2 17a4 4 0 0 1 3.6 0" />
      <circle cx="12" cy="20" r="1" fill="currentColor" stroke="none" />
    </>
  ),
  power: (
    <>
      <path d="M12 3v8" />
      <path d="M6.3 6.3a8 8 0 1 0 11.4 0" />
    </>
  ),
  lan: (
    <>
      <path d="M4 8h15M15.5 4.5L19 8l-3.5 3.5M20 16H5M8.5 12.5L5 16l3.5 3.5" />
    </>
  ),
  ruler: (
    <>
      <path d="M3 16L16 3l5 5L8 21z" />
      <path d="M7 12l2 2M10 9l2 2M13 6l2 2" />
    </>
  ),
  transcode: (
    <>
      <path d="M4 8h14M14.5 4.5L18 8l-3.5 3.5M20 16H6M9.5 12.5L6 16l3.5 3.5" />
    </>
  ),
  lockinfo: (
    <>
      <rect x="5.5" y="10.5" width="13" height="10" rx="2" />
      <path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5" />
      <circle cx="12" cy="15.5" r="1.3" />
    </>
  ),
  pdfimg: (
    <>
      <path d="M6 3h8l4 4v14H6z" />
      <path d="M14 3v4h4" />
      <rect x="9" y="11" width="6" height="6" rx="1" />
      <path d="M9.6 16l1.8-2 1.4 1.4 1-1 1.4 1.6" />
    </>
  ),
  ai: (
    <>
      <path d="M10.5 3l1.8 4.7L17 9.5l-4.7 1.8L10.5 16l-1.8-4.7L4 9.5l4.7-1.8z" />
      <path d="M18 14l.9 2.1L21 17l-2.1.9L18 20l-.9-2.1L15 17l2.1-.9z" />
    </>
  ),
};

export function PluginIcon({ id }: { id: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="18"
      height="18"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {ICONS[id] ?? ICONS.ai}
    </svg>
  );
}
