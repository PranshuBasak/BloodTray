import { expect, test } from "@playwright/test";

const top = (e: Element) => e.scrollIntoView({ block: "start", behavior: "instant" });

test.beforeEach(({}, info) => {
  test.skip(info.project.name === "no-script", "the list is there, but does not answer");
});

test("typing and the groups narrow the list", async ({ page }) => {
  await page.goto("/");
  const rows = page.locator("#tools [data-tool]");
  const field = page.getByRole("searchbox", { name: "Find a tool" });
  await field.fill("jpeg");
  await expect(rows).toHaveCount(1);
  await field.fill("zzz");
  await expect(rows).toHaveCount(0);
  await expect(page.locator("#tools")).toContainText("No tool with that name yet.");
  await field.fill("");
  await page.locator("#tools label", { hasText: "Audio" }).click();
  await expect(rows).toHaveCount(10);
  await page.locator("#tools label", { hasText: /^All$/ }).click();
  await expect(rows).toHaveCount(60);
});

test("the planned tools join the list, marked and without a picture", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("switch", { name: /planned/ }).click();
  const rows = page.locator("#tools [data-tool]");
  await expect(rows).toHaveCount(103);
  await expect(rows.filter({ hasText: "Soon" })).toHaveCount(43);
});

test("a row under the pointer shows its tool", async ({ page }, info) => {
  test.skip(info.project.name === "phone", "a phone has no pointer");
  await page.goto("/");
  await page.locator("#tools ul").evaluate(top);
  const rows = page.locator("#tools [data-tool]");
  const preview = page.locator("[data-preview]");
  await rows.nth(1).hover();
  await expect(preview).toHaveAttribute("data-preview", (await rows.nth(1).getAttribute("data-tool"))!);
  await expect(preview).toHaveCSS("opacity", "1");
  // Quickly over many rows: the last one counts.
  for (let i = 2; i < 10; i++) await rows.nth(i).hover({ force: true });
  await expect(preview).toHaveAttribute("data-preview", (await rows.nth(9).getAttribute("data-tool"))!);
  await page.waitForTimeout(700);
  const box = (await preview.boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.y + box.height).toBeLessThanOrEqual(800 - 56 + 1);
  await page.mouse.move(640, 5);
  await page.locator("#tools h2").evaluate(top);
  await page.mouse.move(640, 60);
  await expect(preview).toHaveCSS("opacity", "0");
});

test("a row with the keyboard's focus shows its tool", async ({ page }, info) => {
  test.skip(info.project.name === "phone", "a phone has no keyboard");
  await page.goto("/");
  const row = page.locator("#tools [data-tool=qr]");
  await row.getByRole("button").focus();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Shift+Tab");
  await expect(page.locator("[data-preview]")).toHaveAttribute("data-preview", "qr");
  await expect(page.locator("[data-preview]")).toHaveCSS("opacity", "1");
});

test("on a phone a tap opens the picture under its row, and another closes it", async ({ page }, info) => {
  test.skip(info.project.name !== "phone", "for touch only");
  await page.goto("/");
  const row = page.locator("#tools [data-tool=qr]");
  await row.getByRole("button").tap();
  await expect(row.locator("img")).toBeVisible();
  await expect(page.locator("[data-preview]")).toHaveCSS("opacity", "0");
  await row.getByRole("button").tap();
  await expect(row.locator("img")).toHaveCount(0);
});
