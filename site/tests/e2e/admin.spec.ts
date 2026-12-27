import { expect, type Page, test } from "@playwright/test";

const REPORT = {
  now: { views: 28, downloads: 5, visitors: 2 },
  before: { views: 14, downloads: 5, visitors: 0 },
  days: Array.from({ length: 7 }, (_, i) => ({ day: `2026-12-${21 + i}`, views: i * 2, downloads: i === 6 ? 5 : 0 })),
  sources: [{ name: "linkedin", count: 9 }, { name: "producthunt", count: 4 }],
  pages: [{ name: "/", count: 20 }, { name: "/about", count: 8 }],
  countries: [{ name: "IN", visits: 2, downloads: 3 }, { name: null, visits: 0, downloads: 2 }],
  devices: [{ name: "Windows, Chrome", count: 2 }],
  versions: [{ name: "0.1.0-preview", count: 5 }],
};
const EMPTY = { now: { views: 0, downloads: 0, visitors: 0 }, before: null, days: REPORT.days.map((d) => ({ ...d, views: 0, downloads: 0 })), sources: [], pages: [], countries: [], devices: [], versions: [] };

/** Plays Supabase. Nothing in these tests leaves the computer. */
async function supabase(page: Page, { report = REPORT as unknown, status = 200, refusal = null as null | { status: number; code: string } } = {}) {
  const asked: { signIn: { url: string; body: unknown }[]; days: unknown[] } = { signIn: [], days: [] };
  const answer = { report, status };
  const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-expose-headers": "*" };
  await page.route("http://localhost:3109/**", async (route) => {
    const request = route.request();
    const json = (code: number, body: unknown, headers = {}) => route.fulfill({ status: code, headers: { ...cors, ...headers }, contentType: "application/json", body: JSON.stringify(body) });
    if (request.method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
    const { pathname } = new URL(request.url());
    if (pathname === "/auth/v1/token") {
      asked.signIn.push({ url: request.url(), body: request.postDataJSON() });
      return refusal ? json(refusal.status, { code: refusal.code, message: "no" }, { "x-supabase-api-version": "2024-01-01" }) : json(200, sessionNow());
    }
    if (pathname === "/rest/v1/rpc/admin_report") {
      expect(request.headers().authorization).toMatch(/^Bearer .+/);
      asked.days.push(request.postDataJSON().days);
      return answer.status === 0 ? route.abort() : json(answer.status, answer.report);
    }
    return json(200, {});
  });
  return { asked, answer };
}

const part = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
function sessionNow() {
  const until = Math.floor(Date.now() / 1000) + 3600;
  const user = { id: "aaaaaaaa-1111-4111-8111-111111111111", aud: "authenticated", app_metadata: {}, user_metadata: {}, created_at: "2026-12-27T00:00:00Z" };
  return { access_token: `${part({ alg: "HS256", typ: "JWT" })}.${part({ sub: user.id, exp: until })}.c2ln`, refresh_token: "r", token_type: "bearer", expires_in: 3600, expires_at: until, user };
}
async function signedIn(page: Page) {
  await page.addInitScript((kept) => {
    if (!sessionStorage.getItem("seeded")) localStorage.setItem("tl_admin", kept);
    sessionStorage.setItem("seeded", "1");
  }, JSON.stringify(sessionNow()));
}
const form = (page: Page) => page.getByRole("button", { name: "Sign in" });
const figure = (page: Page, name: string) => page.locator("dl > div").filter({ has: page.locator("dt", { hasText: name }) });

test.beforeEach(({}, info) => {
  test.skip(info.project.name === "no-script" || info.project.name === "still", "the same as on the desktop");
});

test("signed out, there is a form and nothing is asked for", async ({ page }) => {
  const { asked } = await supabase(page);
  const errors: string[] = [];
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await page.goto("/admin");
  await expect(form(page)).toBeVisible();
  await expect(page.getByLabel("Email")).toHaveAttribute("autocomplete", "username");
  await expect(page.getByLabel("Password")).toHaveAttribute("type", "password");
  await expect(page.locator("main")).not.toContainText(/sign up|create an account|link/i);
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  for (const hidden of [page.locator("footer"), page.getByRole("navigation", { name: "Main" }), page.getByRole("region", { name: "Cookie choice" })]) await expect(hidden).toHaveCount(0);
  expect(asked.days).toEqual([]);
  expect(errors).toEqual([]);
});

async function fill(page: Page) {
  await page.getByLabel("Email").fill("admin@example.com");
  await page.getByLabel("Password").fill("the right one");
  await page.keyboard.press("Enter");
}

test("the email and the password open the numbers, and this browser remembers", async ({ page }) => {
  const { asked } = await supabase(page);
  await page.goto("/admin");
  await fill(page);
  await expect(figure(page, "Page views")).toContainText("28");
  expect(asked.signIn).toHaveLength(1);
  expect(new URL(asked.signIn[0].url).searchParams.get("grant_type")).toBe("password");
  expect(asked.signIn[0].body).toMatchObject({ email: "admin@example.com", password: "the right one" });
  expect(page.url()).toBe("http://localhost:3107/admin");
  await page.reload();
  await expect(figure(page, "Page views")).toContainText("28");
  expect(asked.signIn).toHaveLength(1);
});

for (const [name, refusal, said] of [
  ["a wrong password", { status: 400, code: "invalid_credentials" }, "The email or the password is wrong."],
  ["too many tries", { status: 429, code: "over_request_rate_limit" }, "Too many tries. Wait a few minutes."],
  ["a failure", { status: 500, code: "unexpected_failure" }, "Signing in did not work."],
] as const) {
  test(`${name} is said, and can be corrected`, async ({ page }) => {
    await supabase(page, { refusal });
    await page.goto("/admin");
    await fill(page);
    await expect(page.getByText(said)).toBeVisible();
    await expect(form(page)).toBeEnabled();
    await expect(page.getByLabel("Email")).toHaveValue("admin@example.com");
  });
}

test("signed in, the numbers are there, for the time that is chosen", async ({ page }) => {
  await signedIn(page);
  const { asked } = await supabase(page);
  await page.goto("/admin");
  await expect(figure(page, "Page views")).toContainText("28");
  await expect(figure(page, "Page views")).toContainText("+100 %");
  await expect(figure(page, "Download clicks")).toContainText("no change");
  await expect(figure(page, "Clicks per 100 views")).toContainText("17.9");
  await expect(figure(page, "Accepted cookies")).toContainText("2");
  await expect(page.getByRole("table", { name: "Where people came from" }).getByRole("row", { name: /linkedin/ })).toContainText("9");
  await expect(page.getByRole("table", { name: "Countries" }).getByRole("row", { name: /India/ })).toContainText("3");
  await expect(page.getByRole("table", { name: "Countries" })).toContainText("Unknown");
  await expect(page.getByRole("table", { name: "Downloads by version" })).toContainText("0.1.0-preview");
  await expect(page.getByRole("button", { name: "7 days" })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "30 days" }).click();
  await expect(page.getByRole("button", { name: "30 days" })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "All" }).click();
  await expect.poll(() => asked.days).toEqual([7, 30, null]);
});

