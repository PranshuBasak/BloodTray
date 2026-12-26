import { expect, type Page, test } from "@playwright/test";
import sharp from "sharp";

test.beforeEach(({}, info) => {
  test.skip(info.project.name === "no-script", "these need JavaScript");
});

async function go(page: Page, id: string, part: number) {
  await page.evaluate(
    ([name, f]) => {
      const box = document.getElementById(name as string)!.getBoundingClientRect();
      scrollTo({ top: scrollY + box.top + (box.height - innerHeight) * (f as number), behavior: "instant" });
    },
    [id, part],
  );
  await page.waitForTimeout(1500);
}

test("the photo opens around the bird, and its background goes again", async ({ page }, info) => {
  test.skip(info.project.name === "still", "no scene with reduced motion");
  await page.goto("/");
  await page.waitForTimeout(800);
  /** How light the picture is at its top left, where there is only background. */
  const corner = async () => {
    const box = (await page.locator("#cutout .reveal-box").boundingBox())!;
    const view = page.viewportSize()!;
    const at = { x: Math.max(0, box.x) + 10, y: Math.max(0, box.y) + 10, width: 30, height: 30 };
    expect(at.x).toBeLessThan(view.width);
    const { channels } = await sharp(await page.screenshot({ clip: at })).stats();
    return channels[0].mean;
  };
  const scene = "cutout-scene";
  await go(page, scene, 0);
  expect(await corner()).toBeLessThan(20);
  await go(page, scene, 0.55);
  expect(await corner()).toBeGreaterThan(90);
  await go(page, scene, 1);
  expect(await corner()).toBeLessThan(20);
  await expect(page.locator("#cutout h2")).toHaveCSS("opacity", "1");
});

test("the bird is whole and the words are clear of it", async ({ page }) => {
  await page.goto("/");
  await go(page, "cutout-scene", 1);
  const words = (await page.locator("#cutout h2").boundingBox())!;
  const box = (await page.locator("#cutout .reveal-box").boundingBox())!;
  // The bird is from 22 to 52 % of the photo's width, and from 29 to 85 % of its height.
  const bird = { left: box.x + box.width * 0.22, right: box.x + box.width * 0.52, top: box.y + box.height * 0.29, bottom: box.y + box.height * 0.85 };
  expect(bird.left).toBeGreaterThanOrEqual(0);
  expect(bird.right).toBeLessThanOrEqual(page.viewportSize()!.width);
  expect(words.x > bird.right || words.y > bird.bottom || words.y + words.height < bird.top).toBe(true);
});

test("the comparison answers the pointer and the arrow keys", async ({ page }) => {
  await page.goto("/");
  const slider = page.getByRole("slider", { name: /JPEG/ });
  await slider.scrollIntoViewIfNeeded();
  await expect(slider).toHaveAttribute("aria-valuenow", "50");
  await slider.focus();
  await page.keyboard.press("ArrowRight");
  await expect.poll(async () => Number(await slider.getAttribute("aria-valuenow"))).toBeGreaterThan(50);
  const box = (await slider.boundingBox())!;
  await slider.click({ position: { x: box.width * 0.2, y: box.height / 2 } });
  await expect(slider).toHaveAttribute("aria-valuenow", "20");
});

test("a press turns the file into the next format", async ({ page }) => {
  await page.goto("/");
  const picture = page.getByRole("button", { name: /next format/ });
  const name = page.locator("#convert [data-file]");
  await picture.scrollIntoViewIfNeeded();
  await expect(name).toContainText("coast.png");
  await picture.click();
  await expect(name).toContainText("coast.jpg");
  await picture.focus();
  await page.keyboard.press("Enter");
  await expect(name).toContainText("coast.webp");
  for (let i = 0; i < 5; i++) await picture.click({ delay: 0 });
  await expect(name.locator("[aria-hidden]")).toHaveText("coast.tga");
});

test("a press sends a wave through the picture", async ({ page }, info) => {
  test.skip(info.project.name === "still", "no waves with reduced motion");
  await page.goto("/");
  const stage = page.locator("#convert [data-stage]");
  await page.locator("#convert").evaluate((e) => e.scrollIntoView({ block: "center", behavior: "instant" }));
  await expect(stage).toHaveAttribute("data-stage", "running", { timeout: 10_000 });
  await page.waitForTimeout(1200);
  const canvas = page.locator("#convert canvas");
  const calm = await canvas.screenshot();
  expect((await canvas.screenshot()).equals(calm)).toBe(true);
  await page.getByRole("button", { name: /next format/ }).click();
  await page.waitForTimeout(250);
  expect((await canvas.screenshot()).equals(calm)).toBe(false);
  await page.mouse.move(2, 2);
  await page.waitForTimeout(3000);
  expect((await canvas.screenshot()).equals(calm)).toBe(true);
});
