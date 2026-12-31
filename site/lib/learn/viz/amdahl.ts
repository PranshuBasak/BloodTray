// How much threads help when a part of the work can't be shared (Amdahl's law).

/** The time that is left, of 1, with `share` of the work (0 to 1) shared out among `threads`. */
export const timeLeft = (share: number, threads: number) => 1 - share + share / threads;
/** What no number of threads gets below. */
export const floor = (share: number) => 1 - share;
