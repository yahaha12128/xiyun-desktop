export const APP_COLORS = [
  '#5b8def',
  '#39b8a8',
  '#8b6cf6',
  '#f2994a',
  '#e86a92',
  '#e9b949',
  '#56c271',
  '#eb6b6b',
];

/** 桌面文件夹统一用暖金色自绘图标，和九宫格的玻璃蓝区分开 */
export const FOLDER_COLOR = '#e0a341';

const EXT_COLOR_RULES: Array<[RegExp, string]> = [
  [/^pdf$/, '#e05b5b'],
  [/^(doc|docx|wps|rtf|odt)$/, '#4c8df6'],
  [/^(xls|xlsx|et|csv|ods)$/, '#3aa76d'],
  [/^(ppt|pptx|dps|odp)$/, '#e8873a'],
  [/^(png|jpg|jpeg|gif|webp|bmp|svg|ico|psd|ai)$/, '#9a6cf0'],
  [/^(zip|rar|7z|tar|gz)$/, '#cf9b3c'],
  [/^(mp3|wav|flac|m4a|ogg|aac|mp4|mkv|mov|avi|wmv|flv)$/, '#d8608f'],
  [/^(js|ts|tsx|jsx|html|htm|css|scss|py|java|c|cpp|go|rs|sh|bat|ps1|vue)$/, '#5b7c99'],
  [/^(exe|msi|lnk|url)$/, '#5b8def'],
  [/^(txt|md|log|json|xml|yaml|yml|toml|ini)$/, '#6d8aa6'],
];

const EXT_LABELS: Record<string, string> = {
  pdf: 'PDF',
  doc: 'DOC',
  docx: 'DOC',
  wps: 'WPS',
  rtf: 'RTF',
  odt: 'ODT',
  xls: 'XLS',
  xlsx: 'XLS',
  et: 'ET',
  csv: 'CSV',
  ods: 'ODS',
  ppt: 'PPT',
  pptx: 'PPT',
  dps: 'DPS',
  odp: 'ODP',
  txt: 'TXT',
  md: 'MD',
  log: 'LOG',
  json: 'JSON',
  xml: 'XML',
  yaml: 'YML',
  yml: 'YML',
  toml: 'TOML',
  ini: 'INI',
  zip: 'ZIP',
  rar: 'RAR',
  '7z': '7Z',
  tar: 'TAR',
  gz: 'GZ',
  png: 'PNG',
  jpg: 'JPG',
  jpeg: 'JPG',
  gif: 'GIF',
  webp: 'WEBP',
  bmp: 'BMP',
  svg: 'SVG',
  ico: 'ICO',
  psd: 'PSD',
  ai: 'AI',
  mp3: 'MP3',
  wav: 'WAV',
  flac: 'FLAC',
  m4a: 'M4A',
  mp4: 'MP4',
  mkv: 'MKV',
  mov: 'MOV',
  avi: 'AVI',
  exe: 'EXE',
  msi: 'MSI',
  bat: 'BAT',
  cmd: 'CMD',
  ps1: 'PS1',
  js: 'JS',
  ts: 'TS',
  jsx: 'JSX',
  tsx: 'TSX',
  html: 'HTML',
  htm: 'HTM',
  css: 'CSS',
  py: 'PY',
  java: 'JAVA',
  c: 'C',
  cpp: 'C++',
  go: 'GO',
  rs: 'RS',
  sh: 'SH',
  vue: 'VUE',
  jsonc: 'JSON',
  md5: 'MD5',
};

export function hashString(value: string): number {
  let hash = 0;
  for (let i = 0; i < value.length; i += 1) {
    hash = (hash * 31 + value.charCodeAt(i)) >>> 0;
  }
  return hash;
}

/** 取文件扩展名（小写、不带点）；没有扩展名返回空串 */
export function fileExt(name: string): string {
  const base = name.replace(/^\.+/, '');
  const idx = base.lastIndexOf('.');
  if (idx <= 0 || idx === base.length - 1) return '';
  return base.slice(idx + 1).toLowerCase();
}

/**
 * 兜底图标配色：文件夹用暖金；文件按类型分组取色；快捷方式 / 系统应用按名字哈希取色。
 * 这样即使拿不到原应用图标，同类文件也有一致的颜色语义，而不是随机色。
 */
export function colorOf(name: string, kind?: string): string {
  if (kind === 'dir' || kind === 'folder') return FOLDER_COLOR;
  if (kind === 'file') {
    const ext = fileExt(name);
    if (ext) {
      for (const [rule, color] of EXT_COLOR_RULES) {
        if (rule.test(ext)) return color;
      }
    }
  }
  return APP_COLORS[hashString(name) % APP_COLORS.length];
}

/**
 * 兜底字形：文件显示类型标签（PDF / DOCX / ZIP…），其余取名字首字母。
 * 拿不到原图标时仍然能一眼看出是什么文件，而不是一排没有意义的汉字。
 */
export function glyphOf(name: string, kind?: string): string {
  if (kind === 'file') {
    const ext = fileExt(name);
    if (ext) {
      const label = EXT_LABELS[ext] ?? ext.slice(0, 3);
      return label.slice(0, 4).toUpperCase();
    }
  }
  const trimmed = name.trim();
  if (!trimmed) return '?';
  const first = trimmed[0];
  return /[a-z]/i.test(first) ? first.toUpperCase() : first;
}
