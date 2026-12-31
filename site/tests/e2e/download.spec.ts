import { expect, test } from "@playwright/test";
import release from "../../content/release.json" with { type: "json" };

const WINDOWS = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/143.0 Safari/537.36";
const MAC = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.0 Safari/605.1.15";

test.describe("on Windows", () => {
  test.use({ userAgent: WINDOWS });

  test("the button gives the setup, with its size and checksum, and the zip is beside it", async ({ page }) => {
    await page.goto("/");
    const section = page.locator("#download");
    if (release) {
      await expect(section.getByRole("link", { name: /Download BloodTray/ })).toHaveAttribute("href", release.url);
      expect(release.url).toMatch(/-setup\.exe$/);
      await expect(section).toContainText(release.sha256);
      await expect(section.getByRole("link", { name: "zip" })).toHaveAttribute("href", release.zip.url);
      await expect(section.getByRole("link", { name: "GitHub" })).toHaveAttribute("href", release.page);
    } else {
      await expect(section).toContainText("The first preview comes out soon.");
    }
  });

  test("the questions open and close, from the keyboard too", async ({ page }, info) => {
    await page.goto("/");
    const question = page.locator("#questions summary", { hasText: "Is it free?" });
    const answer = page.getByText("It is open source under the MIT licence.");
    await expect(answer).toBeHidden();
    await question.click();
    await expect(answer).toBeVisible();
    if (info.project.name === "no-script") return;
    await question.focus();
    await page.keyboard.press("Enter");
    await expect(answer).toBeHidden();
  });
});

test.describe("on a Mac", () => {
  test.use({ userAgent: MAC });

  test("the page says it is for Windows, and copies its link", async ({ page, context, baseURL }, info) => {
    test.skip(info.project.name === "no-script" || !release, "needs JavaScript and a release");
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.goto("/");
    const section = page.locator("#download");
    await expect(section).toContainText("BloodTray is for Windows 10 and 11.");
    await expect(section.getByRole("link", { name: /Download BloodTray/ })).toHaveCount(0);
    await section.getByRole("button", { name: "Copy the link for later" }).click();
    await expect(section.getByRole("button", { name: "Copied" })).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(`${baseURL}/`);
  });
});

test("pictures follow the pointer, at most twelve, and none is left behind", async ({ page }, info) => {
  await page.goto("/");
  const trail = page.locator("[data-trail] img");
  if (info.project.name !== "desktop") {
    if (info.project.name !== "no-script") await page.waitForTimeout(800);
    for (const picture of await trail.all()) await expect(picture).toHaveCSS("opacity", "0");
    return;
  }
  await page.locator("#download").evaluate((e) => e.scrollIntoView({ block: "start", behavior: "instant" }));
  await page.waitForTimeout(800);
  for (let i = 0; i < 60; i++) await page.mouse.move(60 + ((i * 97) % 1100), 60 + ((i * 53) % 220), { steps: 2 });
  const seen = await trail.evaluateAll((all) => all.filter((e) => Number(getComputedStyle(e).opacity) > 0.05).length);
  expect(seen).toBeGreaterThan(2);
  expect(await trail.count()).toBeLessThanOrEqual(12);
  await page.waitForTimeout(2600);
  const left = await trail.evaluateAll((all) => all.filter((e) => Number(getComputedStyle(e).opacity) > 0.01).length);
  expect(left).toBe(0);
});
