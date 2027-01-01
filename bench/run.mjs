// Times BloodTray and QUANT at the same tools, with the same files, one after the other in turns.
//   node bench/run.mjs [--rounds 5] [--only text/count,job/blur] [--out bench/results.json]
// It needs out/bench/bench.exe, out/BloodTray.exe and the QUANT.exe that bench/README.md tells how to
// build (its path in QUANT_BENCH). Both use the ffmpeg on PATH.
import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, rmSync, statSync, writeFileSync, existsSync } from "node:fs";
import { cpus, totalmem, release } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { cases } from "./cases.mjs";
import { data, makeData } from "./data.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const option = (name, other) => (args.includes(name) ? args[args.indexOf(name) + 1] : other);
const rounds = Number(option("--rounds", 5));
const only = option("--only", "")?.split(",").filter(Boolean);
const out = option("--out", join(root, "bench", "results.json"));
const quant = process.env.QUANT_BENCH;
if (!quant || !existsSync(quant)) throw new Error("QUANT_BENCH must name the timing copy of QUANT.exe");

makeData();
const work = join(root, "out", "bench", "work");
const programs = {
  bloodtray: (a) => [join(root, "out", "bench", "bench.exe"), [...a, join(root, "out", "BloodTray.exe")]],
  quant: (a) => [quant, ["--side-by-side", ...a]],
};

function source(name) {
  if (name.startsWith("=")) return name.slice(1);
  return name.startsWith("*") ? join(root, name.slice(1)) : join(data, name);
}

/** One start of one program: its times in ms, and what came of the last run. */
function start(which, [group, tool, opt, file, times]) {
  const folder = join(work, which);
  mkdirSync(folder, { recursive: true });
  const [program, list] = programs[which]([group, tool, opt, source(file), folder, String(times)]);
  const ran = spawnSync(program, list, { encoding: "utf8", windowsHide: true });
  const lines = ran.stdout.trim().split(/\r?\n/).filter(Boolean);
  if (ran.status !== 0 || lines.length !== times || lines.some((l) => l.includes("ERROR"))) {
    throw new Error(`${which} ${group}/${tool} ${opt}: ${ran.status} ${ran.stdout} ${ran.stderr}`);
  }
  const ms = lines.map((l) => Number(l.slice(0, l.indexOf(" "))) / 1e6);
  let came = lines.at(-1).slice(lines.at(-1).indexOf(" ") + 1);
  if (group === "job") came = `${statSync(came.split("|")[0]).size} bytes`;
  rmSync(folder, { recursive: true, force: true });
  return { ms, came };
}

const middle = (list) => {
  const s = [...list].sort((a, b) => a - b);
  return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2;
};
const short = (n) => Number(n.toPrecision(4));

const results = [];
for (const one of cases) {
  const name = `${one[0]}/${one[1]}`;
  if (only.length && !only.includes(name) && !only.includes(one[0])) continue;
  const seen = { bloodtray: [], quant: [] };
  const came = {};
  // Not counted: Windows Defender looks through a new file when it is first opened, and that takes longer
  // than the work.
  for (const which of ["bloodtray", "quant"]) start(which, [...one.slice(0, 4), 1]);
  for (let round = 0; round < rounds; round++) {
    // Who goes first changes, so that neither always finds the file in memory or the processor cool.
    for (const which of round % 2 ? ["quant", "bloodtray"] : ["bloodtray", "quant"]) {
      const { ms, came: what } = start(which, one);
      seen[which].push(...ms);
      came[which] = what;
    }
  }
  const row = { group: one[0], tool: one[1], option: one[2], file: one[3].replace(/^[*=]/, "") };
  for (const which of ["bloodtray", "quant"]) {
    row[which] = { ms: short(middle(seen[which])), least: short(Math.min(...seen[which])), most: short(Math.max(...seen[which])), came: came[which] };
  }
  row.times = short(row.quant.ms / row.bloodtray.ms);
  results.push(row);
  console.log(`${name.padEnd(18)} ${one[2].padEnd(8)} BloodTray ${String(row.bloodtray.ms).padStart(8)} ms   QUANT ${String(row.quant.ms).padStart(8)} ms   ${row.times}x   ${row.bloodtray.came === row.quant.came ? "same" : `${row.bloodtray.came} / ${row.quant.came}`}`);
}
if (!only.length || args.includes("--out")) {
  const about = { date: new Date().toISOString().slice(0, 10), processor: cpus()[0].model, threads: cpus().length, memoryGb: Math.round(totalmem() / 2 ** 30), windows: release(), rounds, quant: "1.27.0", note: "Median of all runs. times = QUANT's time / BloodTray's time." };
  writeFileSync(out, JSON.stringify({ about, results }, null, 1) + "\n");
}
