import { zlibSync } from "fflate";
// Pixel-grid X with a contrasting tool handle, rasterized at build time.
export function icon() {
  const size = 128,
    bytes = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const i = y * (size * 4 + 1) + 1 + x * 4;
      const r = Math.hypot(
        Math.max(0, Math.abs(x - 63.5) - 35),
        Math.max(0, Math.abs(y - 63.5) - 35),
      );
      const mark =
        x > 25 &&
        x < 103 &&
        y > 28 &&
        y < 100 &&
        (Math.abs(x - y) < 12 || Math.abs(127 - x - y) < 12);
      bytes.set(
        mark
          ? x > 66 && y < 60
            ? [102, 231, 203, 255]
            : [250, 251, 253, 255]
          : [29, 36, 51, r > 28 ? 0 : 255],
        i,
      );
    }
  function chunk(type, data) {
    const b = Buffer.alloc(data.length + 12);
    b.writeUInt32BE(data.length);
    b.write(type, 4);
    b.set(data, 8);
    let n = 0xffffffff;
    for (const v of b.subarray(4, -4)) {
      n ^= v;
      for (let i = 0; i < 8; i++) n = (n >>> 1) ^ (n & 1 ? 0xedb88320 : 0);
    }
    b.writeUInt32BE(~n >>> 0, b.length - 4);
    return b;
  }
  const head = Buffer.alloc(13);
  head.writeUInt32BE(size);
  head.writeUInt32BE(size, 4);
  head.set([8, 6], 8);
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", head),
    chunk("IDAT", zlibSync(bytes)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}
