// The curve of a display (`tone`, desk/color.blood) for a few of its sliders, with the same numbers.

export type Look = { gamma: number; contrast: number; brightness: number; shadows: number };
export const PLAIN: Look = { gamma: 100, contrast: 50, brightness: 50, shadows: 0 };

const within = (n: number, least: number, most: number) => Math.max(least, Math.min(most, n));

/** How bright `input` is shown, both from 0 to 1. */
export function tone(c: Look, input: number): number {
  const gamma = within(c.gamma, 30, 280) / 100;
  const contrast = 1 + (within(c.contrast, 0, 100) - 50) / 100;
  const brightness = (within(c.brightness, 0, 100) - 50) / 200;
  let x = input ** (1 / gamma);
  const lift = within(c.shadows, -100, 100) * 0.009;
  x = x + x * (1 - x) * (lift * (1 - x) * (1 - x));
  return within((x - 0.5) * contrast + 0.5 + brightness, 0, 1);
}

/** The table of the graphics chip: 256 levels in, 256 out. */
export const table = (c: Look) => Array.from({ length: 256 }, (_, i) => tone(c, i / 255));

/** Whether no level is darker than the one before it. */
export const rises = (t: number[]) => t.every((v, i) => i === 0 || v >= t[i - 1] - 1e-12);
