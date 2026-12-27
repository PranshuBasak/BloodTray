import { readdirSync, readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { beforeAll, beforeEach, expect, test } from "vitest";
import type { Report } from "@/lib/admin";

// The report in a real Postgres, with stand-ins for what only Supabase has.
const folder = new URL("../supabase/migrations/", import.meta.url);
const setup = readdirSync(folder)
  .sort()
  .map((name) => readFileSync(new URL(name, folder), "utf8"))
  .join("\n")
  .replace(/create extension[^;]*pg_cron[^;]*;/, "");
const ADMIN = "aaaaaaaa-1111-4111-8111-111111111111";
const OTHER = "bbbbbbbb-1111-4111-8111-111111111111";
const V = "11111111-1111-4111-8111-111111111111";
const S = "22222222-2222-4222-8222-222222222222";
const MIDNIGHT = "((now() at time zone 'Asia/Kolkata')::date::timestamp at time zone 'Asia/Kolkata')";
const db = new PGlite();

async function as(role: string, user: string, sql: string): Promise<Record<string, unknown>[] | string> {
  await db.query("select set_config('test.uid', $1, false)", [user]);
  await db.exec(`set role ${role}`);
  try {
    return (await db.query<Record<string, unknown>>(sql)).rows;
  } catch (error) {
    return (error as { code: string }).code;
  } finally {
    await db.exec("reset role");
  }
}
async function report(days: number | null): Promise<Report> {
  const rows = await as("authenticated", ADMIN, `select public.admin_report(${days}) as r`);
  return (rows as { r: Report }[])[0].r;
}
const view = (at = "now()", source = "null") => db.exec(`insert into public.events (consented, name, path, created_at, source) values (false, 'page_view', '/', ${at}, ${source})`);
const session = (extra: string, values: string) =>
  db.exec(`insert into public.visitors (id) values ('${V}') on conflict do nothing;
    insert into public.sessions (id, visitor_id, ip, ${extra}) values ('${S}', '${V}', '203.0.113.7', ${values});
    insert into public.events (visitor_id, session_id, consented, name, path) values ('${V}', '${S}', true, 'page_view', '/about')`);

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
  await db.exec(`insert into auth.users values ('${ADMIN}'), ('${OTHER}'); insert into private.admins values ('${ADMIN}');
    insert into public.releases (version, file_name, url, size_bytes, sha256, is_latest) values ('0.1.0-preview', 'a.zip', 'https://x/a.zip', 5, repeat('a', 64), true)`);
});
beforeEach(() => db.exec("truncate public.visitors, public.sessions, public.events, public.downloads"));

test("before the first visit there are zeros and empty lists", async () => {
  const empty = await report(7);
  expect(empty).toMatchObject({ now: { views: 0, downloads: 0, visitors: 0 }, before: null, sources: [], pages: [], countries: [], devices: [], versions: [] });
  expect(empty.days).toHaveLength(7);
  expect((await report(null)).days).toHaveLength(1);
});

test("a day begins at midnight in India", async () => {
  const [{ today }] = (await db.query<{ today: string }>("select ((now() at time zone 'Asia/Kolkata')::date)::text as today")).rows;
  await view(MIDNIGHT);
  await view(`${MIDNIGHT} - interval '1 second'`);
  const { days } = await report(7);
  expect(days.at(-1)).toEqual({ day: today, views: 1, downloads: 0 });
  expect(days.at(-2)).toMatchObject({ views: 1 });
  expect((await report(1)).now.views).toBe(1);
});

test("the time before is as long, and missing while nothing is that old", async () => {
  await view();
  expect((await report(7)).before).toBeNull();
  await view("now() - interval '7 days 1 minute'");
  await view(`${MIDNIGHT} - interval '14 days'`); // Before both stretches.
  expect(await report(7)).toMatchObject({ now: { views: 1 }, before: { views: 1, downloads: 0, visitors: 0 } });
  expect(await report(null)).toMatchObject({ now: { views: 3 }, before: null });
});

test("a label counts for everyone, another site only after a yes, and a visit with both once", async () => {
  await view("now()", "'linkedin'");
  await view();
  await session("referrer", "'https://www.reddit.com/r/windows'");
  expect((await report(7)).sources).toEqual([{ name: "linkedin", count: 1 }, { name: "reddit.com", count: 1 }]);
  await db.exec("update public.sessions set utm_source = 'reddit'; update public.events set source = 'reddit' where consented");
  expect((await report(7)).sources).toEqual([{ name: "linkedin", count: 1 }, { name: "reddit", count: 1 }]);
});

test("pages, countries, devices and versions, the most frequent first and at most ten", async () => {
  await session("country, os, browser", "'IN', 'Windows', 'Chrome'");
  await db.exec(`insert into public.events (consented, name, path) select false, 'page_view', '/p' || n from generate_series(1, 12) n, generate_series(1, 2);
    insert into public.downloads (release_id, country) values (1, 'IN'), (1, 'DE'), (null, null)`);
  const all = await report(30);
  expect(all.pages).toHaveLength(10);
  expect(all.pages[0].count).toBe(2);
  expect(all.countries[0]).toEqual({ name: "IN", visits: 1, downloads: 1 });
  expect(all.countries).toContainEqual({ name: null, visits: 0, downloads: 1 });
  expect(all.devices).toEqual([{ name: "Windows, Chrome", count: 1 }]);
  expect(all.versions).toEqual([{ name: "0.1.0-preview", count: 2 }, { name: null, count: 1 }]);
  expect(all.now).toEqual({ views: 25, downloads: 3, visitors: 1 });
});

test("nobody can be recognised in it", async () => {
  await session("country", "'IN'");
  const text = JSON.stringify(await report(null));
  for (const secret of ["203.0.113", V, S, ADMIN]) expect(text).not.toContain(secret);
});

test("only the admin gets it, and nobody reads the tables", async () => {
  expect(await as("authenticated", OTHER, "select public.admin_report(7)")).toBe("42501");
  expect(await as("authenticated", "", "select public.admin_report(7)")).toBe("42501");
  for (const role of ["anon", "authenticated"]) {
    for (const sql of ["select * from private.admins", `insert into private.admins values ('${OTHER}')`, "select private.totals(now(), now())", "select * from public.events", "select * from public.sessions", "select * from public.metrics_daily"]) {
      expect(await as(role, OTHER, sql), `${role}: ${sql}`).toBe("42501");
    }
  }
  expect(await as("anon", ADMIN, "select public.admin_report(7)")).toBe("42501");
});

test("a length that makes no sense is refused", async () => {
  for (const days of [0, -1, 401]) expect(await as("authenticated", ADMIN, `select public.admin_report(${days})`)).toBe("22023");
});
