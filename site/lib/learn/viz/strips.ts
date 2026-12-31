// How the strips of a PNG are shared out (pictures/png.blood): each thread that is free takes the next strip.

export type Piece = { strip: number; thread: number; from: number; to: number };

/** Strips differ a little in how long they take, always in the same way. */
export const costOf = (strip: number) => 8 + ((strip * 7) % 5);

export function schedule(strips: number, threads: number): { pieces: Piece[]; end: number } {
  const free = Array.from({ length: threads }, () => 0);
  const pieces: Piece[] = [];
  for (let strip = 0; strip < strips; strip++) {
    const thread = free.indexOf(Math.min(...free));
    const from = free[thread];
    const to = from + costOf(strip);
    free[thread] = to;
    pieces.push({ strip, thread, from, to });
  }
  return { pieces, end: Math.max(...free) };
}
