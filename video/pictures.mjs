// Pictures for the film in out/video/pictures: pages at full size, taken by the app itself, and a small one of
// every tool for the wall. Needs a build of the app (tools\build.cmd). Run: node pictures.mjs
import { execFile } from "node:child_process";
import { mkdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
const require = createRequire(new URL("../site/package.json", import.meta.url));
const sharp = require("sharp");
const at = (path) => fileURLToPath(new URL(path, import.meta.url));
const out = (name) => at(`../out/video/pictures/${name}.webp`);
mkdirSync(at("../out/video/pictures"), { recursive: true });

// What is seen of each page, in pixels of the whole window.
const PAGE = { left: 382, top: 0, width: 1578 };
const PAGES = { ytvideo: { ...PAGE, height: 860 }, mixer: { ...PAGE, height: 1290 }, disk: { ...PAGE, height: 1290 } };
await Promise.all(
  Object.entries(PAGES).map(async ([page, part]) => {
    const png = at(`../out/video/pictures/${page}.png`);
    await promisify(execFile)(at("../out/BloodTray.exe"), ["--headless-render", png, "--frames", "2", "--open", page], { timeout: 40_000 });
    await sharp(png).extract(part).webp({ quality: 92 }).toFile(out(page));
  }),
);
// The coloured map alone, in which film.js knows the folders.
await sharp(out("disk")).extract({ left: 104, top: 498, width: 1369, height: 560 }).png().toFile(at("../out/video/pictures/map.png"));
const tools = JSON.parse(readFileSync(at("../site/content/tools.json"), "utf8"));
await Promise.all(tools.map(({ id }) => sharp(at(`../site/public/shots/${id}.webp`)).resize(400).webp({ quality: 88 }).toFile(out(`wall-${id}`))));
console.log(tools.length, "tools");
