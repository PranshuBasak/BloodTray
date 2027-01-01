import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { FLOWS } from "@/lib/learn/viz/flows";
import { LANES, upperSteps } from "@/lib/learn/viz/lanes";
import { moments } from "@/lib/learn/viz/ownership";
import { GROUP, kept } from "@/lib/learn/viz/ring";
import { costOf, schedule } from "@/lib/learn/viz/strips";
import { progress, timeText, verdict, winner } from "@/lib/race";

const repo = fileURLToPath(new URL("../..", import.meta.url));

describe("the walks", () => {
  it("name places that are drawn and files that are there", () => {
    for (const flow of Object.values(FLOWS)) {
      const places = new Set<string>(flow.places.map((p) => p.id));
      for (const move of flow.moves) {
        expect(places.has(move.at), move.at).toBe(true);
        expect(existsSync(`${repo}/${move.file}`), move.file).toBe(true);
      }
      for (const place of places) expect(flow.moves.some((m) => m.at === place), place).toBe(true);
    }
  });
});

describe("ownership", () => {
  it("leaves the value with the caller unless it is moved", () => {
    expect(moments("borrow").map((m) => m.owner)).toEqual(["caller", "caller", "caller"]);
    expect(moments("borrow")[1].writer).toBe("nobody");
    expect(moments("mut")[1]).toMatchObject({ owner: "caller", writer: "function" });
    expect(moments("move").at(-1)!.owner).toBe("nobody");
  });
});

describe("lanes", () => {
  it("give the same text either way, in fewer steps", () => {
    const text = "Blood in the tray, 103 tools!";
    const one = upperSteps(text, 1);
    const many = upperSteps(text, LANES);
    expect(one.at(-1)!.text).toBe(text.toUpperCase());
    expect(many.at(-1)!.text).toBe(text.toUpperCase());
    expect(one.at(-1)!.checks).toBe(text.length);
    expect(many.at(-1)!.checks).toBe(Math.ceil(text.length / LANES));
  });
});

describe("strips", () => {
  it("are each done once, never two at once by one thread, and sooner with more threads", () => {
    const alone = schedule(24, 1);
    expect(alone.end).toBe(Array.from({ length: 24 }, (_, i) => costOf(i)).reduce((a, b) => a + b));
    const shared = schedule(24, 6);
    expect(new Set(shared.pieces.map((p) => p.strip)).size).toBe(24);
    for (const a of shared.pieces) for (const b of shared.pieces) if (a.strip < b.strip && a.thread === b.thread) expect(a.to).toBeLessThanOrEqual(b.from);
    expect(shared.end).toBeLessThan(alone.end / 5);
  });
});

describe("the ring", () => {
  it("begins at a key frame and has at least what is wanted", () => {
    for (let now = 1; now < 40; now++) {
      const ring = kept(now, 9);
      expect(ring[0].key).toBe(true);
      expect(ring.length).toBeGreaterThanOrEqual(Math.min(now, 9));
      expect(ring.length).toBeLessThan(9 + GROUP);
      expect(ring.at(-1)!.at).toBe(now - 1);
    }
  });
});

describe("the race", () => {
  it("fills each lane by its own time", () => {
    expect(progress({ bloodtray: 100, quant: 400 }, 200)).toEqual({ bloodtray: 1, quant: 0.5 });
    expect(progress({ bloodtray: 100, quant: 400 }, -5)).toEqual({ bloodtray: 0, quant: 0 });
  });
  it("says who is faster, also if it is the other one", () => {
    expect(winner({ bloodtray: 100, quant: 102 })).toBeNull();
    expect(verdict({ bloodtray: 100, quant: 102 })).toBe("About the same");
    expect(verdict({ bloodtray: 100, quant: 240 })).toBe("BloodTray is 2.4 times as fast");
    expect(verdict({ bloodtray: 240, quant: 100 })).toBe("QUANT is 2.4 times as fast");
    expect(verdict({ bloodtray: 280, quant: 10_980 })).toBe("BloodTray is 39 times as fast");
  });
  it("writes times that can be read", () => {
    expect([0.284, 14.13, 311.6, 1523, 10_980].map(timeText)).toEqual(["0.28 ms", "14.1 ms", "312 ms", "1.52 s", "11.0 s"]);
  });
});

it("the block of the drawing stands for the one of the app", () => {
  expect(readFileSync(`${repo}/core/case.blood`, "utf8")).toContain("at + 32");
});
