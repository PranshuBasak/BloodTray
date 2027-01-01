// Cutting a rectangle into shares (`share_out`, files/tiles.blood): in two halves of about equal weight, along
// the longer side, and each half again.

export type Spot = { x: number; y: number; w: number; h: number };
export type Cut = { from: number; to: number; at: Spot };

/** The place of each size, and every rectangle on the way there. */
export function shareOut(sizes: number[], whole: Spot): { spots: (Spot | null)[]; cuts: Cut[] } {
  const sums = [0];
  for (const s of sizes) sums.push(sums[sums.length - 1] + s);
  const spots: (Spot | null)[] = sizes.map(() => null);
  const cuts: Cut[] = [];
  const todo: Cut[] = [{ from: 0, to: sizes.length, at: whole }];
  while (todo.length) {
    const { from, to, at } = todo.pop()!;
    if (from >= to || at.w < 1 || at.h < 1) continue;
    if (to - from === 1) {
      spots[from] = at;
      continue;
    }
    const total = sums[to] - sums[from];
    if (total <= 0) continue;
    let low = from + 1;
    let high = to - 1;
    while (low < high) {
      const middle = Math.floor((low + high) / 2);
      if (sums[middle] - sums[from] < total * 0.5) low = middle + 1;
      else high = middle;
    }
    const part = (sums[low] - sums[from]) / total;
    const [a, b]: [Spot, Spot] =
      at.h > at.w
        ? [{ ...at, h: at.h * part }, { ...at, y: at.y + at.h * part, h: at.h * (1 - part) }]
        : [{ ...at, w: at.w * part }, { ...at, x: at.x + at.w * part, w: at.w * (1 - part) }];
    cuts.push({ from, to, at });
    todo.push({ from: low, to, at: b }, { from, to: low, at: a });
  }
  return { spots, cuts };
}
