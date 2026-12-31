/** One arrow of BloodTray's mark, the one that points up, in a box of 100 by 100. */
export const MARK_ARROW = "M50 3.8L68.9 22.6L62.4 29.4L55.1 22.4V44.9L50 50L44.9 44.9V22.4L37.6 29.4L31.1 22.6Z";
/** The mark is that arrow at each of these angles about the middle of the box. */
export const MARK_TURNS = [0, 90, 180, 270] as const;
/** Width of the round outline that softens the corners. */
export const MARK_ROUNDING = 1;

/** The corners of an outline drawn with M, L, V and Z only, about the middle of the box and upwards. */
export function corners(outline: string): [number, number][] {
  const points: [number, number][] = [];
  for (const [, command, numbers] of outline.matchAll(/([MLV])([\d. -]+)/g)) {
    const [a, b] = numbers.trim().split(/[ ,]+/).map(Number);
    points.push(command === "V" ? [points[points.length - 1][0], 50 - a] : [a - 50, 50 - b]);
  }
  return points;
}