test("a chart can be read with the pointer, the keyboard and a screen reader", async ({ page }) => {
  await signedIn(page);
  await supabase(page);
  await page.goto("/admin");
  const chart = page.getByRole("group", { name: "Page views by day" });
  await expect(chart).toContainText("Most: 12 on 27 Dec");
  await chart.locator("[data-bar]").nth(2).hover();
  await expect(chart).toContainText("23 Dec: 4");
  await page.mouse.move(0, 0);
  const plot = chart.locator("[tabindex='0']");
  await plot.focus();
  await page.keyboard.press("End");
  await page.keyboard.press("ArrowLeft");
  await expect(chart).toContainText("26 Dec: 10");
  await expect(chart.getByRole("row", { name: "26 Dec 10" })).toBeAttached();
});

test("a long time is drawn week by week", async ({ page }) => {
  await signedIn(page);
  const days = Array.from({ length: 70 }, (_, i) => ({ day: new Date(Date.UTC(2026, 9, 19) + i * 864e5).toISOString().slice(0, 10), views: i === 0 ? 9 : 1, downloads: 0 }));
  await supabase(page, { report: { ...REPORT, days } });
  await page.goto("/admin");
  const chart = page.getByRole("group", { name: "Page views by week" });
  await expect(chart).toContainText("Most: 15 in the week of 19 Oct");
  await expect(chart.locator("[data-bar]")).toHaveCount(10);
  await expect(page.getByRole("group", { name: "Download clicks by week" })).toContainText("Nothing yet");
});

test("a quiet time is zeros, and no broken number", async ({ page }) => {
  await signedIn(page);
  await supabase(page, { report: EMPTY });
  await page.goto("/admin");
  await expect(figure(page, "Page views")).toContainText("0");
  await expect(figure(page, "Clicks per 100 views")).toContainText("–");
  await expect(page.getByText("Nothing yet").first()).toBeVisible();
  await expect(page.locator("main")).not.toContainText(/NaN|Infinity|undefined|null/);
});

test("another account is told so, and can leave", async ({ page }) => {
  await signedIn(page);
  await supabase(page, { status: 403, report: { code: "42501" } });
  await page.goto("/admin");
  await expect(page.getByText("This account cannot see the numbers.")).toBeVisible();
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(form(page)).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem("tl_admin"))).toBeNull();
});

test("a sign-in that ran out leads back to the form", async ({ page }) => {
  await signedIn(page);
  await supabase(page, { status: 401, report: {} });
  await page.goto("/admin");
  await expect(form(page)).toBeVisible();
});

test("without a connection it can be tried again", async ({ page }) => {
  await signedIn(page);
  const { answer } = await supabase(page, { status: 0 });
  await page.goto("/admin");
  await expect(page.getByText("The numbers did not come.")).toBeVisible();
  answer.status = 200;
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(figure(page, "Page views")).toContainText("28");
});

test("nothing runs out of the page on a small phone", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 700 });
  await signedIn(page);
  await supabase(page);
  await page.goto("/admin");
  await expect(figure(page, "Page views")).toContainText("28");
  const [content, view] = await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
  expect(content).toBe(view);
});

test("no page and no sitemap tells of it", async ({ request }, info) => {
  test.skip(info.project.name !== "desktop", "the same everywhere");
  for (const path of ["/", "/about", "/privacy", "/cookies", "/contact", "/sitemap.xml", "/robots.txt"]) expect(await (await request.get(path)).text(), path).not.toMatch(/["'/]admin["'?#<]/);
});
