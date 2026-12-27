import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { bars, change, countryName, per100, type Report } from "@/lib/admin";

describe("compared with the time before", () => {
  test.each<[number, number | undefined, string | null]>([
    [12, 10, "+20 %"],
    [8, 10, "−20 %"],
    [10, 10, "no change"],
    [1001, 1000, "no change"],
    [5, 0, null],
    [5, undefined, null],
  ])("%d after %d is %s", (now, before, said) => expect(change(now, before)).toBe(said));
});

test("clicks per 100 views, also without a view", () => {
  expect(per100(5, 28)).toBe("17.9");
  expect(per100(0, 0)).toBe("–");
});

test("countries have names", () => {
  expect(countryName("IN")).toBe("India");
  for (const unknown of [null, "T1", "XX", "?"]) expect(countryName(unknown)).toBe("Unknown");
});

describe("the days of a chart", () => {
  const zone = process.env.TZ;
  beforeAll(() => void (process.env.TZ = "America/Los_Angeles"));
  afterAll(() => void (zone === undefined ? delete process.env.TZ : (process.env.TZ = zone)));
  const run = (from: string, length: number): Report["days"] =>
    Array.from({ length }, (_, i) => ({ day: new Date(Date.parse(from) + i * 864e5).toISOString().slice(0, 10), views: i, downloads: 1 }));

  test("are the database's, wherever the page is read", () => {
    expect(bars(run("2026-12-26", 2))).toEqual([{ label: "26 Dec", views: 0, downloads: 1 }, { label: "27 Dec", views: 1, downloads: 1 }]);
  });

  test("become weeks from Monday when there are many, and add up to the same", () => {
    expect(bars(run("2026-11-01", 62))).toHaveLength(62);
    const days = run("2026-10-25", 64); // A Sunday.
    const weeks = bars(days);
    expect(weeks.slice(0, 2).map((w) => [w.label, w.downloads])).toEqual([["week of 19 Oct", 1], ["week of 26 Oct", 7]]);
    const sum = (all: { views: number }[]) => all.reduce((n, each) => n + each.views, 0);
    expect(sum(weeks)).toBe(sum(days));
  });
});
