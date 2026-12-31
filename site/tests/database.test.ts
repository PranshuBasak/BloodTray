import { readdirSync, readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, test } from "vitest";
import { detailsOf, hit } from "@/lib/track";

// supabase/migrations in a real Postgres, with stand-ins for what only Supabase has.
const folder = new URL("../supabase/migrations/", import.meta.url);
const setup = readdirSync(folder)
  .sort()
  .map((name) => readFileSync(new URL(name, folder), "utf8"))
  .join("\n")
  .replace(/create extension[^;]*pg_cron[^;]*;/, "");
const db = new PGlite();
const V = "11111111-1111-4111-8111-111111111111";
const S = "22222222-2222-4222-8222-222222222222";
const HEADERS = { "x-forwarded-for": "203.0.113.7, 10.0.0.1", "cf-ipcountry": "IN", "user-agent": "Mozilla/5.0 Chrome/143.0" };

async function send(body: unknown, headers: Record<string, string> = HEADERS, role = "anon") {
  await db.query("select set_config('request.headers', $1, false)", [JSON.stringify(headers)]);
  await db.exec(`set role ${role}`);
  try {
    await db.query("select public.track($1)", [typeof body === "string" ? body : JSON.stringify(body)]);
  } finally {
    await db.exec("reset role");
  }
}
const all = async (sql: string) => (await db.query<Record<string, unknown>>(sql)).rows;
const count = async (table: string) => Number((await all(`select count(*) as n from public.${table}`))[0].n);
const details = detailsOf({
  url: "https://bloodtray.pranshubasak.site/?utm_source=reddit",
  referrer: "https://www.reddit.com/r/windows",
  agent: HEADERS["user-agent"],
  languages: ["en-IN"],
  timezone: "Asia/Kolkata",
  screen: [1920, 1080],
  viewport: [1536, 730],
  pixelRatio: 1.25,
  light: false,
  still: false,
  cores: 12,
  memory: 8,
  connection: "4g",
  touch: false,
});

beforeAll(async () => {
  await db.exec(`
    create role anon; create role authenticated; create role service_role;
    create schema cron; create function cron.schedule(text, text, text) returns bigint language sql as 'select 1::bigint';
    create schema auth; create table auth.users (id uuid primary key); grant usage on schema auth to anon, authenticated;
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
    create schema storage; create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
    alter default privileges in schema public grant all on tables to anon, authenticated;
    alter default privileges in schema public grant execute on functions to anon, authenticated;
    grant usage on schema public to anon, authenticated;`);
  await db.exec(setup);
  await db.exec(`insert into public.releases (version, file_name, url, size_bytes, sha256, is_latest)
    values ('0.1.0-preview', 'a.zip', 'https://x/a.zip', 5, repeat('a', 64), true)`);
});

describe("what is kept", () => {
  test("without a yes: that a page was opened, and nothing about who opened it", async () => {
    await send(hit("page_view", "/about", null, undefined, details));
    expect(await all("select name, path, consented, visitor_id, session_id, props from public.events")).toEqual([
      { name: "page_view", path: "/about", consented: false, visitor_id: null, session_id: null, props: {} },
    ]);
    expect([await count("visitors"), await count("sessions")]).toEqual([0, 0]);
  });

  test("details without a yes are thrown away, whoever sends them", async () => {
    await send({ name: "page_view", path: "/", details, props: { ip: "1.2.3.4" } });
    expect((await all("select props from public.events order by id desc limit 1"))[0].props).toEqual({});
    expect(await count("sessions")).toBe(0);
  });

  test("the label of the link is kept without a yes, for the page and as one word only", async () => {
    await send(hit("page_view", "/", null, undefined, undefined, "LinkedIn"));
    await send(hit("page_view", "/", null, undefined, undefined, "me@x.com"));
    await send({ name: "copy_link", path: "/", source: "linkedin" });
    expect(await all("select name, source, consented, visitor_id from (select * from public.events order by id desc limit 3) t order by id")).toEqual([
      { name: "page_view", source: "linkedin", consented: false, visitor_id: null },
      { name: "page_view", source: null, consented: false, visitor_id: null },
      { name: "copy_link", source: null, consented: false, visitor_id: null },
    ]);
  });

  test("with a yes: the visitor, the session with its details, address and country, and the event", async () => {
    await send(hit("page_view", "/", { visitor: V, session: S, fresh: true }, undefined, details));
    await send(hit("page_leave", "/", { visitor: V, session: S, fresh: false }, { seconds: 42, scroll: 80 }, details));
    expect(await all("select id, visits from public.visitors")).toEqual([{ id: V, visits: 1 }]);
    const [session] = await all("select *, host(ip) as address from public.sessions");
    expect(session).toMatchObject({
      visitor_id: V, address: "203.0.113.7", country: "IN", user_agent: HEADERS["user-agent"], browser: "Chrome", browser_version: "143",
      device_type: "desktop", languages: ["en-IN"], timezone: "Asia/Kolkata", screen: "1920x1080", cpu_cores: 12,
      referrer: "https://www.reddit.com/r/windows", landing_path: "/", utm_source: "reddit",
    });
    expect((await all("select props, consented from public.events order by id desc limit 1"))[0]).toEqual({ props: { seconds: 42, scroll: 80 }, consented: true });
  });

  test("a new session of the same visitor is a second visit", async () => {
    await send(hit("page_view", "/", { visitor: V, session: "33333333-3333-4333-8333-333333333333", fresh: true }, undefined, details));
    expect((await all("select visits from public.visitors"))[0].visits).toBe(2);
  });

  test("a download is logged with its version and country, and with the address only after a yes", async () => {
    await send(hit("download_click", "/", null));
    await send(hit("download_click", "/", { visitor: V, session: S, fresh: false }));
    expect(await all("select r.version, d.country, d.visitor_id, host(d.ip) as ip from public.downloads d join public.releases r on r.id = d.release_id order by d.id")).toEqual([
      { version: "0.1.0-preview", country: "IN", visitor_id: null, ip: null },
      { version: "0.1.0-preview", country: "IN", visitor_id: V, ip: "203.0.113.7" },
    ]);
  });
});

