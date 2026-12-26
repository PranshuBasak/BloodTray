import { describe, expect, test } from "vitest";
import { revealAt } from "@/components/effects/reveal-timeline";

const steps = Array.from({ length: 101 }, (_, i) => revealAt(i / 100));

describe("the photo opens from the bird and closes to it", () => {
  test("only the bird at both ends", () => {
    expect(revealAt(0)).toEqual({ size: 1, words: 1 });
    expect(revealAt(1)).toEqual({ size: 1, words: 1 });
  });

  test("the whole photo in between, for a while", () => {
    const whole = steps.filter((s) => s.size === 11);
    expect(whole.length).toBeGreaterThanOrEqual(8);
  });

  test("the words are gone while the photo is behind them", () => {
    for (const s of steps) if (s.size > 3) expect(s.words).toBe(0);
  });

  test("it opens once and closes once", () => {
    let turns = 0;
    for (let i = 2; i < steps.length; i++) {
      const before = Math.sign(steps[i - 1].size - steps[i - 2].size);
      const now = Math.sign(steps[i].size - steps[i - 1].size);
      if (now === -1 && before !== -1) turns++;
      if (now === 1) expect(turns).toBe(0);
    }
    expect(turns).toBe(1);
  });
});
