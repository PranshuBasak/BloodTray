// Pictures of moments: node look.mjs out.png 1 2.5 4 …
import { createRequire } from "node:module";
const require = createRequire(new URL("../site/package.json", import.meta.url));
const { chromium } = require("@playwright/test"); const sharp = require("sharp");
const [out, ...at] = process.argv.slice(2);
const b = await chromium.launch({ channel: "chrome", args: ["--allow-file-access-from-files"] });
const p = await b.newPage({ viewport: { width: 1920, height: 1080 } });
p.on("pageerror", (e) => console.log("ERROR", e.message)); p.on("requestfailed", (r) => console.log("MISSING", r.url()));
await p.goto(new URL("index.html", import.meta.url).href); await p.evaluate(() => window.ready);
const s = []; for (const t of at) { await p.evaluate((x) => window.seek(x), Number(t)); s.push(await sharp(await p.screenshot()).resize(640).png().toBuffer()); }
await b.close();
const cols = 4; await sharp({ create: { width: cols * 648, height: Math.ceil(s.length / cols) * 368, channels: 3, background: "#f0f" } }).composite(s.map((input, i) => ({ input, left: (i % cols) * 648, top: Math.floor(i / cols) * 368 }))).png().toFile(out);
