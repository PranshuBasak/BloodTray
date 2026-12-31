// Live sound with a deadline every 10 ms. Blocks come in at a steady pace, are worked on, and are played. What
// is ready ahead of time covers for a slow block, and is heard as delay.

export const BLOCK_MS = 10;

export type Work = { usual: number; slow: number; /** Every how many blocks a slow one comes. */ every: number };
export type Block = { n: number; ready: number; due: number; late: boolean; slow: boolean };

/** `ahead` blocks are kept ready before playing begins. */
export function play(work: Work, ahead: number, blocks = 60): Block[] {
  const out: Block[] = [];
  let free = 0;
  for (let n = 0; n < blocks; n++) {
    // A block can be worked on once all of it has been heard.
    const came = (n + 1) * BLOCK_MS;
    const slow = work.every > 0 && n % work.every === work.every - 1;
    const ready = Math.max(free, came) + (slow ? work.slow : work.usual);
    free = ready;
    const due = came + (ahead + 1) * BLOCK_MS;
    out.push({ n, ready, due, late: ready > due, slow });
  }
  return out;
}

export const delayOf = (ahead: number) => (ahead + 2) * BLOCK_MS;
export const average = (work: Work) => (work.every > 0 ? (work.usual * (work.every - 1) + work.slow) / work.every : work.usual);
