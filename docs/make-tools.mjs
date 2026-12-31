// Writes what the docs take from data: docs/tools.md, docs/performance.md, and the list of tools and the numbers in
// README.md. Run it after a change of site/content/{tools,how,compare}.json: node docs/make-tools.mjs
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

/** @typedef {{ tool: string, option: string, what: string, bloodtray: number, quant: number }} Job */

const digits = (/** @type {number} */ n) => (n < 1 ? 2 : n < 100 ? 1 : 0);
const time = (/** @type {number} */ ms) => (ms < 1000 ? `${ms.toFixed(digits(ms))} ms` : `${(ms / 1000).toFixed(2)} s`);
const titles = Object.fromEntries(read("../site/content/tools.json").map((/** @type {{ id: string, title: string }} */ t) => [t.id, t.title]));
const compare = () => /** @type {{ about: any, app: any, tools: Job[] }} */ (read("../site/content/compare.json"));

/** Below 5 % one run differs from the next as much. */
const EVEN = 1.05;
const times = (/** @type {Job} */ j) => j.quant / j.bloodtray;
const verdict = (/** @type {Job} */ j) => (times(j) >= EVEN ? `${times(j).toFixed(1)} ×` : times(j) <= 1 / EVEN ? `QUANT ${(1 / times(j)).toFixed(1)} ×` : "even");

export function counts() {
  const { tools } = compare();
  const faster = tools.filter((j) => times(j) >= EVEN).length;
  const slower = tools.filter((j) => times(j) <= 1 / EVEN).length;
  return { all: tools.length, faster, slower, even: tools.length - faster - slower };
}

const APP = [
  ["From the start to the window", "openMs", "ms"],
  ["Memory while hidden in the tray", "hiddenWorkingSetMb", "MB"],
  ["Memory with the window open", "workingSetMb", "MB"],
  ["Memory promised by Windows, window open", "privateMb", "MB"],
  ["Processor, window open and nothing to do", "idleOpenPercent", "% of a core"],
  ["Processor, hidden", "idleHiddenPercent", "% of a core"],
  ["The program", "programMb", "MB"],
  ["Its folder", "folderMb", "MB"],
  ["The download", "downloadMb", "MB"],
];
const appRow = (/** @type {string[]} */ [name, key, unit]) => {
  const { app } = compare();
  const [a, b] = [app.bloodtray[key], app.quant[key]];
  const bold = (/** @type {number} */ x, /** @type {number} */ y) => (x < y ? `**${x} ${unit}**` : `${x} ${unit}`);
  return `| ${name} | ${bold(a, b)} | ${bold(b, a)} |`;
};

/** What stands in the README: a few jobs of each kind, and what QUANT is better at. */
export function numbers() {
  const { tools, about } = compare();
  const c = counts();
  const pick = [["count", ""], ["case", "ABC"], ["blur", "5"], ["rotate", ""], ["mp4", ""], ["duplicate", ""], ["disk", ""]];
  const rows = pick.flatMap(([tool, option]) => tools.find((j) => j.tool === tool && (!option || j.option === option)) ?? []);
  return [
    `Of ${c.all} measured jobs BloodTray is faster at **${c.faster}**${c.even ? `, ${c.even} ${c.even === 1 ? "is" : "are"} even` : ""}${c.slower ? `, and QUANT is faster at ${c.slower}` : ""}. A few of them:`,
    "",
    "| | BloodTray | QUANT | |",
    "|---|--:|--:|--:|",
    ...rows.map((j) => `| **${titles[j.tool]}**, ${j.what} | ${time(j.bloodtray)} | ${time(j.quant)} | ${verdict(j)} |`),
    "",
    "| The program itself | BloodTray | QUANT |",
    "|---|--:|--:|",
    ...["hiddenWorkingSetMb", "workingSetMb", "programMb", "downloadMb"].map((key) => appRow(/** @type {string[]} */ (APP.find((r) => r[1] === key)))),
    "",
    `Hidden, BloodTray hands its memory back to Windows until you open it again. QUANT needs less while its window is open, and its download already has ffmpeg, Node.js and yt-dlp in it. Measured on ${about.date} with BloodTray ${about.bloodtray}, on a ${about.processor.replace(/\(R\)|\(TM\)/g, "").replace(/ +/g, " ").trim()}.`,
  ].join("\n");
}

/** The list of all tools for the README, folded up. */
export function toolList() {
  /** @type {{ id: string, title: string, group: string }[]} */
  const tools = read("../site/content/tools.json");
  return [
    "<details>",
    `<summary><b>All ${tools.length} tools, with pictures</b></summary>`,
    "",
    "Click a name to see its page. [All 103 tools](docs/tools.md) says what each does and how it works.",
    "",
    "| Group | Tools |",
    "|---|---|",
    ...GROUPS.map(([group, name]) => {
      const list = tools.filter((t) => t.group === group);
      return `| **${name}** (${list.length}) | ${list.map((t) => `[${t.title}](site/public/shots/${t.id}.webp)`).join(" · ")} |`;
    }),
    "",
    "</details>",
  ].join("\n");
}

export function performancePage() {
  const { about, tools } = compare();
  const c = counts();
  const text = readFileSync(new URL("performance.in.md", import.meta.url), "utf8");
  const all = ["| Tool | Job | BloodTray | QUANT | BloodTray is faster by |", "|---|---|--:|--:|--:|", ...tools.map((j) => `| ${titles[j.tool]} | ${j.what} | ${time(j.bloodtray)} | ${time(j.quant)} | ${verdict(j)} |`)].join("\n");
  const app = ["| | BloodTray | QUANT |", "|---|--:|--:|", ...APP.map(appRow)].join("\n");
  return text
    .replaceAll("{{summary}}", `Of ${c.all} measured jobs BloodTray is faster at ${c.faster}, ${c.even} are even, and QUANT is faster at ${c.slower}.`)
    .replaceAll("{{date}}", about.date)
    .replaceAll("{{processor}}", about.processor)
    .replaceAll("{{memory}}", `${about.memoryGb} GB`)
    .replaceAll("{{version}}", about.bloodtray)
    .replaceAll("{{quant}}", about.quant)
    .replaceAll("{{app}}", app)
    .replaceAll("{{jobs}}", all);
}

export function readme() {
  const text = readFileSync(new URL("../README.md", import.meta.url), "utf8").replaceAll("\r\n", "\n");
  const fill = (/** @type {string} */ into, /** @type {string} */ name, /** @type {string} */ what) =>
    into.replace(new RegExp(`(<!-- ${name}: [^\\n]* -->\\n)[\\s\\S]*?(<!-- /${name} -->)`), (_, from, to) => `${from}\n${what}\n\n${to}`);
  return fill(fill(text, "tools", toolList()), "numbers", numbers());
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  writeFileSync(new URL("tools.md", import.meta.url), toolsPage());
  writeFileSync(new URL("performance.md", import.meta.url), performancePage());
  writeFileSync(new URL("../README.md", import.meta.url), readme());
}
