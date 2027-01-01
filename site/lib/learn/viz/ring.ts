// The last seconds that clipping keeps (record/ring.blood). A video can only begin at a key frame, so what is
// older than wanted goes away one group at a time.

export const GROUP = 2;

export type Second = { at: number; key: boolean };

/** The seconds that are kept at the time `now`, when the last `keep` are wanted. */
export function kept(now: number, keep: number): Second[] {
  const oldest = Math.max(0, now - keep);
  // The last key frame at or before the oldest second that is wanted.
  const from = Math.floor(oldest / GROUP) * GROUP;
  return Array.from({ length: now - from }, (_, i) => ({ at: from + i, key: (from + i) % GROUP === 0 }));
}
