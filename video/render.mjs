// Renders the film, or a part of it: node render.mjs <frames folder> <fps> [workers] [from] [to]. Then make.sh puts picture and sound together.
import { mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
const require = createRequire(new URL("../site/package.json", import.meta.url));
const { chromium } = require("@playwright/test");
const [folder, rate, workers = "5", from = "0", to = "48"] = process.argv.slice(2);
mkdirSync(folder, { recursive: true });
const fps = Number(rate);
const total = Math.round(Number(to) * fps);
let next = Math.round(Number(from) * fps);
await Promise.all(
  Array.from({ length: Number(workers) }, async () => {
    const browser = await chromium.launch({ channel: "chrome", args: ["--allow-file-access-from-files"] });
    const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
    await page.goto(new URL("index.html", import.meta.url).href);
    await page.evaluate(() => window.ready);
    while (next < total) {
      const i = next++;
      await page.evaluate((t) => window.seek(t), i / fps);
      await page.screenshot({ path: join(folder, `${String(i).padStart(5, "0")}.jpg`), type: "jpeg", quality: 95 });
      if (i % 300 === 0) console.log(i, "of", total);
    }
    await browser.close();
  }),
);
