import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { ghUrl, learnModules } from "@/lib/learn/course";
import { visuals } from "@/components/learn/viz";
import { slug } from "github-slugger";

const contentDir = fileURLToPath(new URL("../content/learn", import.meta.url));
const files = readdirSync(contentDir).filter((f) => f.endsWith(".mdx"));
const sources = Object.fromEntries(files.map((f) => [f.replace(/\.mdx$/, ""), readFileSync(join(contentDir, f), "utf8").replace(/```[\s\S]*?```/g, "").replace(/`[^`\n]*`/g, "``")]));

describe("course content", () => {
  it("every lesson file is in the index (run scripts/learn-index.mjs after editing)", () => {
    expect(learnModules().map((m) => m.slug).sort()).toEqual(Object.keys(sources).sort());
  });

  it("lessons only use known components", () => {
    const known = new Set(["Step", "Check", "Predict", "Quiz", "Task", "Callout", ...Object.keys(visuals)]);
    for (const [name, src] of Object.entries(sources)) {
      const outsideStrings = src.replace(/"(?:[^"\\\n]|\\.)*"/g, '""');
      for (const m of outsideStrings.matchAll(/<([A-Z][A-Za-z]+)/g)) expect(known.has(m[1]), `${name}: <${m[1]}>`).toBe(true);
    }
  });

  it("links between lessons point at real modules and steps", () => {
    const steps = new Map(learnModules().map((m) => [m.slug, new Set(m.steps.map((s) => s.id))]));
    for (const [name, src] of Object.entries(sources)) {
      for (const m of src.matchAll(/\]\(\/learn\/([\w-]+)(?:#([\w-]+))?\)/g)) {
        expect(steps.has(m[1]), `${name}: /learn/${m[1]}`).toBe(true);
        if (m[2]) expect(steps.get(m[1])!.has(m[2]), `${name}: /learn/${m[1]}#${m[2]}`).toBe(true);
      }
    }
  });

  it("step titles slug the way the index says", () => {
    for (const m of learnModules()) for (const s of m.steps) expect(slug(s.title)).toBe(s.id);
  });
});

describe("gh: links", () => {
  it("point at files and folders that are in the repository", () => {
    const repo = fileURLToPath(new URL("../..", import.meta.url));
    for (const [name, src] of Object.entries(sources)) {
      for (const m of src.matchAll(/\(gh:([^)#\s]+)/g)) expect(existsSync(join(repo, m[1])), `${name}: gh:${m[1]}`).toBe(true);
    }
    expect(ghUrl("gh:core")).toBe("https://github.com/PranshuBasak/BloodTray/tree/main/core");
    expect(ghUrl("gh:core/text.blood")).toBe("https://github.com/PranshuBasak/BloodTray/blob/main/core/text.blood");
  });
});
