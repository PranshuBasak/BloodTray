import { expect, type Page, test } from "@playwright/test";

const SENT = "If that address may sign in, a link is on its way.";
const STALE = "This link has been used, is too old or was asked for in another browser.";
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
async function supabase(page: Page, { report = REPORT as unknown, status = 200, otp = {} as unknown, otpStatus = 200 } = {}) {
  const asked: { otp: { url: string; body: Record<string, unknown> }[]; days: unknown[] } = { otp: [], days: [] };
  const answer = { report, status };
  const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-expose-headers": "*" };
  await page.route("http://localhost:3109/**", async (route) => {
    const request = route.request();
    const json = (code: number, body: unknown, headers = {}) => route.fulfill({ status: code, headers: { ...cors, ...headers }, contentType: "application/json", body: JSON.stringify(body) });
    if (request.method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
    const { pathname } = new URL(request.url());
    if (pathname === "/auth/v1/otp") {
      asked.otp.push({ url: request.url(), body: request.postDataJSON() });
      return json(otpStatus, otp, { "x-supabase-api-version": "2024-01-01" });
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
async function signedIn(page: Page) {
  const until = Math.floor(Date.now() / 1000) + 3600;
  const user = { id: "aaaaaaaa-1111-4111-8111-111111111111", aud: "authenticated", app_metadata: {}, user_metadata: {}, created_at: "2026-12-27T00:00:00Z" };
  const session = { access_token: `${part({ alg: "HS256", typ: "JWT" })}.${part({ sub: user.id, exp: until })}.c2ln`, refresh_token: "r", token_type: "bearer", expires_in: 3600, expires_at: until, user };
  await page.addInitScript((kept) => {
    if (!sessionStorage.getItem("seeded")) localStorage.setItem("tl_admin", kept);
    sessionStorage.setItem("seeded", "1");
  }, JSON.stringify(session));
}
const form = (page: Page) => page.getByRole("button", { name: "Send me a link" });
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
  await expect(page.getByLabel("Email")).toBeVisible();
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  for (const hidden of [page.locator("footer"), page.getByRole("navigation", { name: "Main" }), page.getByRole("region", { name: "Cookie choice" })]) await expect(hidden).toHaveCount(0);
  expect(asked.days).toEqual([]);
  expect(errors).toEqual([]);
});

test("a link is sent to somebody who exists, and comes back here", async ({ page }) => {
  const { asked } = await supabase(page);
  await page.goto("/admin");
  await page.getByLabel("Email").fill("admin@example.com");
  await page.keyboard.press("Enter");
  await expect(page.getByText(SENT)).toBeVisible();
  expect(asked.otp).toHaveLength(1);
  expect(asked.otp[0].body).toMatchObject({ email: "admin@example.com", create_user: false, code_challenge: expect.any(String) });
  expect(new URL(asked.otp[0].url).searchParams.get("redirect_to")).toBe("http://localhost:3107/admin");
});

for (const [name, otpStatus, otp, said] of [
  ["an address that may not sign in is told the same", 422, { code: "otp_disabled", message: "Signups not allowed for otp" }, SENT],
  ["a third email within the hour has to wait", 429, { code: "over_email_send_rate_limit", message: "rate" }, "Supabase sends two emails an hour. Try again later."],
  ["a failure says so", 500, { code: "unexpected_failure", message: "x" }, "The link could not be sent."],
] as const) {
  test(name, async ({ page }) => {
    await supabase(page, { otp, otpStatus });
    await page.goto("/admin");
    await page.getByLabel("Email").fill("somebody@example.com");
    await form(page).click();
    await expect(page.getByText(said)).toBeVisible();
  });
}

for (const query of ["?error=access_denied&error_code=otp_expired&error_description=x", "?code=made-in-another-browser"]) {
  test(`a link that does not work says why: ${query.slice(0, 6)}`, async ({ page }) => {
    await supabase(page);
    await page.goto(`/admin${query}`);
    await expect(page.getByText(STALE)).toBeVisible();
    await expect(form(page)).toBeVisible();
    expect(new URL(page.url()).search).toBe("");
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
