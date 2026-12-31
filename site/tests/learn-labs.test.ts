import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { readAddress } from "@/lib/learn/viz/address";
import { floor, timeLeft } from "@/lib/learn/viz/amdahl";
import { turn } from "@/lib/learn/viz/cache";
import { PLAIN, rises, table, tone } from "@/lib/learn/viz/curve";
import { average, play } from "@/lib/learn/viz/deadline";
import { add } from "@/lib/learn/viz/fits";
import { FILES, findCopies } from "@/lib/learn/viz/funnel";
import { BANK, burst, pace } from "@/lib/learn/viz/pacer";
import { blurPasses, blurSquare, inPasses, inSquare, weights } from "@/lib/learn/viz/passes";
import { EMPTY_QUEUE, push, ROOM, take, type Kind } from "@/lib/learn/viz/queue";
import { holds, randomText, search, shrink, tidyRight, tidyWrong } from "@/lib/learn/viz/shrink";
import { shareOut } from "@/lib/learn/viz/tiles";
import { traceWords } from "@/lib/learn/viz/trace";
import { HAPPENS, wait } from "@/lib/learn/viz/wake";

const source = (path: string) => readFileSync(fileURLToPath(new URL(`../../${path}`, import.meta.url)), "utf8");

describe("counting words line by line", () => {
  it("counts as splitting at spaces does", () => {
    for (const text of ["", " ", "blood", "blood in the tray", "  two   gaps ", "a b c "]) expect(traceWords(text).at(-1)!.count, text).toBe(text.split(" ").filter(Boolean).length);
  });
});

describe("a number at the end of its type", () => {
  it("fits, or doesn't, and goes round as in C", () => {
    expect(add("u8", 250, 5)).toEqual({ exact: 255, fits: true, wrapped: 255 });
    expect(add("u8", 250, 10)).toEqual({ exact: 260, fits: false, wrapped: 4 });
    expect(add("i8", 100, 100)).toEqual({ exact: 200, fits: false, wrapped: -56 });
    expect(add("u8", 3, -5).wrapped).toBe(new Uint8Array([3 - 5])[0]);
    expect(add("u16", 65_535, 1).wrapped).toBe(0);
  });
});

describe("waiting", () => {
  it("notices late when it only looks, and at once when it is woken", () => {
    for (const every of [50, 250, 500, 2000]) {
      const looks = wait(every, false);
      expect(looks.looks.length).toBe(10_000 / every);
      expect(looks.worst).toBeLessThanOrEqual(every);
      const woken = wait(every, true);
      expect(woken.worst).toBe(0);
      expect(woken.seen.map((s) => s.at)).toEqual(HAPPENS);
      expect(woken.looks.length).toBeLessThanOrEqual(10_000 / every + HAPPENS.length);
    }
  });
  it("uses the times of the app", () => {
    const main = source("app/main.blood");
    for (const ms of ["50", "250", "500"]) expect(main).toContain(ms);
  });
});

describe("the queue", () => {
  it("lets the oldest go, but never an answer", () => {
    const kinds: Kind[] = ["answer", ...Array.from({ length: 20 }, () => "click" as const)];
    const q = kinds.reduce((q, k) => push(q, k), EMPTY_QUEUE);
    expect(q.waiting).toHaveLength(ROOM);
    expect(q.waiting[0].kind).toBe("answer");
    expect(q.lost.map((e) => e.n)).toEqual(Array.from({ length: 21 - ROOM }, (_, i) => i + 2));
    expect(take(q).taken[0].kind).toBe("answer");
    expect(source("host/native/host.cpp")).toContain("kQueueCap = 256");
  });
});

describe("a blur in two passes", () => {
  it("gives the same picture as the square", () => {
    const grid = Array.from({ length: 9 }, (_, y) => Array.from({ length: 11 }, (_, x) => ((x * 37 + y * 91) % 17) / 17));
    for (const reach of [1, 2, 4]) {
      const [a, b] = [blurSquare(grid, reach).flat(), blurPasses(grid, reach).flat()];
      a.forEach((v, i) => expect(v).toBeCloseTo(b[i], 10));
      expect(weights(reach).reduce((x, y) => x + y)).toBeCloseTo(1, 10);
    }
  });
  it("looks at as many neighbours as the lesson says", () => {
    expect([inSquare(15), inPasses(15), inPasses(2)]).toEqual([961, 62, 10]);
  });
});

