import { describe, expect, test } from "vitest";
import { openingAt } from "@/components/scene/opening-timeline";

const steps = Array.from({ length: 101 }, (_, i) => openingAt(i / 100));

describe("the mark opens the window", () => {
  test("it starts as the mark alone", () => {
    expect(openingAt(0)).toMatchObject({ spread: 0, open: 0, line: 0 });
  });

  test("it ends with the window open and square to the visitor", () => {
    const { spread, open, turn, tilt, line } = openingAt(1);
    expect(spread).toBe(1);
    expect(open).toBe(1);
    expect(turn).toBeCloseTo(Math.PI * 2);
    expect(tilt).toBeCloseTo(0);
    expect(line).toBe(2);
  });

  test("the window waits until the arrows have made room", () => {
    for (const at of steps) if (at.spread <= 0.25) expect(at.open).toBe(0);
    for (const at of steps) expect(at.open).toBeLessThanOrEqual(at.spread);
  });

  test("nothing but the tilt goes back as the scroll goes on", () => {
    for (let i = 1; i < steps.length; i++) {
      for (const key of ["turn", "spread", "open", "line"] as const) {
        expect(steps[i][key], `${key} at ${i} %`).toBeGreaterThanOrEqual(steps[i - 1][key]);
      }
    }
    expect(new Set(steps.map((s) => s.line))).toEqual(new Set([0, 1, 2]));
  });

  test("a scroll past either end stays at that end", () => {
    expect(openingAt(-1)).toEqual(openingAt(0));
    expect(openingAt(2)).toEqual(openingAt(1));
  });
});
