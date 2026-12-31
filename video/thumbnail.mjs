// The picture for YouTube, in out/video: node thumbnail.mjs
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
const require = createRequire(new URL("../site/package.json", import.meta.url));
const { chromium } = require("@playwright/test");
const sharp = require("sharp");
const browser = await chromium.launch({ channel: "chrome", args: ["--allow-file-access-from-files"] });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
await page.goto(new URL("thumbnail.html", import.meta.url).href);
await page.evaluate(() => window.ready);
await sharp(await page.screenshot()).resize(1280).png().toFile(fileURLToPath(new URL("../out/video/bloodtray-1.0-thumbnail.png", import.meta.url)));
await browser.close();
