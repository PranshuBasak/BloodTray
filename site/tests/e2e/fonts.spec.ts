import { expect, test } from "@playwright/test";

// On a slow line the words are there before their font. They must keep their places when it comes.
for (const path of ["/", "/about", "/privacy"]) {
  test(`nothing jumps on ${path} when the fonts arrive late`, async ({ page }, info) => {
    test.skip(info.project.name === "no-script", "the browser reports the jumps to a script");
    await page.route("**/*.woff2", async (route) => {
      await new Promise((ready) => setTimeout(ready, 1500));
      await route.continue();
    });
    await page.addInitScript(() => {
      const jumps: number[] = [];
      Object.assign(window, { jumps });
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) jumps.push((entry as PerformanceEntry & { value: number }).value);
      }).observe({ type: "layout-shift", buffered: true });
    });
    await page.goto(path);
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(500);
    expect(await page.evaluate(() => [...document.fonts].filter((f) => f.status === "loaded").length)).toBeGreaterThan(1);
    const jumps = await page.evaluate(() => (window as unknown as { jumps: number[] }).jumps);
    expect(jumps.reduce((sum, value) => sum + value, 0)).toBeLessThan(0.01);
  });
}
