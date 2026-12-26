import { expect, test } from "@playwright/test";

const SECTIONS = ["top", "opens", "kinds", "cutout", "convert", "local", "numbers", "tools", "download"];

test("the page has one heading and its nine sections in order", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("h1")).toHaveText("Sixty small tools, one click from the clock.");
  await expect(page.locator("h1")).toBeVisible();
  const ids = await page.locator("main > section").evaluateAll((all) => all.map((s) => s.id));
  expect(ids).toEqual(SECTIONS);
});

test("the words, the tools, the numbers and the credit are in the page", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("#tools [data-tool]")).toHaveCount(60);
  const numbers = page.locator("#numbers");
  for (const words of ["0.3 s", "0.2 %", "86–97 MB", "5.5 MB"]) await expect(numbers).toContainText(words);
  await expect(page.getByRole("link", { name: "QUANT" }).first()).toHaveAttribute("href", "https://github.com/noqter/QUANT");
  await expect(page.getByRole("link", { name: "noqter" }).first()).toHaveAttribute("href", "https://github.com/noqter");
  await expect(page.locator("#download")).toContainText("60 of 103");
});

test("nothing is wider than the window", async ({ page }) => {
  await page.goto("/");
  const [content, view] = await page.evaluate(() => [
    document.documentElement.scrollWidth,
    document.documentElement.clientWidth,
  ]);
  expect(content).toBe(view);
});

test("the page asks nothing of other sites and logs no error", async ({ page, baseURL }) => {
  const outside: string[] = [];
  const errors: string[] = [];
  page.on("request", (r) => {
    if (!r.url().startsWith(baseURL!) && !/^(data|blob):/.test(r.url())) outside.push(r.url());
  });
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto("/");
  for (const id of SECTIONS) {
    await page.locator(`#${id}`).scrollIntoViewIfNeeded();
    await page.waitForTimeout(150);
  }
  expect(outside).toEqual([]);
  expect(errors).toEqual([]);
});

test("the taskbar works from the keyboard", async ({ page }, info) => {
  test.skip(info.project.name === "phone", "a phone shows only the mark, Download and the clock");
  await page.goto("/");
  const link = page.getByRole("navigation").getByRole("link", { name: "All tools" });
  await link.focus();
  await page.keyboard.press("Enter");
  await expect(page.locator("#tools")).toBeInViewport();
  await expect(page).toHaveURL(/#tools$/);
});

test("the taskbar's clock shows the visitor's own time", async ({ page }, info) => {
  test.skip(info.project.name === "no-script", "the clock needs JavaScript");
  await page.clock.setFixedTime(new Date(2026, 11, 26, 9, 41));
  await page.goto("/");
  await expect(page.getByRole("navigation").locator("time")).toContainText(/0?9:41/);
});
