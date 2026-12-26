import { expect, test } from "@playwright/test";
import sharp from "sharp";

test.beforeEach(({}, info) => {
  test.skip(info.project.name === "no-script", "a canvas needs JavaScript");
});

/** The mean colour of the hero's bottom right, where the light comes from. */
async function lightColour(png: Buffer) {
  const { width, height } = await sharp(png).metadata();
  // A picture of its own first: stats() reads what sharp was given, not what was cut out of it.
  const corner = await sharp(png)
    .extract({ left: Math.round(width * 0.7), top: Math.round(height * 0.6), width: Math.round(width * 0.25), height: Math.round(height * 0.3) })
    .toBuffer();
  const { channels } = await sharp(corner).stats();
  return channels.map((c) => c.mean);
}

test("green light rises beside the clock", async ({ page }, info) => {
  test.skip(info.project.name === "still", "no canvas with reduced motion");
  await page.goto("/");
  const stage = page.locator("#top [data-stage]");
  await expect(stage).toHaveAttribute("data-stage", "running", { timeout: 10_000 });
  await page.waitForTimeout(1500);
  const canvas = page.locator("#top canvas");
  const first = await canvas.screenshot();
  const [r, g, b] = await lightColour(first);
  // The background alone is 11.
  expect(g).toBeGreaterThan(20);
  expect(g).toBeGreaterThan(r * 1.2);
  expect(g).toBeGreaterThan(b);
  await page.waitForTimeout(400);
  expect((await canvas.screenshot()).equals(first)).toBe(false);
});

test("the light stops when it is out of view, and goes on when it is back", async ({ page }, info) => {
  test.skip(info.project.name === "still", "no canvas with reduced motion");
  await page.goto("/");
  const stage = page.locator("#top [data-stage]");
  await expect(stage).toHaveAttribute("data-stage", "running", { timeout: 10_000 });
  await page.evaluate(() => document.getElementById("cutout")!.scrollIntoView({ behavior: "instant" }));
  await expect(stage).toHaveAttribute("data-stage", "paused");
  await page.evaluate(() => scrollTo({ top: 0, behavior: "instant" }));
  await expect(stage).toHaveAttribute("data-stage", "running");
});

test("without WebGPU the still light shows, and nothing fails", async ({ page }) => {
  const errors: string[] = [];
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.addInitScript(() => Object.defineProperty(Navigator.prototype, "gpu", { get: () => undefined }));
  await page.goto("/");
  await page.waitForTimeout(1500);
  await expect(page.locator("#top [data-stage]")).toHaveAttribute("data-stage", "still");
  const [r, g] = await lightColour(await page.locator("#top").screenshot());
  expect(g).toBeGreaterThan(r * 1.2);
  expect(errors).toEqual([]);
});

test("with reduced motion no canvas starts", async ({ page }, info) => {
  test.skip(info.project.name !== "still", "for reduced motion only");
  await page.goto("/");
  await page.waitForTimeout(1500);
  await expect(page.locator("[data-stage=running], [data-stage=paused]")).toHaveCount(0);
});

test("the words stay readable over the light", async ({ page }, info) => {
  test.skip(info.project.name === "still", "no canvas with reduced motion");
  await page.goto("/");
  await expect(page.locator("#top [data-stage]")).toHaveAttribute("data-stage", "running", { timeout: 10_000 });
  // Stir the light right behind the headline.
  const box = (await page.locator("h1").boundingBox())!;
  for (let i = 0; i < 40; i++) {
    await page.mouse.move(box.x + (box.width * (i % 10)) / 10, box.y + (box.height * (i % 7)) / 7);
    await page.waitForTimeout(20);
  }
  await page.addStyleTag({ content: "#top h1, #top p, #top a { visibility: hidden }" });
  const { data } = await sharp(await page.screenshot({ clip: box })).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  let lightest = 0;
  for (let i = 0; i < data.length; i += 3) {
    const linear = [data[i], data[i + 1], data[i + 2]].map((v) => {
      const c = v / 255;
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    lightest = Math.max(lightest, 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2]);
  }
  expect((0.93 + 0.05) / (lightest + 0.05)).toBeGreaterThan(4.5);
});

test("when the graphics device is lost the still light comes back", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "the same everywhere");
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.addInitScript(() => {
    type Adapter = { requestDevice(...given: unknown[]): Promise<object> };
    const adapter = (window as unknown as { GPUAdapter: { prototype: Adapter } }).GPUAdapter.prototype;
    const ask = adapter.requestDevice;
    adapter.requestDevice = async function (...given) {
      const device = await ask.apply(this, given);
      Object.assign(window, { device });
      return device;
    };
  });
  await page.goto("/");
  const stage = page.locator("#top [data-stage]");
  await expect(stage).toHaveAttribute("data-stage", "running", { timeout: 10_000 });
  await page.evaluate(() => (window as unknown as { device: { destroy(): void } }).device.destroy());
  await expect(stage).toHaveAttribute("data-stage", "still");
  await page.waitForTimeout(500);
  expect(errors).toEqual([]);
});
