import { expect, test } from "@playwright/test";

// What the independent review found on 26 December 2026.
test.use({ viewport: { width: 390, height: 664 } });

test.beforeEach(({}, info) => {
  test.skip(info.project.name !== "desktop", "they set their own window");
});

for (const [name, size] of Object.entries({
  "an iPhone 14": { width: 390, height: 664 },
  "an iPhone SE": { width: 375, height: 548 },
  "a phone on its side": { width: 844, height: 390 },
  "a page at twice its size": { width: 640, height: 360 },
})) {
  test(`on ${name} no words are cut off`, async ({ page }) => {
    await page.setViewportSize(size);
    await page.goto("/");
    // Scrolled through as a visitor does, everything must come into view at some point.
    const lost = await page.evaluate(async () => {
      const wanted = [...document.querySelectorAll("#cutout h2, #cutout-scene p, #opens h2, #opens li, #why h3, #why p, #why a, #numbers dd, #numbers tbody tr")];
      const seen = new Set<Element>();
      const bar = document.querySelector("nav")!.getBoundingClientRect().height;
      const end = document.getElementById("tools")!.offsetTop + innerHeight;
      for (let y = 0; y < end; y += 90) {
        scrollTo({ top: y, behavior: "instant" });
        await new Promise((go) => setTimeout(go, 45));
        for (const e of wanted) {
          if (seen.has(e)) continue;
          const box = e.getBoundingClientRect();
          if (box.top < 0 || box.bottom > innerHeight - bar || box.left < 0) continue;
          // What is on top at its first and last line is the element itself, so nothing clips or covers it.
          const at = (py: number) => {
            const hit = document.elementFromPoint(box.left + 6, py);
            return hit !== null && (e.contains(hit) || hit.contains(e));
          };
          const opacity = [e, e.parentElement!].every((x) => Number(getComputedStyle(x).opacity) > 0.95);
          if (opacity && at(box.top + 5) && at(box.bottom - 5)) seen.add(e);
        }
      }
      return wanted.filter((e) => !seen.has(e)).map((e) => e.textContent!.slice(0, 40));
    });
    expect(lost).toEqual([]);
  });
}

test("the green section is not cut at its end", async ({ page }) => {
  await page.goto("/");
  await page.locator("#why").scrollIntoViewIfNeeded();
  await page.waitForTimeout(300);
  await expect(page.locator("#numbers")).toHaveCSS("clip-path", "none");
});

test("without WebGL the opening is an ordinary section", async ({ page }) => {
  await page.addInitScript(() => {
    const get = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, kind: string, ...rest: unknown[]) {
      return kind.startsWith("webgl") ? null : (get as (...a: unknown[]) => unknown).call(this, kind, ...rest);
    } as typeof get;
  });
  await page.goto("/");
  await page.mouse.wheel(0, 300);
  await expect.poll(async () => (await page.locator("#opens").boundingBox())!.height, { timeout: 8000 }).toBeLessThan(1000);
});

test("when the scripts do not arrive, no empty scenes are left", async ({ page }) => {
  test.setTimeout(40_000);
  await page.route("**/_next/static/**/*.js", (route) => route.abort());
  await page.goto("/");
  await expect.poll(async () => (await page.locator("#opens").boundingBox())!.height, { timeout: 15_000 }).toBeLessThan(1000);
  expect((await page.locator("#cutout-scene").boundingBox())!.height).toBeLessThan(1000);
});

test("when the 3D scene loses its context, the still picture comes back", async ({ page }) => {
  await page.goto("/");
  await page.mouse.wheel(0, 700);
  const stage = page.locator("#opens [data-stage]");
  await expect(stage).toHaveAttribute("data-stage", "running", { timeout: 15_000 });
  await page.evaluate(() => document.querySelector<HTMLCanvasElement>("#opens canvas")!.getContext("webgl2")!.getExtension("WEBGL_lose_context")!.loseContext());
  await expect(stage).toHaveAttribute("data-stage", "still");
  await expect(stage.locator("img")).toHaveCSS("opacity", "1");
});

test("the taskbar never covers what has the keyboard's focus", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/");
  for (let i = 0; i < 60; i++) {
    await page.keyboard.press("Tab");
    const covered = () =>
      page.evaluate(() => {
        const e = document.activeElement!;
        const nav = document.querySelector("nav")!;
        const box = e.getBoundingClientRect();
        const under = !nav.contains(e) && box.height < 400 && box.bottom > nav.getBoundingClientRect().top + 1;
        return under ? e.textContent!.slice(0, 40) : null;
      });
    // The page glides to it.
    await expect.poll(covered, { message: `stop ${i}`, timeout: 2000, intervals: [30, 60, 120] }).toBe(null);
  }
});

test("a row opens for the keyboard and for a finger on a laptop with a pointer", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/");
  const row = page.locator("#tools [data-tool=qr]");
  const button = row.getByRole("button");
  await button.focus();
  await page.keyboard.press("Enter");
  await expect(button).toHaveAttribute("aria-expanded", "true");
  await expect(row.locator("img")).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(button).toHaveAttribute("aria-expanded", "false");
  await button.evaluate((e) => {
    e.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, pointerType: "touch" }));
    e.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 1 }));
  });
  await expect(button).toHaveAttribute("aria-expanded", "true");
});
