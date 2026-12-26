import { describe, expect, test } from "vitest";
import { pickActive } from "@/lib/stage";

describe("one canvas runs at a time", () => {
  test("the one with the most of it in view", () => {
    expect(pickActive([{ id: "a", visible: 0.3 }, { id: "b", visible: 0.7 }], false)).toBe("b");
  });

  test("the first of two that show equally much", () => {
    expect(pickActive([{ id: "a", visible: 0.5 }, { id: "b", visible: 0.5 }], false)).toBe("a");
  });

  test("none that hardly shows", () => {
    expect(pickActive([{ id: "a", visible: 0.14 }], false)).toBe(null);
    expect(pickActive([{ id: "a", visible: 0.15 }], false)).toBe("a");
  });

  test("none in a hidden tab, and none without any", () => {
    expect(pickActive([{ id: "a", visible: 1 }], true)).toBe(null);
    expect(pickActive([], false)).toBe(null);
  });
});
