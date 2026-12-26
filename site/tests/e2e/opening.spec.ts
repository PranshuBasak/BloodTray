import { expect, type Page, test } from "@playwright/test";
import sharp from "sharp";

test.beforeEach(({}, info) => {
  test.skip(info.project.name === "no-script", "a canvas needs JavaScript");
});

/** Scrolls to this part of the scene, and lets it catch up. */
async function go(page: Page, part: number) {
  await page.evaluate((f) => {
    const scene = document.getElementById("opens")!.getBoundingClientRect();
    scrollTo({ top: scrollY + scene.top + (scene.height - innerHeight) * f, behavior: "instant" });
  }, part);
  await expect(page.locator("#opens [data-stage]")).toHaveAttribute("data-stage", "running", { timeout: 15_000 });
  await page.waitForTimeout(2000);
}

/** How much of the canvas's outermost pixels, and of its middle, is not the page's background. */
async function drawn(page: Page) {
  const png = await page.locator("#opens canvas").screenshot();
  const { data, info } = await sharp(png).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const lit = (x: number, y: number) => {
    const i = (y * info.width + x) * 3;
    return Math.abs(data[i] - 11) + Math.abs(data[i + 1] - 11) + Math.abs(data[i + 2] - 14) > 12;
  };
  let rim = 0;
  const mass = { x: 0, y: 0, n: 0 };
  for (let y = 0; y < info.height; y++) {
    for (let x = 0; x < info.width; x++) {
      if (!lit(x, y)) continue;
      if (x < 2 || y < 2 || x >= info.width - 2 || y >= info.height - 2) rim++;
      mass.x += x;
      mass.y += y;
      mass.n++;
    }
  }
  return { rim, share: mass.n / (info.width * info.height), x: mass.x / mass.n / info.width, y: mass.y / mass.n / info.height };
}

test("the mark opens the window, and all of it is in view", async ({ page }, info) => {
  test.skip(info.project.name === "still", "no canvas with reduced motion");
  await page.goto("/");
  await go(page, 0.02);
  const mark = await drawn(page);
  expect(mark.rim).toBe(0);
  expect(mark.share).toBeGreaterThan(0.02);
  await expect(page.locator("#opens")).toHaveAttribute("data-line", "0");
  await go(page, 1);
  const open = await drawn(page);
  expect(open.rim).toBe(0);
  expect(open.x).toBeCloseTo(0.5, 1);
  expect(open.y).toBeCloseTo(0.5, 1);
  await expect(page.locator("#opens")).toHaveAttribute("data-line", "2");
});

test("a new window size in the middle of the scene keeps it whole", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "a phone's window keeps its size");
  await page.goto("/");
  await go(page, 0.6);
  await page.setViewportSize({ width: 900, height: 1000 });
  await go(page, 1);
  const after = await drawn(page);
  expect(after.rim).toBe(0);
  expect(after.x).toBeCloseTo(0.5, 1);
});

test("coming back to the page finds the scene where it was", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "the same everywhere");
  await page.goto("/");
  await go(page, 1);
  await page.goto("about:blank");
  await page.goBack();
  await expect(page.locator("#opens")).toHaveAttribute("data-line", "2", { timeout: 15_000 });
});

test("with reduced motion it is an ordinary section with the open window", async ({ page }, info) => {
  test.skip(info.project.name !== "still", "for reduced motion only");
  await page.goto("/");
  const section = page.locator("#opens");
  expect((await section.boundingBox())!.height).toBeLessThan(900);
  await section.scrollIntoViewIfNeeded();
  await expect(section.locator("img")).toBeVisible();
  for (const line of await section.locator("li").all()) await expect(line).toHaveCSS("color", "rgb(182, 182, 191)");
});
