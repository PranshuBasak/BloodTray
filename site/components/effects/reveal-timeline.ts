/** The hole through which the photo shows: 1 is the outline of its subject, 11 is all of the photo. */
export type Reveal = { size: number; words: number };

const WHOLE = 11;
const clamp = (v: number) => Math.min(1, Math.max(0, v));
const smooth = (t: number) => t * t * (3 - 2 * t);

/** `p` is how much of the scene has been scrolled, from 0 to 1. */
export function revealAt(p: number): Reveal {
  const at = clamp(p);
  const open = at < 0.55 ? smooth(clamp((at - 0.08) / 0.34)) : 1 - smooth(clamp((at - 0.56) / 0.34));
  // It grows by the same factor all the way, so that the outline is seen to leave the bird.
  const size = open === 1 ? WHOLE : WHOLE ** open;
  return { size, words: 1 - clamp((size - 1) * 1.2) };
}
