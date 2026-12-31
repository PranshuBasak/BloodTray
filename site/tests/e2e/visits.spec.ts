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
    if (request.url === "/rest/v1/rpc/track?apikey=test-key") hits.push(JSON.parse(body));
    response.writeHead(204, { "access-control-allow-origin": "*" }).end();
  });
});
test.describe.configure({ mode: "serial" });
// Everywhere else the tests come as somebody who has chosen already.
test.use({ storageState: { cookies: [], origins: [] } });

const UUID = /^[0-9a-f-]{36}$/;
const names = () => hits.map((h) => h.name);
const note = (page: Page) => page.getByRole("region", { name: "Cookie choice" });
const cookies = async (page: Page) => (await page.context().cookies()).map((c) => c.name).sort();

async function visit(page: Page, path: string, signs: Record<string, unknown> = {}) {
  hits = [];
  asked = [];
  await page.addInitScript((given) => {
    // The browser of a test says that it is one, and is not counted.
    for (const [name, value] of Object.entries({ webdriver: false, ...given })) Object.defineProperty(Navigator.prototype, name, { get: () => value });
  }, signs);
  await page.goto(path);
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

test("before a choice only the page is counted, and no cookie is set", async ({ page }) => {
  await visit(page, "/?utm_source=reddit");
  await expect(note(page)).toBeVisible();
  await expect.poll(() => hits).toEqual([{ name: "page_view", path: "/", source: "reddit" }]);
  expect(await cookies(page)).toEqual([]);
  // No question before a request: each costs one trip.
  expect(new Set(asked)).toEqual(new Set(["POST"]));
});

test("after a yes the visit is one session, from page to page, with its download", async ({ page }) => {
  await visit(page, "/?utm_source=reddit");
  await expect.poll(names).toEqual(["page_view"]);
  await note(page).getByRole("button", { name: "Accept all" }).click();
  await expect(note(page)).toBeHidden();
  await expect.poll(names).toEqual(["page_view", "consent_given"]);
  expect(hits[1]).toMatchObject({ path: "/", fresh: true, visitor: expect.stringMatching(UUID), session: expect.stringMatching(UUID), details: { utm_source: "reddit", device_type: "desktop" } });
  expect(await cookies(page)).toEqual(["tl_consent", "tl_sid", "tl_vid"]);

  await page.locator("#download").evaluate((e) => e.scrollIntoView({ block: "center", behavior: "instant" }));
  await page.waitForTimeout(400);
  await page.locator("#download a[data-track]").first().evaluate((a) => {
    a.addEventListener("click", (e) => e.preventDefault());
    (a as HTMLElement).click();
  });
  await page.locator("footer").getByRole("link", { name: "About BloodTray" }).click();
  await expect.poll(names).toEqual(["page_view", "consent_given", "download_click", "page_leave", "page_view"]);
  expect(hits[3]).toMatchObject({ path: "/", props: { section: "download", scroll: expect.any(Number) } });
  expect(hits[4]).toMatchObject({ path: "/about", fresh: false });
  // The label belongs to the first page only.
  expect(hits.map((h) => h.source)).toEqual(["reddit", undefined, undefined, undefined, undefined]);
  expect(new Set(hits.slice(1).map((h) => `${h.visitor} ${h.session}`)).size).toBe(1);
  await expect(note(page)).toHaveCount(0);
});

test("after a no nothing but the page is counted, and it is not asked again", async ({ page }) => {
  await visit(page, "/about");
  await note(page).getByRole("button", { name: "Essential only" }).click();
  await expect(note(page)).toBeHidden();
  await page.locator("footer").getByRole("link", { name: "The creator" }).click();
  await expect.poll(() => hits).toEqual([{ name: "page_view", path: "/about" }, { name: "page_view", path: "/creator" }]);
  await expect(note(page)).toHaveCount(0);
  expect(await cookies(page)).toEqual(["tl_consent"]);
});

for (const [name, signs] of Object.entries({ "Do Not Track": { doNotTrack: "1" }, "Global Privacy Control": { globalPrivacyControl: true } })) {
  test(`${name} is a no, without a question`, async ({ page }) => {
    await visit(page, "/", signs);
    await expect.poll(() => hits).toEqual([{ name: "page_view", path: "/" }]);
    await expect(note(page)).toHaveCount(0);
    expect(await cookies(page)).toEqual([]);
  });
}

test("the yes can be taken back on the cookies page, which forgets the visitor", async ({ page }) => {
  await visit(page, "/about");
  await note(page).getByRole("button", { name: "Accept all" }).click();
  await expect.poll(() => cookies(page)).toEqual(["tl_consent", "tl_sid", "tl_vid"]);
  await page.locator("footer").getByRole("link", { name: "Cookie settings" }).click();
  const choice = page.getByRole("switch", { name: "Record my visits" });
  await expect(choice).toBeChecked();
  await choice.click();
  await expect(choice).not.toBeChecked();
  expect(await cookies(page)).toEqual(["tl_consent"]);
  await page.locator("footer").getByRole("link", { name: "About BloodTray" }).click();
  await expect.poll(() => hits.at(-1)).toEqual({ name: "page_view", path: "/about" });
});

test("the browser in which the admin is signed in is not counted, and neither is the admin page", async ({ page }) => {
  await visit(page, "/admin");
  await expect(page.getByRole("button", { name: "Sign in", exact: true })).toBeVisible();
  await page.evaluate(() => localStorage.setItem("tl_admin", "{}"));
  await page.goto("/about");
  await page.waitForTimeout(3500); // A page is counted within three seconds.
  expect(hits).toEqual([]);
  await page.evaluate(() => localStorage.removeItem("tl_admin"));
  await page.goto("/about");
  await expect.poll(() => hits).toEqual([{ name: "page_view", path: "/about" }]);
});

test("the question can be answered with the keyboard, and does not cover the bar", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 548 });
  await visit(page, "/");
  const box = (await note(page).boundingBox())!;
  const bar = (await page.getByRole("navigation", { name: "Main" }).boundingBox())!;
  expect(box.y + box.height).toBeLessThanOrEqual(bar.y);
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.y).toBeGreaterThanOrEqual(0);
  await note(page).getByRole("button", { name: "Essential only" }).focus();
  await page.keyboard.press("Enter");
  await expect(note(page)).toBeHidden();
});