describe("turning a picture", () => {
  it("touches every pixel once and waits least with middling tiles", () => {
    const [one, eight, whole] = [turn(1), turn(8), turn(24)];
    for (const w of [one, eight, whole]) expect(new Set(w.order).size).toBe(24 * 24);
    expect(eight.misses).toBeLessThan(whole.misses / 3);
    // Every piece of both pictures has to come once.
    expect(eight.misses).toBe((2 * 24 * 24) / 8);
  });
});

describe("finding copies", () => {
  it("finds the same whatever is asked, and reads least if all is", () => {
    const all = findCopies(FILES, { size: true, head: true });
    expect(all.groups).toEqual([["holiday.mp4", "holiday (2).mp4"], ["sea.jpg", "sea copy.jpg"]]);
    for (const asked of [{ size: true, head: false }, { size: false, head: true }, { size: false, head: false }]) {
      const other = findCopies(FILES, asked);
      expect(other.groups).toEqual(all.groups);
      expect(other.read).toBeGreaterThan(all.read);
    }
  });
});

describe("the map", () => {
  it("gives each its share, and leaves no gap", () => {
    const sizes = [60, 38, 26, 14, 9, 7, 3, 1];
    const { spots } = shareOut(sizes, { x: 0, y: 0, w: 400, h: 250 });
    const sum = sizes.reduce((a, b) => a + b);
    spots.forEach((s, i) => expect((s!.w * s!.h) / 100_000).toBeCloseTo(sizes[i] / sum, 6));
  });
});

describe("the curve of a display", () => {
  it("is straight without a change and never goes down", () => {
    table(PLAIN).forEach((v, i) => expect(v).toBeCloseTo(i / 255, 12));
    for (const gamma of [30, 100, 280]) for (const contrast of [0, 50, 100]) for (const brightness of [0, 100]) for (const shadows of [-100, 0, 100]) expect(rises(table({ gamma, contrast, brightness, shadows }))).toBe(true);
    expect(tone({ ...PLAIN, gamma: 200 }, 0.25)).toBeCloseTo(0.5, 12);
  });
});

describe("live sound", () => {
  it("crackles by its slowest block, not by its average", () => {
    const work = { usual: 0.1, slow: 30, every: 20 };
    expect(average(work)).toBeLessThan(2);
    expect(play(work, 0).some((b) => b.late)).toBe(true);
    expect(play(work, 2).some((b) => b.late)).toBe(false);
    expect(play({ usual: 9, slow: 9, every: 0 }, 0).some((b) => b.late)).toBe(false);
    // Too slow on average can't be saved by waiting ahead.
    expect(play({ usual: 11, slow: 11, every: 0 }, 4).at(-1)!.late).toBe(true);
  });
});

describe("a pasted address", () => {
  // The same cases as in engine/address_tests.blood.
  const tests = source("engine/address_tests.blood");
  const good = ["https://www.youtube.com/watch?v=abc-EFG_ijk", "youtu.be/abc-EFG_ijk?si=test", "http://youtube.com/watch?list=PL1&v=abc-EFG_ijk&t=5", "music.youtube.com/watch?v=abc-EFG_ijk", "https://www.youtube.com/live/abc-EFG_ijk", "youtube.com/embed/abc-EFG_ijk", "HTTPS://WWW.YouTube.com/watch?v=abc-EFG_ijk"];
  const bad = ["youtube.com", "https://www.youtube.com/@someone", "https://www.youtube.com/playlist?list=PL1", "youtube.com/watch?v=short", "youtube.com/watch?v=abcdefghijkl", "youtube.com/watch?v=abc%20efg_ij", "youtube.com.example.org/watch?v=abc-EFG_ijk", "https://youtube.com@example.org/watch?v=abc-EFG_ijk", "https://youtube.com:8080/watch?v=abc-EFG_ijk", "file:///C:/abc-EFG_ijk", "ftp://youtube.com/watch?v=abc-EFG_ijk", "--exec=calc", "youtube.com/shorts"];
  it("is read as the app reads it", () => {
    for (const one of [...good, ...bad]) expect(tests, one).toContain(one);
    for (const one of good) expect(readAddress(one).address, one).toBe("https://www.youtube.com/watch?v=abc-EFG_ijk");
    for (const one of bad) expect(readAddress(one).address, one).toBeNull();
    expect(readAddress("").address).toBeNull();
    expect(readAddress("https://youtube.com/watch?v=abc-EFG_ijk\n--exec").address).toBeNull();
  });
});

