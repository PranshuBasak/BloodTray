/** Where the opening scene is at a point of its scroll. */
export type Opening = {
  /** The turn about the upright axis, in radians. One whole turn in all. */
  turn: number;
  /** How far it leans away, in radians. */
  tilt: number;
  /** How far the arrows are on their way out, from 0 to 1. */
  spread: number;
  /** How far the window is open, from 0 to 1. It never passes the arrows. */
  open: number;
  /** From 0, close to the mark, to 1, far enough to see the whole window. */
  camera: number;
  /** The line of text that is on. */
  line: 0 | 1 | 2;
};

const clamp = (v: number) => Math.min(1, Math.max(0, v));
/** From 0 to 1 while `p` goes from `from` to `to`, slow at both ends. */
const part = (p: number, from: number, to: number) => {
  const t = clamp((p - from) / (to - from));
  return t * t * (3 - 2 * t);
};

/** `p` is how much of the section has been scrolled, from 0 to 1. */
export function openingAt(p: number): Opening {
  const at = clamp(p);
  const spread = part(at, 0.3, 0.86);
  return {
    turn: Math.PI * 2 * part(at, 0, 0.6),
    tilt: -0.42 * (1 - part(at, 0.15, 0.8)),
    spread,
    open: spread <= 0.25 ? 0 : spread * clamp((spread - 0.25) / 0.6),
    camera: part(at, 0.25, 0.84),
    line: at < 0.33 ? 0 : at < 0.72 ? 1 : 2,
  };
}
