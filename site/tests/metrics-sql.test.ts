import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, test } from "vitest";
import { leaveHit, viewHit } from "@/lib/metrics";

// metrics/setup.sql in a real Postgres, without the daily clean-up, whose extension only a server has.
const setup = readFileSync(new URL("../metrics/setup.sql", import.meta.url), "utf8")
  .replace(/create extension[^;]*pg_cron[^;]*;/, "")
  .replace(/select cron\.schedule\([\s\S]*?\$\$\);/, "");
const db = new PGlite();
const hit = (body: unknown) => db.query("select public.traylit_hit($1)", [typeof body === "string" ? body : JSON.stringify(body)]);
const rows = async () => (await db.query<Record<string, unknown>>("select * from traylit.hits order by id")).rows;
const as = async (role: string, sql: string) => {
  await db.exec(`set role ${role}`);
  try {
    await db.query(sql);
    return "allowed";
  } catch (error) {
    return String(error);
  } finally {
    await db.exec("reset role");
  }
};
const view = viewHit({
  url: "https://traylit.pranshubasak.site/",
  referrer: "https://news.example/item?id=1",
  agent: "Mozilla/5.0 (Windows NT 10.0) Chrome/143.0",
  language: "de",
  timeZone: "Europe/Berlin",
  width: 1920,
  touch: false,
});

beforeAll(async () => {
  await db.exec("create role anon; create role authenticated;");
  await db.exec(setup);
});

describe("the database side of the counting", () => {
  test("it can be set up again", async () => {
    await db.exec(setup);
  });

  test("what the site sends is kept as it is", async () => {
    await hit(view);
    await hit(leaveHit("/", 42, 0.8, "tools"));
    await hit({ name: "download", path: "/" });
    expect(await rows()).toMatchObject([view, { name: "leave", seconds: 42, scroll: 80, section: "tools" }, { name: "download" }]);
  });

  test("what the site would not send is dropped without an error", async () => {
    const before = (await rows()).length;
    for (const bad of ["not json", "{}", "[]", "null", '"x"', { name: "drop", path: "/" }, { ...view, browser: "<script>" }, { ...view, path: "no-slash" }, { ...view, width: -1 }, { ...view, width: "many" }, { ...view, entry: "perhaps" }, { ...view, source: "x".repeat(2000) }]) {
      await hit(bad);
    }
    expect((await rows()).length).toBe(before);
  });

  test("a visitor's key can add and nothing else", async () => {
    expect(await as("anon", `select public.traylit_hit('{"name":"copy","path":"/"}')`)).toBe("allowed");
    for (const sql of ["select * from traylit.hits", "delete from traylit.hits", "insert into traylit.hits (name, path) values ('view', '/')", "select * from traylit.daily"]) {
      expect(await as("anon", sql), sql).toMatch(/permission denied/);
    }
  });

  test("the reports add up", async () => {
    const [day] = (await db.query<Record<string, unknown>>("select visits::int, views::int, downloads::int from traylit.daily")).rows;
    expect(day).toEqual({ visits: 1, views: 1, downloads: 1 });
    expect((await db.query("select came_from from traylit.sources")).rows).toEqual([{ came_from: "news.example" }]);
    expect((await db.query("select last_section from traylit.how_far")).rows).toEqual([{ last_section: "tools" }]);
  });

  test("a flood ends at 600 a minute", async () => {
    await db.query(`select public.traylit_hit('{"name":"copy","path":"/"}') from generate_series(1, 700)`);
    expect((await rows()).length).toBeLessThanOrEqual(600);
  });
});
