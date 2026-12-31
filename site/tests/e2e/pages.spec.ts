import { expect, test } from "@playwright/test";

const PAGES = {
  "/compare": "Beside QUANT",
  "/learn": "Learn how BloodTray is built",
  "/learn/review": "Review",
  "/learn/07-pictures": "The picture tools",
  "/about": "About BloodTray",
  "/creator": "Pranshu Basak",
  "/changelog": "What is new",
  "/contact": "Contact",
  "/privacy": "Privacy",
  "/terms": "Terms of use",
  "/cookies": "Cookies",
  "/licences": "Licences and credits",
  "/accessibility": "Accessibility",
} as const;

for (const [path, title] of Object.entries(PAGES)) {
  test(`${path} is whole`, async ({ page }) => {
    const errors: string[] = [];
    page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
    const answer = await page.goto(path);
    expect(answer!.status()).toBe(200);
    await expect(page.locator("h1")).toHaveCount(1);
    await expect(page.locator("h1")).toHaveText(title);
    await expect(page).toHaveTitle(/BloodTray/);
    expect((await page.locator('meta[name="description"]').getAttribute("content"))!.length).toBeGreaterThan(50);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", `https://bloodtray.pranshubasak.site${path}`);
    await expect(page.getByRole("navigation", { name: "Main" })).toBeVisible();
    await expect(page.locator("footer")).toContainText("Pranshu Basak");
    const [content, view] = await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
    expect(content).toBe(view);
    expect(errors).toEqual([]);
  });
}

test("the footer leads everywhere, and every inner link arrives", async ({ page, request }, info) => {
  test.skip(info.project.name !== "desktop", "the same links everywhere");
  await page.goto("/");
  const footer = page.locator("footer");
  for (const path of Object.keys(PAGES).filter((p) => !p.startsWith("/learn/"))) await expect(footer.locator(`a[href="${path}"]`)).toHaveCount(1);
  for (const link of await footer.getByRole("link", { name: "QUANT", exact: true }).all()) await expect(link).toHaveAttribute("href", "https://github.com/noqter/QUANT");
  const seen = new Set<string>();
  for (const path of ["/", ...Object.keys(PAGES)]) {
    await page.goto(path);
    for (const href of await page.locator("a[href^='/'], a[href^='#']").evaluateAll((all) => all.map((a) => (a as HTMLAnchorElement).href))) {
      const url = new URL(href);
      if (!seen.has(url.pathname)) expect((await request.get(url.pathname)).status(), href).toBe(200);
      seen.add(url.pathname);
      if (url.hash && url.pathname === new URL(page.url()).pathname) await expect(page.locator(url.hash), `${path} ${href}`).toHaveCount(1);
    }
  }
});

test("a page that is not there says so, and leads back", async ({ page }) => {
  const answer = await page.goto("/nowhere");
  expect(answer!.status()).toBe(404);
  await expect(page.locator("h1")).toHaveText("This light is off.");
  await expect(page.locator("main").getByRole("link", { name: "Back to BloodTray" })).toHaveAttribute("href", "/");
});

test("the privacy page says that the label of a link is kept", async ({ page }) => {
  await page.goto("/privacy");
  await expect(page.locator("#without-yes")).toContainText("the label of the link that brought you");
  await expect(page.locator("main")).toContainText("Last changed on 31 December 2026.");
});

test("the taskbar leads from another page to a section", async ({ page }, info) => {
  test.skip(info.project.name === "phone", "a phone shows only the mark, Download and the clock");
  await page.goto("/terms");
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "All tools" }).click();
  await expect(page.locator("#tools h2")).toBeInViewport();
});

test("the site keeps its own look", async ({ page }) => {
  await page.goto("/");
  // The lock by which a site tells Dark Reader that it is dark already.
  await expect(page.locator('head meta[name="darkreader-lock"]')).toHaveCount(1);
  await expect(page.locator('meta[name="color-scheme"]')).toHaveAttribute("content", "dark");
  const look = await page.evaluate(() => {
    const of = (selector: string, part: string) => {
      const s = getComputedStyle(document.querySelector(selector)!, part);
      return [s.backgroundColor, s.color];
    };
    return { text: of("h1", "::selection"), flood: of("#numbers h2", "::selection"), thumb: of("html", "::-webkit-scrollbar-thumb")[0], font: getComputedStyle(document.querySelector("h1")!).fontFamily };
  });
  expect(look.text).toEqual(["rgb(210, 10, 34)", "rgb(247, 247, 250)"]);
  expect(look.flood).toEqual(["rgb(247, 247, 250)", "rgb(210, 10, 34)"]);
  expect(look.thumb).toBe("rgb(210, 10, 34)");
  expect(look.font).toContain("Schibsted Grotesk");
});
