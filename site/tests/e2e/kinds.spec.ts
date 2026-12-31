import { expect, test } from "@playwright/test";

const KINDS = [
  ["Images", 19],
  ["Video", 29],
  ["Audio", 19],
  ["Utilities", 24],
  ["Text", 9],
  ["Time", 3],
] as const;

test("all six kinds are named, with their number of tools", async ({ page }) => {
  await page.goto("/");
  const list = page.locator("#kinds [data-kind]");
  await expect(list).toHaveCount(6);
  for (const [i, [name, count]] of KINDS.entries()) {
    await expect(list.nth(i)).toContainText(name);
    await expect(list.nth(i)).toContainText(String(count));
  }
});

test("a name and the arrow keys bring a cover to the front", async ({ page }, info) => {
  test.skip(info.project.name === "no-script", "the carousel needs JavaScript");
  await page.goto("/");
  const front = page.locator("#kinds [data-active]");
  const names = page.locator("#kinds [data-kind]");
  await names.nth(4).click();
  await expect(front).toHaveAttribute("aria-label", /Text/);
  await expect(names.nth(4)).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("region", { name: "Six kinds of work" }).focus();
  await page.keyboard.press("ArrowLeft");
  await expect(front).toHaveAttribute("aria-label", /Utilities/);
  await page.keyboard.press("Home");
  await expect(front).toHaveAttribute("aria-label", /Images/);
  await page.keyboard.press("ArrowLeft");
  await expect(front).toHaveAttribute("aria-label", /Images/);
});

test("a drag turns the covers", async ({ page }, info) => {
  test.skip(info.project.name === "no-script", "the carousel needs JavaScript");
  await page.goto("/");
  const covers = page.getByRole("region", { name: "Six kinds of work" });
  await covers.scrollIntoViewIfNeeded();
  const box = (await covers.boundingBox())!;
  const before = await page.locator("#kinds [data-active]").getAttribute("aria-label");
  const y = box.y + box.height / 3;
  await page.mouse.move(box.x + box.width * 0.6, y);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.25, y, { steps: 12 });
  await page.mouse.up();
  await expect(page.locator("#kinds [data-active]")).not.toHaveAttribute("aria-label", before!);
});

test("a slow computer still brings the named cover to the front", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "the throttle is Chrome's own");
  await page.goto("/");
  await page.waitForTimeout(800);
  const session = await page.context().newCDPSession(page);
  await session.send("Emulation.setCPUThrottlingRate", { rate: 12 });
  const front = page.locator("#kinds [data-active]");
  for (const [i, name] of [[5, /Time/], [0, /Images/], [4, /Text/]] as const) {
    await page.locator("#kinds [data-kind]").nth(i).click();
    await page.waitForTimeout(2500);
    await expect(front).toHaveAttribute("aria-label", name);
  }
});
