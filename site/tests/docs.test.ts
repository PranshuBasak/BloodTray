import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { slug } from "github-slugger";
import { describe, expect, it } from "vitest";
import { performancePage, readme, toolsPage } from "../../docs/make-tools.mjs";

const repo = fileURLToPath(new URL("../..", import.meta.url));
const read = (path: string) => readFileSync(join(repo, path), "utf8").replaceAll("\r\n", "\n");
const pages = ["README.md", "bench/README.md", ...readdirSync(join(repo, "docs")).filter((f) => f.endsWith(".md")).map((f) => `docs/${f}`)];

describe("the documentation", () => {
  it("is up to date (else run: node docs/make-tools.mjs)", () => {
    expect(read("docs/tools.md")).toBe(toolsPage());
    expect(read("docs/performance.md")).toBe(performancePage());
    expect(read("README.md")).toBe(readme());
  });

  it("links to files and headings that are there", () => {
    const anchors = (path: string) => {
      const text = read(path).replace(/```[\s\S]*?```/g, "");
      return new Set([...[...text.matchAll(/^#+ (.+)$/gm)].map((m) => slug(m[1])), ...[...text.matchAll(/<a id="([^"]+)"/g)].map((m) => m[1])]);
    };
    for (const page of pages) {
      const text = read(page).replace(/```[\s\S]*?```/g, "");
      const links = [...text.matchAll(/\]\(([^)\s]+)\)/g), ...text.matchAll(/(?:href|src)="([^"]+)"/g)].map((m) => m[1]);
      for (const link of links) {
        if (/^(https?:|mailto:)/.test(link)) continue;
        const [path, anchor] = link.split("#");
        const file = path ? join(dirname(page), path).replaceAll("\\", "/") : page;
        expect(existsSync(join(repo, file)), `${page}: ${link}`).toBe(true);
        if (anchor) expect(anchors(file).has(anchor), `${page}: ${link}`).toBe(true);
      }
    }
  });
});
