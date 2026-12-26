import { describe, expect, test } from "vitest";
import { addRipple, alive, type Ripple } from "@/lib/ripple";

const ripple = (start: number, x = 0.5): Ripple => ({ x, y: 0.5, start });

describe("ripples in the picture", () => {
  test("a new one joins the ones that still run", () => {
    expect(addRipple([ripple(1)], ripple(2, 0.1))).toEqual([ripple(1), ripple(2, 0.1)]);
  });

  test("one that is older than 2.4 seconds is dropped", () => {
    expect(addRipple([ripple(0), ripple(1)], ripple(2.5))).toEqual([ripple(1), ripple(2.5)]);
  });

  test("the newest six stay", () => {
    let all: Ripple[] = [];
    for (let i = 0; i < 9; i++) all = addRipple(all, ripple(i / 10));
    expect(all.map((r) => r.start)).toEqual([0.3, 0.4, 0.5, 0.6, 0.7, 0.8]);
  });

  test("the water is calm once the last one has run out", () => {
    expect(alive([ripple(1)], 3.3)).toBe(true);
    expect(alive([ripple(1)], 3.5)).toBe(false);
    expect(alive([], 0)).toBe(false);
  });
});
