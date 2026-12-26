import { createServer } from "node:http";
import { expect, type Page, test } from "@playwright/test";

// The test build sends its hits to this address (see scripts/e2e.mjs). A real server answers there, as what
// a page sends while it closes does not pass the tools that watch a page.
type Hit = Record<string, unknown>;
let hits: Hit[] = [];
let asked: string[] = [];
const server = createServer((request, response) => {
  asked.push(request.method!);
  let body = "";
  request.on("data", (part) => (body += part));
  request.on("end", () => {
    if (request.url === "/rest/v1/rpc/traylit_hit?apikey=test-key") hits.push(JSON.parse(body));
    response.writeHead(204, { "access-control-allow-origin": "*" }).end();
  });
});
test.describe.configure({ mode: "serial" });

async function count(page: Page, signs: Record<string, unknown> = {}) {
  hits = [];
  asked = [];
  await page.addInitScript((given) => {
    // The browser of a test says that it is one, and is not counted.
    for (const [name, value] of Object.entries({ webdriver: false, ...given })) Object.defineProperty(Navigator.prototype, name, { get: () => value });
  }, signs);
}

test.beforeAll(async ({}, info) => {
  if (info.project.name === "desktop") await new Promise<void>((ready) => server.listen(3109, ready));
});
test.afterAll(() => {
  server.close();
});

test.beforeEach(({}, info) => {
  test.skip(info.project.name !== "desktop", "the same everywhere");
});

test("a visit is counted with one view, its download and its end, and leaves nothing in the browser", async ({ page, context }) => {
  await count(page);
  await page.goto("/?utm_source=reddit");
  await expect.poll(() => hits.map((h) => h.name)).toEqual(["view"]);
  expect(hits[0]).toMatchObject({ path: "/", entry: true, source: "reddit", system: expect.any(String) });
  await page.locator("#download").evaluate((e) => e.scrollIntoView({ block: "center", behavior: "instant" }));
  await page.waitForTimeout(400);
  await page.locator("#download a[data-count]").evaluate((a) => {
    a.addEventListener("click", (e) => e.preventDefault());
    (a as HTMLElement).click();
  });
  await expect.poll(() => hits.map((h) => h.name)).toEqual(["view", "download"]);
  await page.locator("footer").getByRole("link", { name: "About Traylit" }).click();
  await expect.poll(() => hits.map((h) => h.name)).toEqual(["view", "download", "leave", "view"]);
  expect(hits[2]).toMatchObject({ path: "/", section: "download" });
  expect(hits[3]).toMatchObject({ path: "/about", entry: false });
  // No question before a request: each costs one trip.
  expect(new Set(asked)).toEqual(new Set(["POST"]));
  expect(await context.cookies()).toEqual([]);
  expect(await page.evaluate(() => [localStorage.length, sessionStorage.length])).toEqual([0, 0]);
});

for (const [name, signs] of Object.entries({ "Do Not Track": { doNotTrack: "1" }, "Global Privacy Control": { globalPrivacyControl: true } })) {
  test(`${name} is respected`, async ({ page }) => {
    await count(page, signs);
    await page.goto("/");
    await page.waitForTimeout(2500);
    expect(hits).toEqual([]);
  });
}

test("a visitor can opt out on the privacy page, and in again", async ({ page }) => {
  await count(page);
  await page.goto("/privacy");
  await expect.poll(() => hits.length).toBe(1);
  await page.getByRole("switch", { name: "Count my visits" }).click();
  await page.goto("/about");
  await page.waitForTimeout(2000);
  expect(hits.length).toBe(1);
  await page.goto("/privacy");
  await page.getByRole("switch", { name: "Count my visits" }).click();
  await page.goto("/about");
  await expect.poll(() => hits.at(-1)?.path).toBe("/about");
});
