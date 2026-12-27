// 生成托盘图标 assets/tray.png（32×32 圆角渐变方块 + 2×2 白色小格，零依赖）
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outFile = path.join(root, 'assets', 'tray.png');

const W = 32;
const H = 32;
const px = Buffer.alloc(W * H * 4);

function inRoundRect(x, y, x0, y0, x1, y1, r) {
  if (x < x0 || x > x1 || y < y0 || y > y1) return false;
  const cx = Math.min(Math.max(x, x0 + r), x1 - r);
  const cy = Math.min(Math.max(y, y0 + r), y1 - r);
  return (x - cx) ** 2 + (y - cy) ** 2 <= r * r;
}

const A = [122, 162, 255];
const B = [167, 139, 250];
const cells = [
  [9, 9],
  [18, 9],
  [9, 18],
  [18, 18],
];

for (let y = 0; y < H; y += 1) {
  for (let x = 0; x < W; x += 1) {
    const fx = x + 0.5;
    const fy = y + 0.5;
    let r = 0;
    let g = 0;
    let b = 0;
    let a = 0;
    if (inRoundRect(fx, fy, 2, 2, 30, 30, 8)) {
      const t = y / (H - 1);
      r = Math.round(A[0] + (B[0] - A[0]) * t);
      g = Math.round(A[1] + (B[1] - A[1]) * t);
      b = Math.round(A[2] + (B[2] - A[2]) * t);
      a = 255;
      for (const [cx, cy] of cells) {
        if (inRoundRect(fx, fy, cx, cy, cx + 5, cy + 5, 1.5)) {
          r = 255;
          g = 255;
          b = 255;
          a = 235;
        }
      }
    }
    const i = (y * W + x) * 4;
    px[i] = r;
    px[i + 1] = g;
    px[i + 2] = b;
    px[i + 3] = a;
  }
}

function crc32(buf) {
  let c;
  const table = crc32.table ?? (crc32.table = Array.from({ length: 256 }, (_, n) => {
    c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  }));
  let crc = 0xffffffff;
  for (const byte of buf) crc = table[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(W, 0);
ihdr.writeUInt32BE(H, 4);
ihdr[8] = 8; // bit depth
ihdr[9] = 6; // RGBA
const raw = Buffer.alloc((W * 4 + 1) * H);
for (let y = 0; y < H; y += 1) {
  raw[y * (W * 4 + 1)] = 0;
  px.copy(raw, y * (W * 4 + 1) + 1, y * W * 4, (y + 1) * W * 4);
}
const png = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  chunk('IHDR', ihdr),
  chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
  chunk('IEND', Buffer.alloc(0)),
]);

fs.mkdirSync(path.dirname(outFile), { recursive: true });
fs.writeFileSync(outFile, png);
console.log('written', outFile, png.length, 'bytes');
