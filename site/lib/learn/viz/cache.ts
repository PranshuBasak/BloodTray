// Turning a picture, and how often the processor has to wait for memory (`turn_rows`, pictures/read.blood).
// A small cache that forgets what was used longest ago. The numbers are small enough to be drawn.

export const SIZE = 24;
/** Pixels that come from memory together. */
export const LINE = 8;
/** How many such pieces the cache holds. */
export const HOLDS = 16;

export type Walk = { order: number[]; missed: Set<number>; reads: number; misses: number };

/** Turns a square picture in tiles of `tile` pixels: reads along rows, writes down columns. */
export function turn(tile: number, size = SIZE): Walk {
  const cache: number[] = [];
  const order: number[] = [];
  const missed = new Set<number>();
  let reads = 0;
  let misses = 0;
  const touch = (address: number) => {
    const piece = Math.floor(address / LINE);
    reads++;
    const found = cache.indexOf(piece);
    if (found >= 0) cache.splice(found, 1);
    else {
      misses++;
      if (cache.length >= HOLDS) cache.shift();
    }
    cache.push(piece);
    return found < 0;
  };
  for (let ty = 0; ty < size; ty += tile)
    for (let tx = 0; tx < size; tx += tile)
      for (let y = ty; y < Math.min(size, ty + tile); y++)
        for (let x = tx; x < Math.min(size, tx + tile); x++) {
          const from = y * size + x;
          const waited = touch(from);
          // The picture that is written lies behind the one that is read.
          const alsoWaited = touch(size * size + x * size + (size - 1 - y));
          order.push(from);
          if (waited || alsoWaited) missed.add(from);
        }
  return { order, missed, reads, misses };
}
