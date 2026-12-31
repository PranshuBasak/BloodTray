// Writes docs/tools.md from site/content/tools.json and how.json. Run after a change there: node docs/make-tools.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const read = (/** @type {string} */ path) => JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));

const GROUPS = [
  ["photo", "Images"],
  ["video", "Video and screen"],
  ["audio", "Audio and voice"],
  ["utils", "Utilities"],
  ["text", "Text"],
  ["time", "Time"],
];

export function toolsPage() {
  /** @type {{ id: string, title: string, sub: string, group: string }[]} */
  const tools = read("../site/content/tools.json");
  /** @type {Record<string, { use: string, how: string, files: string[] }>} */
  const how = read("../site/content/how.json");
  const out = [
    "# All 103 tools",
    "",
    "What each tool is for, how it works inside, and where its code is. The pictures show the page of the tool.",
    "",
    "This file is written by `node docs/make-tools.mjs`. Change [how.json](../site/content/how.json) instead.",
    "",
    ...GROUPS.map(([group, name]) => {
      const list = tools.filter((t) => t.group === group).map((t) => `[${t.title}](#${t.id})`);
      return `- **${name}** (${list.length}): ${list.join(" · ")}`;
    }),
  ];
  for (const [group, name] of GROUPS) {
    out.push("", `## ${name}`);
    for (const tool of tools.filter((t) => t.group === group)) {
      const { use, how: works, files } = how[tool.id];
      out.push(
        "",
        `<a id="${tool.id}"></a>`,
        "",
        `### ${tool.title}`,
        "",
        use,
        "",
        `**How it works.** ${works}`,
        "",
        `Code: ${files.map((f) => `[${f}](../${f})`).join(", ")} · [Picture](../site/public/shots/${tool.id}.webp)`,
      );
    }
  }
  return `${out.join("\n")}\n`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) writeFileSync(new URL("tools.md", import.meta.url), toolsPage());
