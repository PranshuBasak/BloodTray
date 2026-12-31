import { expect, test } from "@playwright/test";

test("search engines and shared links get what they need", async ({ page, request }) => {
  await page.goto("/");
  await expect(page).toHaveTitle("BloodTray: 103 small tools in the Windows tray");
  const meta = (name: string) => page.locator(`meta[property="${name}"], meta[name="${name}"]`).first().getAttribute("content");
  expect((await meta("description"))!.length).toBeGreaterThan(60);
  expect(await meta("og:title")).toContain("BloodTray");
  expect(await meta("twitter:card")).toBe("summary_large_image");
  const picture = new URL((await meta("og:image"))!);
  expect(picture.origin).toBe("https://bloodtray.pranshubasak.site");
  const got = await request.get(picture.pathname);
  expect(got.status()).toBe(200);
  expect(got.headers()["content-type"]).toBe("image/png");
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", /^https:\/\/bloodtray\.pranshubasak\.site\/?$/);
  const data = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
  expect(data).toMatchObject({ "@type": "SoftwareApplication", name: "BloodTray", operatingSystem: "Windows 10, Windows 11" });
  expect(data).not.toHaveProperty("aggregateRating");
  expect(await (await request.get("/robots.txt")).text()).toContain("https://bloodtray.pranshubasak.site/sitemap.xml");
  expect(await (await request.get("/sitemap.xml")).text()).toContain("https://bloodtray.pranshubasak.site");
});

test("never do two canvases run at once", async ({ page }, info) => {
  test.skip(["still", "no-script"].includes(info.project.name), "no canvas here");
  await page.goto("/");
  await page.evaluate(() => {
    const seen = { most: 0, ran: new Set<string>() };
    Object.assign(window, { seen });
    const look = () => {
      const running = [...document.querySelectorAll("[data-stage=running]")];
      seen.most = Math.max(seen.most, running.length);
      for (const stage of running) seen.ran.add(stage.closest("section")!.id);
      requestAnimationFrame(look);
    };
    look();
  });
  await expect(page.locator("#top [data-stage]")).toHaveAttribute("data-stage", "running", { timeout: 10_000 });
  const height = await page.evaluate(() => document.documentElement.scrollHeight);
  for (let y = 0; y < height; y += 320) {
    await page.evaluate((to) => scrollTo({ top: to, behavior: "instant" }), y);
    await page.waitForTimeout(110);
  }
  const { most, ran } = await page.evaluate(() => {
    const { seen } = window as unknown as { seen: { most: number; ran: Set<string> } };
    return { most: seen.most, ran: [...seen.ran] };
  });
  expect(most).toBe(1);
  expect(ran).toEqual(["top", "opens", "convert", "local"]);
});

test("the 3D scene is not fetched before anyone scrolls", async ({ page }, info) => {
  test.skip(["still", "no-script"].includes(info.project.name), "no canvas here");
  const scripts: number[] = [];
  page.on("response", async (r) => {
    if (r.request().resourceType() === "script") scripts.push((await r.request().sizes()).responseBodySize);
  });
  await page.goto("/");
  await page.waitForTimeout(2500);
  const before = scripts.reduce((sum, size) => sum + size, 0);
  // The hero's light is part of this. The first load alone is under 220 KB.
  expect(before).toBeLessThan(320_000);
  await page.mouse.move(100, 100);
  await page.evaluate(() => scrollTo({ top: innerHeight * 0.7, behavior: "instant" }));
  await expect.poll(() => scripts.reduce((sum, size) => sum + size, 0), { timeout: 8000 }).toBeGreaterThan(before + 100_000);
});

test("every picture on the page loads", async ({ page }, info) => {
  test.skip(info.project.name === "no-script", "the same pictures");
  const lost: string[] = [];
  page.on("response", (r) => r.status() >= 400 && lost.push(`${r.status()} ${r.url()}`));
  await page.goto("/");
  const height = await page.evaluate(() => document.documentElement.scrollHeight);
  for (let y = 0; y < height; y += 600) {
    await page.evaluate((to) => scrollTo({ top: to, behavior: "instant" }), y);
    await page.waitForTimeout(80);
  }
  expect(lost).toEqual([]);
});
