/**
 * Generates the PWA icons referenced by public/manifest.webmanifest.
 * Stdlib-only PNG encoder (no image dependency): truecolor, no interlace.
 *
 * Usage: node scripts/generate-icons.mjs
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { deflateSync } from "node:zlib";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");

const CRC_TABLE = new Int32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 8) : c >>> 8;
  CRC_TABLE[n] = c;
}

function crc32(buf) {
  let c = -1;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ -1) >>> 0;
}

function chunk(type, data) {
  const out = Buffer.alloc(8 + data.length + 4);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, "ascii");
  data.copy(out, 8);
  out.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)), 8 + data.length);
  return out;
}

function encodePng(size, pixelAt) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // color type: truecolor RGB

  const stride = 1 + size * 3;
  const raw = Buffer.alloc(size * stride);
  for (let y = 0; y < size; y++) {
    const row = y * stride;
    raw[row] = 0; // filter: none
    for (let x = 0; x < size; x++) {
      const [r, g, b] = pixelAt(x, y);
      const p = row + 1 + x * 3;
      raw[p] = r;
      raw[p + 1] = g;
      raw[p + 2] = b;
    }
  }

  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

const BG = [5, 8, 16]; // #050810 — manifest background/theme color
const LIVE = [47, 211, 154]; // hsl(160 84% 45%) — console "live" accent

/** Smooth 0..1 coverage of the band [inner, outer] around distance d. */
function band(d, inner, outer, aa) {
  const lo = Math.min(Math.max((d - inner) / aa + 0.5, 0), 1);
  const hi = Math.min(Math.max((outer - d) / aa + 0.5, 0), 1);
  return lo * hi;
}

function icon(size) {
  const c = (size - 1) / 2;
  const aa = size / 128; // ~1px edge softness at 128px reference
  const dot = size * 0.11;
  const ringInner = size * 0.27;
  const ringOuter = size * 0.34;

  return encodePng(size, (x, y) => {
    const d = Math.hypot(x - c, y - c);
    const t = Math.max(band(d, 0, dot, aa), band(d, ringInner, ringOuter, aa));
    return BG.map((bg, i) => Math.round(bg + (LIVE[i] - bg) * t));
  });
}

const outDir = resolve(root, "public/icons");
mkdirSync(outDir, { recursive: true });
for (const size of [192, 512]) {
  const file = resolve(outDir, `icon-${size}.png`);
  writeFileSync(file, icon(size));
  console.log(`wrote ${file}`);
}
