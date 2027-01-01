import { expect, type Page, test } from "@playwright/test";

const step = (page: Page) => page.locator(".learn-step:visible");
const slide = (page: Page, name: string, value: number) => page.getByRole("slider", { name }).fill(String(value));

test.describe("the course", () => {
  test.skip(({ javaScriptEnabled }) => javaScriptEnabled === false, "needs JavaScript");

  test("an experiment opens after a guess and answers to what is done", async ({ page }) => {
    await page.goto("/learn/12-live-sound#ten-milliseconds");
    await expect(page.getByText("A deadline every ten milliseconds")).toHaveCount(0);
    await page.getByRole("button", { name: "No, there is plenty of time" }).click();
    await expect(step(page).getByText("Not this time.")).toBeVisible();
    const lab = page.locator(".learn-viz:visible");
    await expect(lab).toContainText("Every block is in time");
    await slide(page, "Every 15th block", 30);
    await expect(lab).toContainText("blocks come too late");
    await slide(page, "Kept ready", 3);
    await expect(lab).toContainText("Every block is in time");
  });

  test("a function runs line by line, from the keyboard too", async ({ page }) => {
    await page.goto("/learn/01-blood-from-zero#watch-a-function-run");
    await page.getByRole("button", { name: "Skip the guess" }).click();
    const lab = page.locator(".learn-viz:visible");
    await lab.getByLabel("Your text").fill("a  b");
    const next = lab.getByRole("button", { name: "Next state" });
    await next.focus();
    while (await next.isEnabled()) await page.keyboard.press("Enter");
    await expect(lab).toContainText("The last line is the result: 2.");
  });

  test("a trick address is refused", async ({ page }) => {
    await page.goto("/learn/13-online#an-address-from-a-stranger");
    const lab = page.locator(".learn-viz:visible");
    await expect(lab).toContainText("Taken.");
    await lab.getByRole("button", { name: "Another trick" }).click();
    await expect(lab).toContainText("Refused.");
  });

  test("a wrong answer comes back in the review, and is kept in this browser", async ({ page }) => {
    await page.goto("/learn/review");
    await expect(page.getByText("Nothing to review")).toBeVisible();
    await page.goto("/learn/12-live-sound#ten-milliseconds");
    await step(page).getByRole("radio", { name: "Yes, the average is fine" }).check();
    await step(page).getByRole("button", { name: "Check", exact: true }).click();
    await expect(step(page).getByText("Not quite")).toBeVisible();

    await page.goto("/learn");
    await page.getByRole("link", { name: "Review 1 question" }).click();
    await expect(page.getByText("The last one")).toBeVisible();
    await page.getByRole("radio", { name: "No, each of these times you hear a gap" }).check();
    await page.getByRole("button", { name: "Check", exact: true }).click();
    await expect(page.getByText("Correct", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Finish" }).click();
    await expect(page.getByText("Done: 1 of 1 right")).toBeVisible();
    await page.reload();
    await expect(page.getByText(/The next question comes back on/)).toBeVisible();
  });
});

test("the comparison shows both apps, tool by tool", async ({ page }, info) => {
  test.skip(info.project.name === "no-script", "needs JavaScript");
  await page.goto("/compare");
  await page.getByRole("searchbox").or(page.getByPlaceholder("Find a tool")).first().fill("Blur");
  await page.getByRole("button", { name: "Blur image" }).click();
  await expect(page.locator("section:has(#by-tool)")).toContainText("How long it takes");
  const shown = page.locator("section:has(#by-tool) img");
  for (const src of [/quant.*blur/, /shots.*blur/]) await expect.poll(() => shown.evaluateAll((all, s) => all.some((i) => new RegExp(s).test((i as HTMLImageElement).currentSrc) && (i as HTMLImageElement).naturalWidth > 0), src.source)).toBe(true);
});

test("a lesson can be read without JavaScript", async ({ page }, info) => {
  test.skip(info.project.name !== "no-script", "the others have JavaScript");
  await page.goto("/learn/09-files");
  for (const text of ["Whatever is not known for sure is refused", "first write down what you are going to do"]) await expect(page.getByText(text)).toBeVisible();
});
