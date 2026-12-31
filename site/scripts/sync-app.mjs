// Writes content/tools.json and public/shots/ from the app: its catalogue, its icons, its list of
// working tools, and a picture of each working tool taken by the app itself.
// Needs a build of the app (tools\build.cmd). Run: npm run sync-app
import { execFile } from "node:child_process";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { promisify } from "node:util";

/** @typedef {"video" | "photo" | "audio" | "utils" | "text" | "time"} Group */
/** @typedef {{ id: string, title: string, sub: string, group: Group, icon: string, working: boolean, shot: string | null }} Tool */

/** The ids of the tools that work, from the app's own list.
 * @param {string} source @returns {string[]} */
export function portedIds(source) {
  // PORTED, and one list for each area with pages of its own: ONLINE_PORTED and so on.
  const lists = [...source.matchAll(/const (?:[A-Z]+_)?PORTED: \[str; \d+\] = \[([^\]]*)\]/g)];
  if (lists.length === 0) throw new Error("core/catalog.blood has no PORTED list");
  return lists.flatMap((list) => [...list[1].matchAll(/"(\w+)"/g)].map((m) => m[1]));
}

/** What a tool works on. The app's own groups only colour its icons, and count four image tools and
 * the Mega Converter as video.
 * @param {any} entry @returns {Group} */
function groupOf(entry) {
  if (entry.category === "images") return "photo";
  return entry.id === "mega" ? "utils" : entry.group;
}

/** @param {any[]} catalogue @param {string[]} ported @param {Record<string, string | undefined>} icons
 * @returns {Tool[]} */
export function buildTools(catalogue, ported, icons) {
  return catalogue
    .filter((entry) => !entry.disabled)
    .map((entry) => {
      const working = ported.includes(entry.id);
      const icon = icons[entry.id];
      if (working && !icon) throw new Error(`assets/icons.json has no drawing for ${entry.id}`);
      return {
        id: entry.id,
        title: entry.title,
        sub: entry.sub,
        group: groupOf(entry),
        icon: icon ?? "",
        working,
        shot: working ? `/shots/${entry.id}.webp` : null,
      };
    });
}

/** The page that stands for each group, and what it is given: a file of scripts/demo or a text.
 * @type {Record<Group, [tool: string, given: string]>} */
export const COVERS = {
  photo: ["palette", "milkyway.jpg"],
  video: ["frame", "coast.mp4"],
  audio: ["normalize", "interview.mp3"],
  utils: ["symbols", ""],
  text: ["json", '{"name":"BloodTray","tools":103,"tray":true,"kinds":["images","video","audio"]}'],
  time: ["countdown", ""],
};

/** Runs `job` for each of `items`, at most `width` at once.
 * @template T @param {T[]} items @param {number} width @param {(item: T) => Promise<void>} job */
async function inParallel(items, width, job) {
  const rest = [...items];
  await Promise.all(
    Array.from({ length: width }, async () => {
      for (let item = rest.shift(); item !== undefined; item = rest.shift()) await job(item);
    }),
  );
}

async function main() {
  const { default: sharp } = await import("sharp");
  const site = fileURLToPath(new URL("..", import.meta.url));
  const repo = join(site, "..");
  const read = (/** @type {string} */ path) => readFile(join(repo, path), "utf8");
  const tools = buildTools(
    JSON.parse(await read("assets/en.json")),
    portedIds(await read("core/catalog.blood")),
    JSON.parse(await read("assets/icons.json")),
  );
  const shots = join(site, "public", "shots");
  await mkdir(shots, { recursive: true });
  await mkdir(join(site, "content"), { recursive: true });
  const temp = await mkdtemp(join(tmpdir(), "bloodtray-shots-"));
  // A file takes the app a while to read, and its picture is taken after so many frames. An idle
  // frame takes next to no time, so it is many: ffmpeg needs up to a second.
  const picture = async (/** @type {string} */ page, given = "", frames = 2) => {
    const png = join(temp, `${page}${given && "-given"}.png`);
    await promisify(execFile)(
      join(repo, "out", "BloodTray.exe"),
      ["--headless-render", png, "--frames", String(frames), "--open", page, ...(given ? ["--with", given] : [])],
      { timeout: 40_000 },
    );
    return sharp(await readFile(png));
  };
  // The part of the window right of its sidebar, which is where the tool is.
  const PAGE = { left: 382, top: 0, width: 1578, height: 1060 };
  try {
    await inParallel(tools.filter((t) => t.working), 4, async (tool) => {
      const page = (await picture(tool.id)).extract(PAGE);
      await page.resize(1000).webp({ quality: 82 }).toFile(join(shots, `${tool.id}.webp`));
    });
    await inParallel(Object.entries(COVERS), 3, async ([group, [tool, given]]) => {
      const file = /^[\w-]+\.\w+$/.test(given) ? join(site, "scripts", "demo", given) : given;
      const page = (await picture(tool, file, given ? 40_000_000 : 2)).extract({ ...PAGE, height: 1240 });
      await page.webp({ quality: 86 }).toFile(join(shots, `kind-${group}.webp`));
    });
    await (await picture("images")).webp({ quality: 88 }).toFile(join(shots, "window.webp"));
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
  await writeFile(join(site, "content", "tools.json"), `${JSON.stringify(tools, null, 1)}\n`);
  console.log(`${tools.length} tools, ${tools.filter((t) => t.working).length} pictures`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
