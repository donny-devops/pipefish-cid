/**
 * Generates the PipeFish CID PWA icon set procedurally — the radar/ECG motif is
 * drawn in software and encoded as PNG with Node's built-in zlib, so the repo
 * carries zero binary assets and icons are reproducible from source.
 *
 * Usage: node scripts/generate-icons.mjs
 */
import { deflateSync } from "node:zlib";
import { mkdirSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = join(ROOT, "public", "icons");

const BG = [5, 8, 16, 255]; // #050810
const RING = [26, 37, 64, 255]; // #1a2540
const CYAN = [34, 211, 238, 255]; // PipeFish cyan #22d3ee
const MAGENTA = [240, 85, 195, 255]; // PipeFish magenta #f055c3

const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (buf) => {
  let c = 0xffffffff;
  for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
const chunk = (type, data) => {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
};

function encodePNG(size, px) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  const raw = Buffer.alloc(size * (size * 4 + 1));
  for (let y = 0; y < size; y++) {
    const row = y * (size * 4 + 1);
    raw[row] = 0; // filter: none
    px.copy(raw, row + 1, y * size * 4, (y + 1) * size * 4);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

function drawIcon(size) {
  const px = Buffer.alloc(size * size * 4);
  const set = (x, y, [r, g, b, a]) => {
    if (x < 0 || y < 0 || x >= size || y >= size) return;
    const i = (y * size + x) * 4;
    // alpha blend over existing
    const na = a / 255;
    px[i] = Math.round(r * na + px[i] * (1 - na));
    px[i + 1] = Math.round(g * na + px[i + 1] * (1 - na));
    px[i + 2] = Math.round(b * na + px[i + 2] * (1 - na));
    px[i + 3] = 255;
  };
  // background
  for (let i = 0; i < size * size; i++) {
    px.set(BG, i * 4);
  }
  const cx = size / 2;
  const cy = size / 2;
  const maxR = size * 0.42;
  const line = Math.max(1, size / 256);

  const circle = (radius, color, thick = line) => {
    const steps = Math.ceil(2 * Math.PI * radius * 2);
    for (let s = 0; s < steps; s++) {
      const a = (s / steps) * 2 * Math.PI;
      for (let t = 0; t < thick; t++) {
        const rr = radius - thick / 2 + t;
        set(Math.round(cx + rr * Math.cos(a)), Math.round(cy + rr * Math.sin(a)), color);
      }
    }
  };
  const disc = (x, y, radius, color) => {
    for (let dy = -radius; dy <= radius; dy++)
      for (let dx = -radius; dx <= radius; dx++)
        if (dx * dx + dy * dy <= radius * radius)
          set(Math.round(x + dx), Math.round(y + dy), color);
  };
  const segment = (x1, y1, x2, y2, color, thick = line * 1.6) => {
    const steps = Math.ceil(Math.hypot(x2 - x1, y2 - y1) * 2);
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      disc(x1 + (x2 - x1) * t, y1 + (y2 - y1) * t, thick / 2, color);
    }
  };

  // radar rings
  circle(maxR, RING);
  circle(maxR * 0.62, RING);
  // crosshair ticks
  segment(cx, cy - maxR, cx, cy - maxR * 0.86, RING);
  segment(cx, cy + maxR * 0.86, cx, cy + maxR, RING);
  segment(cx - maxR, cy, cx - maxR * 0.86, cy, RING);
  segment(cx + maxR * 0.86, cy, cx + maxR, cy, RING);
  // ECG pulse line through the middle
  const u = size / 16; // heartbeat unit
  const pts = [
    [cx - maxR, cy],
    [cx - 4 * u, cy],
    [cx - 3 * u, cy - 1.6 * u],
    [cx - 2 * u, cy],
    [cx - 1 * u, cy - 3.4 * u],
    [cx, cy + 3.4 * u],
    [cx + 1 * u, cy],
    [cx + 2 * u, cy - 1.6 * u],
    [cx + 3 * u, cy],
    [cx + maxR, cy],
  ];
  for (let i = 0; i < pts.length - 1; i++)
    segment(...pts[i], ...pts[i + 1], CYAN, Math.max(2, size / 128));
  // magenta anomaly dot on the outer ring (2 o'clock)
  disc(cx + maxR * Math.cos(-Math.PI / 6), cy + maxR * Math.sin(-Math.PI / 6), size / 42, MAGENTA);
  // center node
  disc(cx, cy, size / 48, CYAN);

  return encodePNG(size, px);
}

mkdirSync(OUT, { recursive: true });
for (const size of [32, 180, 192, 512, 1024]) {
  const file = join(OUT, `icon-${size}.png`);
  writeFileSync(file, drawIcon(size));
  console.log(`wrote ${file}`);
}
