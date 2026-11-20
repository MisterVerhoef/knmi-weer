/**
 * Transparent radar PNG with a few semi-opaque "rain cells" for e2e (not a solid fill).
 */
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { deflateSync } from "node:zlib";

const WIDTH = 256;
const HEIGHT = 256;

const rgba = new Uint8Array(WIDTH * HEIGHT * 4);
for (let y = 0; y < HEIGHT; y++) {
  for (let x = 0; x < WIDTH; x++) {
    const i = (y * WIDTH + x) * 4;
    rgba[i] = 0;
    rgba[i + 1] = 0;
    rgba[i + 2] = 0;
    rgba[i + 3] = 0;
  }
}

function rainCell(cx, cy, radius, r, g, b, a) {
  const r2 = radius * radius;
  for (let y = Math.max(0, cy - radius); y <= Math.min(HEIGHT - 1, cy + radius); y++) {
    for (let x = Math.max(0, cx - radius); x <= Math.min(WIDTH - 1, cx + radius); x++) {
      const dx = x - cx;
      const dy = y - cy;
      if (dx * dx + dy * dy > r2) {
        continue;
      }
      const i = (y * WIDTH + x) * 4;
      rgba[i] = r;
      rgba[i + 1] = g;
      rgba[i + 2] = b;
      rgba[i + 3] = a;
    }
  }
}

rainCell(90, 120, 28, 80, 120, 220, 160);
rainCell(160, 80, 22, 120, 60, 200, 140);
rainCell(180, 170, 35, 60, 180, 120, 150);

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, "ascii");
  const body = Buffer.concat([typeBuf, data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([len, body, crc]);
}

const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(WIDTH, 0);
ihdr.writeUInt32BE(HEIGHT, 4);
ihdr[8] = 8;
ihdr[9] = 6;
ihdr[10] = 0;
ihdr[11] = 0;
ihdr[12] = 0;

const rowBytes = 1 + WIDTH * 4;
const raw = Buffer.alloc(rowBytes * HEIGHT);
for (let y = 0; y < HEIGHT; y++) {
  const row = y * rowBytes;
  raw[row] = 0;
  for (let x = 0; x < WIDTH; x++) {
    const src = (y * WIDTH + x) * 4;
    raw[row + 1 + x * 4] = rgba[src];
    raw[row + 1 + x * 4 + 1] = rgba[src + 1];
    raw[row + 1 + x * 4 + 2] = rgba[src + 2];
    raw[row + 1 + x * 4 + 3] = rgba[src + 3];
  }
}

const idat = deflateSync(raw, { level: 9 });
const png = Buffer.concat([
  signature,
  chunk("IHDR", ihdr),
  chunk("IDAT", idat),
  chunk("IEND", Buffer.alloc(0)),
]);

const outPath = fileURLToPath(
  new URL("../e2e/fixtures/radar-frame.png", import.meta.url),
);
writeFileSync(outPath, png);
console.log(`Wrote ${outPath}`);