describe("holding packets back", () => {
  it("keeps the order and the speed, and loses nothing", () => {
    const packets = burst(200);
    const sent = pace(packets, 5);
    expect(sent).toHaveLength(200);
    for (let i = 1; i < sent.length; i++) expect(sent[i].out).toBeGreaterThanOrEqual(sent[i - 1].out);
    const mbit = (200 * 1500 * 8) / sent.at(-1)!.out / 1000;
    expect(mbit).toBeGreaterThan(4.9);
    expect(mbit).toBeLessThan(5.4);
    // Far below the limit nothing waits longer than its own time.
    expect(pace([{ at: 1000, bytes: 1500 }], 100)[0].out).toBe(1000);
    expect(source("online/native/limiter.cpp")).toContain(`milliseconds(${BANK})`);
  });
});

describe("random input", () => {
  it("finds the mistake and makes it as small as it gets", () => {
    const runs = search(tidyWrong, 100);
    const broken = runs.at(-1)!;
    expect(broken.ok).toBe(false);
    const steps = shrink(tidyWrong, broken.text);
    for (const s of steps) expect(holds(tidyWrong, s)).toBe(false);
    expect(steps.at(-1)).toBe("   ");
    expect(search(tidyRight, 500).every((r) => r.ok)).toBe(true);
    expect(randomText(7)).toBe(randomText(7));
  });
});

describe("sharing work", () => {
  it("never gets below what can't be shared", () => {
    expect(timeLeft(0.8, 1)).toBe(1);
    expect(timeLeft(0.8, 1000)).toBeGreaterThan(floor(0.8));
    expect(1 / timeLeft(0.8, 1000)).toBeLessThan(5);
    // The question of the lesson: 100 ms that can be shared and 50 that can't.
    expect(150 * floor(100 / 150)).toBeCloseTo(50, 9);
  });
});

describe("what the app makes of the same input", () => {
  // Each has a test with these numbers in Blood: desk/color_tests.blood and files/tiles_tests.blood.
  it("is the same curve", () => {
    const cases: [number, number, number, number, number[]][] = [
      [145, 50, 52, 60, [655, 10376, 22623, 42588, 56190, 65535]],
      [30, 0, 100, -100, [32768, 32768, 32775, 33904, 45103, 65535]],
      [280, 100, 0, 100, [0, 7114, 23136, 44804, 57412, 65535]],
      [100, 85, 50, 0, [0, 0, 2409, 32941, 57921, 65535]],
    ];
    for (const [gamma, contrast, brightness, shadows, wanted] of cases) {
      const t = table({ gamma, contrast, brightness, shadows });
      expect([0, 10, 40, 128, 200, 255].map((i) => Math.round(t[i] * 65535))).toEqual(wanted);
    }
  });
  it("is the same map", () => {
    const { spots } = shareOut([60, 38, 26, 14, 9, 7, 3], { x: 0, y: 0, w: 420, h: 240 });
    const wanted = [[0, 0, 160.51, 240], [160.51, 0, 101.656, 240], [262.166, 0, 157.834, 105.763], [262.166, 105.763, 157.834, 56.949], [262.166, 162.712, 74.764, 77.288], [336.929, 162.712, 58.15, 77.288], [395.079, 162.712, 24.921, 77.288]];
    spots.forEach((s, i) => [s!.x, s!.y, s!.w, s!.h].forEach((n, k) => expect(n).toBeCloseTo(wanted[i][k], 2)));
  });
});
