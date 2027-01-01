// How many neighbours a blur looks at for each pixel (pictures/blur.blood works in two passes).

export const side = (reach: number) => 2 * reach + 1;
export const inSquare = (reach: number) => side(reach) ** 2;
export const inPasses = (reach: number) => 2 * side(reach);

/** The weights of a Gauss blur, which add up to 1. */
export function weights(reach: number): number[] {
  const sigma = Math.max(reach, 1) / 2;
  const raw = Array.from({ length: side(reach) }, (_, i) => Math.exp(-((i - reach) ** 2) / (2 * sigma * sigma)));
  const sum = raw.reduce((a, b) => a + b, 0);
  return raw.map((w) => w / sum);
}

const at = (grid: number[][], y: number, x: number) => grid[Math.max(0, Math.min(grid.length - 1, y))][Math.max(0, Math.min(grid[0].length - 1, x))];

/** The definition: every neighbour in the square, each with its weight across times its weight down. */
export function blurSquare(grid: number[][], reach: number): number[][] {
  const w = weights(reach);
  return grid.map((row, y) => row.map((_, x) => w.reduce((sum, wy, dy) => sum + w.reduce((s, wx, dx) => s + wy * wx * at(grid, y + dy - reach, x + dx - reach), 0), 0)));
}

/** First along the rows, then down the columns of what came out. */
export function blurPasses(grid: number[][], reach: number): number[][] {
  const w = weights(reach);
  const across = grid.map((row, y) => row.map((_, x) => w.reduce((s, wx, dx) => s + wx * at(grid, y, x + dx - reach), 0)));
  return across.map((row, y) => row.map((_, x) => w.reduce((s, wy, dy) => s + wy * at(across, y + dy - reach, x), 0)));
}
