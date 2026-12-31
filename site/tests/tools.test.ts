import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, test } from "vitest";
import { previewPlace } from "@/components/effects/preview-place";
import { findTools, working } from "@/lib/tools";

const ids = (query: string, group: Parameters<typeof findTools>[2] = "all") => findTools(working, query, group).map((t) => t.id);

describe("finding a tool", () => {
  test("by a part of its name, in any case", () => {
    expect(ids("jpeg")).toEqual(["jpeg"]);
    expect(ids("JPEG COMP")).toEqual(["jpeg"]);
  });

  test("by its line, every word of the query counting", () => {
    expect(ids("batch formats")).toEqual(["mega"]);
    expect(ids("batch giraffe")).toEqual([]);
  });

  test("nothing typed, or only spaces, finds all", () => {
    expect(ids("")).toHaveLength(103);
    expect(ids("   ")).toHaveLength(103);
  });

  test("within one group", () => {
    expect(ids("", "time")).toHaveLength(3);
    expect(ids("jpeg", "time")).toEqual([]);
  });
});

describe("the preview beside the pointer", () => {
  const size = { width: 420, height: 282 };
  const view = { width: 1280, height: 744 };
  const inside = ({ x, y }: { x: number; y: number }) =>
    x >= 0 && y >= 0 && x + size.width <= view.width && y + size.height <= view.height;

  test("it is right of the pointer where there is room", () => {
    expect(previewPlace({ x: 300, y: 400 }, size, view)).toEqual({ x: 332, y: 259 });
  });

  test("it is left of the pointer near the right edge", () => {
    expect(previewPlace({ x: 1200, y: 400 }, size, view).x).toBe(1200 - 32 - 420);
  });

  test("it is inside the window wherever the pointer is", () => {
    for (let x = 0; x <= 1280; x += 40) for (let y = 0; y <= 744; y += 31) expect(inside(previewPlace({ x, y }, size, view)), `${x} ${y}`).toBe(true);
  });

  test("it is inside a window that is narrow", () => {
    const { x } = previewPlace({ x: 250, y: 300 }, size, { width: 500, height: 744 });
    expect(x).toBeGreaterThanOrEqual(0);
    expect(x + size.width).toBeLessThanOrEqual(500);
  });
});

describe("how each tool works", () => {
  test("is told for every tool that works, with files that are there", () => {
    const how = JSON.parse(readFileSync(new URL("../content/how.json", import.meta.url), "utf8")) as Record<string, { use: string; how: string; files: string[] }>;
    expect(Object.keys(how).sort()).toEqual(working.map((t) => t.id).sort());
    for (const [id, { use, how: works, files }] of Object.entries(how)) {
      expect(use.length > 20 && works.length > 20 && files.length > 0, id).toBe(true);
      for (const file of files) expect(existsSync(fileURLToPath(new URL(`../../${file}`, import.meta.url))), `${id}: ${file}`).toBe(true);
    }
  });
});
