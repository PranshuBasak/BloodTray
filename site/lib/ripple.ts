/** A wave from a place in a picture, from 0 to 1 and downwards, that began at `start` seconds. */
export type Ripple = { x: number; y: number; start: number };

/** Seconds until a wave has run out. */
export const RIPPLE_LIFE = 2.4;
/** As many as the shader takes. */
export const RIPPLES = 6;

export function addRipple(ripples: readonly Ripple[], ripple: Ripple): Ripple[] {
  return [...ripples.filter((r) => ripple.start - r.start <= RIPPLE_LIFE), ripple].slice(-RIPPLES);
}

export function alive(ripples: readonly Ripple[], now: number): boolean {
  return ripples.some((r) => now - r.start <= RIPPLE_LIFE);
}
