import { expect, test } from "@playwright/test";
import sharp from "sharp";

const centre = (e: Element) => e.scrollIntoView({ block: "center", behavior: "instant" });
const top = (e: Element) => e.scrollIntoView({ block: "start", behavior: "instant" });

test("the lighthouse stands in dots, and none is cut by the frame", async ({ page }, info) => {
  test.skip(["still", "no-script"].includes(info.project.name), "no canvas here");
  await page.goto("/");
  await page.locator("#local").evaluate(centre);
  const stage = page.locator("#local [data-stage]");
  await expect(stage).toHaveAttribute("data-stage", "running", { timeout: 10_000 });
  await page.waitForTimeout(1300);
  // Push dots towards the edges.
  const box = (await stage.boundingBox())!;
  await page.mouse.move(box.x + 30, 200);
  await page.mouse.move(box.x + 24, 210, { steps: 5 });
  await page.waitForTimeout(500);
  const png = await stage.evaluate(async (e) => {
    const canvas = e.querySelector("canvas")!;
    await new Promise(requestAnimationFrame);
    const copy = document.createElement("canvas");
    copy.width = canvas.width;
    copy.height = canvas.height;
    copy.getContext("2d")!.drawImage(canvas, 0, 0);
    return copy.toDataURL("image/png").split(",")[1];
  });
  const { data, info: size } = await sharp(Buffer.from(png, "base64")).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  let rim = 0;
  let lit = 0;
  for (let y = 0; y < size.height; y++) {
    for (let x = 0; x < size.width; x++) {
      const i = (y * size.width + x) * 3;
      const bright = data[i] + data[i + 1] + data[i + 2] > 36 + 14;
      if (bright) lit++;
      if (bright && (x === 0 || y === 0 || x === size.width - 1 || y === size.height - 1)) rim++;
    }
  }
  expect(rim).toBe(0);
  expect(lit / (size.width * size.height)).toBeGreaterThan(0.03);
});

test("the photo is there without a canvas", async ({ page }, info) => {
  test.skip(!["still", "no-script"].includes(info.project.name), "for pages without a canvas");
  await page.goto("/");
  await expect(page.locator("#local img")).toBeVisible();
});

test("the chart is a table too, and its numbers add up", async ({ page }) => {
  await page.goto("/");
  const rows = page.locator("#numbers tbody tr");
  await expect(rows).toHaveCount(6);
  let done = 0;
  let all = 0;
  for (const row of await rows.all()) {
    const [a, b] = (await row.locator("td:not([aria-hidden])").allTextContents()).map((t) => Number(t.replace("of ", "")));
    expect(a).toBeLessThanOrEqual(b);
    done += a;
    all += b;
  }
  expect([done, all]).toEqual([60, 103]);
});

test("the page around the numbers turns green, and dark again", async ({ page }) => {
  await page.goto("/");
  await page.locator("#numbers").evaluate(top);
  await expect(page.locator("#numbers")).toHaveCSS("background-color", "rgb(96, 229, 160)");
  await expect(page.locator("#numbers h2")).toHaveCSS("color", "rgb(11, 11, 14)");
});
