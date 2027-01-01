// Writes content/compare.json from what bench/ has measured: bench/results.json and bench/app-results.json.
// Run after a measurement: npm run sync-bench
import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const repo = new URL("../../", import.meta.url);
const read = async (/** @type {string} */ path) => JSON.parse(await readFile(new URL(path, repo), "utf8"));

/** The page that has each measured job, where its name is another one. @type {Record<string, string>} */
const PAGES = { "twins/exact": "duplicate", "scan/": "disk" };

/** What was done, in words. @type {Record<string, (option: string) => string>} */
const WORDS = {
  count: () => "counting 3.7 MB of text",
  case: (o) => `3.7 MB of text to ${o}`,
  lines: (o) => (o === "Sort" ? "sorting 60,000 lines" : "removing repeats from 60,000 lines"),
  json: (o) => (o === "Format" ? "making 4 MB of JSON readable" : "making 4 MB of JSON small"),
  b64: () => "encoding 3.7 MB of text",
  urlencode: () => "escaping 3.7 MB of text",
  convert: (o) => `a photo of 12 megapixels to ${o.toUpperCase()}`,
  resize: (o) => `a photo of 12 megapixels to ${o} pixels`,
  jpeg: (o) => `a photo of 12 megapixels at ${o} %`,
  qr: () => "a QR code for a link",
  disk: () => "a folder with 42,000 files",
  duplicate: () => "2,000 files with 500 copies",
  gif: () => "the first 3 seconds of a video",
  frame: () => "one frame of a video",
  extract: () => "the sound of a video as MP3",
};
const PHOTO = new Set(["crop", "rotate", "effects", "blur", "sharpen", "pixel", "avatar", "border"]);
const SOUND = new Set(["normalize", "denoise", "mono", "tempo", "bass", "fade", "silence", "volume"]);

/** @param {string} tool @param {string} option */
export function wordsFor(tool, option) {
  if (WORDS[tool]) return WORDS[tool](option);
  if (PHOTO.has(tool)) return `a photo of 12 megapixels${tool === "effects" ? `, ${option}` : ""}`;
  if (SOUND.has(tool)) return "one minute of speech";
  return "10 seconds of 1080p video";
}

async function main() {
  const { about, results } = await read("bench/results.json");
  const app = await read("bench/app-results.json");
  const sizes = await read("bench/sizes.json");
  const tools = results.map((/** @type {any} */ r) => {
    const tool = PAGES[`${r.group}/${r.option || r.tool}`] ?? PAGES[`${r.group}/${r.tool}`] ?? r.tool;
    return { tool, option: r.option, what: wordsFor(tool, r.option), bloodtray: r.bloodtray.ms, quant: r.quant.ms };
  });
  const numbers = (/** @type {"bloodtray" | "quant"} */ who) => {
    const { openMs, workingSetMb, privateMb, hiddenWorkingSetMb, idleOpenPercent, idleHiddenPercent, programMb } = app[who];
    return { openMs, workingSetMb, privateMb, hiddenWorkingSetMb, idleOpenPercent, idleHiddenPercent, programMb, ...sizes[who] };
  };
  const { date, processor, threads, memoryGb, rounds, quant } = about;
  const out = { about: { date, processor, threads, memoryGb, rounds, quant, bloodtray: sizes.version }, app: { bloodtray: numbers("bloodtray"), quant: numbers("quant") }, tools };
  await writeFile(new URL("../content/compare.json", import.meta.url), `${JSON.stringify(out, null, 1)}\n`);
  console.log(`${tools.length} jobs`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