describe("what is refused", () => {
  test("bots, and what the site would not send, without an error", async () => {
    const before = await count("events");
    await send(hit("page_view", "/", null), { ...HEADERS, "user-agent": "Googlebot/2.1" });
    for (const bad of ["not json", "{}", "[]", "null", { name: "drop", path: "/" }, { name: "page_view", path: "no-slash" }, { name: "page_view", path: "/", visitor: "1", session: "2" }, { name: "page_view", path: `/${"x".repeat(5000)}` }]) {
      await send(bad);
    }
    expect(await count("events")).toBe(before);
  });

  test("a broken or missing address costs only the address", async () => {
    await send(hit("page_view", "/", { visitor: V, session: "44444444-4444-4444-8444-444444444444", fresh: true }), { "x-forwarded-for": "999.1.1.1<x>" });
    expect((await all("select ip from public.sessions where id = '44444444-4444-4444-8444-444444444444'"))[0].ip).toBeNull();
  });

  test("a session cannot be taken over by another visitor", async () => {
    const other = "55555555-5555-4555-8555-555555555555";
    await send(hit("page_view", "/", { visitor: other, session: S, fresh: false }));
    expect((await all(`select visitor_id from public.sessions where id = '${S}'`))[0].visitor_id).toBe(V);
    expect(await count(`events where visitor_id = '${other}' and session_id = '${S}'`)).toBe(0);
  });

  test("the public key reads releases, and nothing else", async () => {
    const as = async (sql: string) => {
      await db.exec("set role anon");
      try {
        await db.query(sql);
        return "allowed";
      } catch (error) {
        return String(error);
      } finally {
        await db.exec("reset role");
      }
    };
    expect(await as("select version from public.releases")).toBe("allowed");
    for (const table of ["visitors", "sessions", "events", "downloads", "metrics_daily", "metrics_top_pages", "metrics_countries", "metrics_devices", "metrics_sources", "metrics_downloads_daily"]) {
      expect(await as(`select * from public.${table}`), table).toMatch(/permission denied/);
    }
    for (const sql of ["insert into public.releases (version, file_name, url, size_bytes, sha256) values ('9', 'a', 'https://evil', 1, repeat('a', 64))", "update public.releases set url = 'https://evil'", "delete from public.releases", "insert into public.events (consented, name, path) values (false, 'page_view', '/')", "select public.purge_old_metrics()"]) {
      expect(await as(sql), sql).toMatch(/permission denied/);
    }
  });
});

test("the reports add up", async () => {
  const [day] = await all("select page_views::int, anonymous_page_views::int, download_clicks::int from public.metrics_daily");
  expect(day.download_clicks).toBe(2);
  expect(day.page_views).toBeGreaterThan(day.anonymous_page_views as number);
  expect((await all("select came_from from public.metrics_sources"))[0].came_from).toBe("reddit");
  expect(await all("select version, downloads::int from public.metrics_downloads_daily")).toEqual([{ version: "0.1.0-preview", downloads: 2 }]);
});

test("addresses go after 90 days and everything after 13 months", async () => {
  await db.exec(`update public.sessions set started_at = now() - interval '91 days'; update public.downloads set created_at = now() - interval '91 days';
    update public.events set created_at = now() - interval '14 months'; select public.purge_old_metrics();`);
  expect(await count("sessions where ip is not null or user_agent is not null")).toBe(0);
  expect(await count("downloads where ip is not null")).toBe(0);
  expect(await count("events")).toBe(0);
  await db.exec("update public.sessions set started_at = now() - interval '14 months'; update public.visitors set last_seen = now() - interval '14 months'; select public.purge_old_metrics()");
  expect([await count("sessions"), await count("visitors")]).toEqual([0, 0]);
});

test("a flood ends at 600 a minute", async () => {
  await db.query(`select public.track('{"name":"page_view","path":"/"}') from generate_series(1, 700)`);
  expect(await count("events")).toBeLessThanOrEqual(600);
});

test("the bucket for the zip is public to read and takes at most 50 MB", async () => {
  expect(await all("select id, public, file_size_limit::int from storage.buckets")).toEqual([{ id: "releases", public: true, file_size_limit: 52428800 }]);
});
