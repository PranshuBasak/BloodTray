// Makes public/quant/ from pictures of QUANT's pages: the part right of its sidebar, as large as ours.
// node scripts/sync-quant.mjs <QUANT's docs/tools folder> <folder of its own preview, for what is missing there>
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const [docs, preview] = process.argv.slice(2);
const site = fileURLToPath(new URL("..", import.meta.url));
const to = join(site, "public", "quant");
mkdirSync(to, { recursive: true });
/** What the preview calls a page by another name. @type {Record<string, string>} */
const OTHER = { antiscreenshare: "cover" };
/** @type {{ id: string }[]} */
const tools = JSON.parse(readFileSync(join(site, "content", "tools.json"), "utf8"));
const missing = [];
for (const { id } of tools) {
  const from = [join(docs, `${id}.png`), join(preview, `${OTHER[id] ?? id}-false.png`)].find(existsSync);
  if (!from) {
    missing.push(id);
    continue;
  }
  const image = sharp(from);
  const { width = 0, height = 0 } = await image.metadata();
  const left = Math.round((189 / 965) * width);
  const wide = width - left;
  await image
    .extract({ left, top: 0, width: wide, height: Math.min(height, Math.round(wide * 0.672)) })
    .resize(1000, 672, { fit: "fill" })
    .webp({ quality: 82 })
    .toFile(join(to, `${id}.webp`));
}
await sharp(join(preview, "tools-false.png")).resize(1960, 1320, { fit: "fill" }).webp({ quality: 86 }).toFile(join(to, "window.webp"));
console.log(`${tools.length - missing.length} pictures${missing.length ? `, missing: ${missing.join(" ")}` : ""}`);
