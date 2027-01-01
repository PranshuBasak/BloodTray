// Making letters upper case one by one, and a block at a time (core/case.blood has blocks of 32 bytes; the
// drawing has 8, so that you can read them).

export const LANES = 8;

export type LaneStep = { done: number; text: string; checks: number };

const up = (c: string) => (c >= "a" && c <= "z" ? c.toUpperCase() : c);

/** The text after each step, when `width` letters are done at once. */
export function upperSteps(text: string, width: number): LaneStep[] {
  const steps: LaneStep[] = [{ done: 0, text, checks: 0 }];
  for (let at = 0; at < text.length; at += width) {
    const done = Math.min(text.length, at + width);
    const last = steps[steps.length - 1];
    steps.push({ done, text: [...text].map((c, i) => (i < done ? up(c) : c)).join(""), checks: last.checks + 1 });
  }
  return steps;
}
