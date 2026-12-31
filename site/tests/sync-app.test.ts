import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { buildTools, portedIds } from "@/scripts/sync-app.mjs";

const read = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const catalogue = JSON.parse(read("assets/en.json"));
const icons = JSON.parse(read("assets/icons.json"));
const ported = portedIds(read("core/catalog.blood"));
const tools = buildTools(catalogue, ported, icons);
const working = tools.filter((t) => t.working);

describe("the tool list comes from the app", () => {
  test("103 tools, without the ones the app has switched off", () => {
    expect(tools).toHaveLength(103);
  });

  test("all of them work, in six groups", () => {
    const counts: Record<string, number> = {};
    for (const t of working) counts[t.group] = (counts[t.group] ?? 0) + 1;
    expect(working).toHaveLength(103);
    expect(counts).toEqual({ photo: 19, video: 29, audio: 19, utils: 24, text: 9, time: 3 });
  });

  test("an image tool is among the images, and the converter of everything is a utility", () => {
    const group = (id: string) => tools.find((t) => t.id === id)?.group;
    expect(["rotate", "resize", "convert", "cutout"].map(group)).toEqual(["photo", "photo", "photo", "photo"]);
    expect(group("mega")).toBe("utils");
  });

  test("every working tool has a title, a line about it, an icon and a picture", () => {
    for (const t of working) {
      expect(t.title, t.id).not.toBe("");
      expect(t.sub, t.id).not.toBe("");
      expect(t.icon, t.id).toMatch(/^</);
      expect(t.shot, t.id).toBe(`/shots/${t.id}.webp`);
    }
  });

  test("a planned tool has no picture", () => {
    expect(tools.filter((t) => !t.working).every((t) => t.shot === null)).toBe(true);
  });

  test("a working tool without a drawing stops the sync", () => {
    expect(() => buildTools(catalogue, ported, { ...icons, qr: undefined })).toThrow("qr");
  });
});
