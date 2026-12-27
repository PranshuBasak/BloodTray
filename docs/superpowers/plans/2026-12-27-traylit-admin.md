# Traylit admin page

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task, in the main session. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A private page at `/admin` that shows Pranshu visits, sources and downloads, with sources known for every visit.

**Architecture:** `/admin` is a static page. In the browser it signs in through Supabase Auth with an emailed link and calls one database function, `public.admin_report`, which checks who is asking and returns totals. The tracker sends the link's label with the first page of a visit.

**Tech Stack:** Next.js 16.5.3, React 19.3, Tailwind 4, `@supabase/auth-js` 2.121.0 (new, 23 KB zipped, on `/admin` only), Postgres 17, Vitest with PGlite, Playwright.

**Spec:** [2026-12-27-admin-page-design.md](../specs/2026-12-27-admin-page-design.md)

## Global Constraints

- Read the matching guide in `site/node_modules/next/dist/docs/app` before using a Next.js API (`site/AGENTS.md`).
- No secret key anywhere, and no Vercel function. The repository is public: no email address or user id of the admin in it.
- Nothing reaches the hosted Supabase project or `main` before Pranshu's OK for that step.
- Days are those of `Asia/Kolkata`. Totals only: no IP address, visitor number or session number leaves the database.
- A label matches `^[a-z0-9][a-z0-9._-]{0,39}$`.
- `localStorage` key of the sign-in: `tl_admin`.
- Plain British English in the site's own voice; colours, type and `Button`/`Input` from the site. Works at 375 px and with the keyboard.

## Review Focus

1. The link is opened in another browser or on the phone, where the sign-in cannot be finished: say so and offer a new link (Task 5).
2. The link was used, or is too old: the same, not a blank form (Task 5).
3. The sign-in ran out while the page was open: back to the form, not an endless "loading" (Task 5).
4. A quiet week or a brand-new site: zeros and "Nothing yet", no division by zero, no "+Infinity %" (Task 4).
5. The page is open past midnight, or is used from another time zone: days stay India's, as the database names them (Tasks 3 and 4).

## Files

| File | For |
|---|---|
| `site/supabase/migrations/20261227080000_labels.sql` | the label column and the new `track` |
| `site/supabase/migrations/20261227090000_admin.sql` | who is admin, and the report |
| `site/lib/track.ts`, `site/components/tracker.tsx` | send the label; skip the admin |
| `site/lib/admin.ts` | sign-in client, asking for the report, turning it into what is shown |
| `site/components/public-only.tsx` | hides footer, taskbar and cookie question on `/admin` |
| `site/components/admin/{admin,sign-in,report,bars}.tsx` | the page's parts |
| `site/app/admin/page.tsx` | the page, `noindex` |
| `site/app/layout.tsx`, `site/app/privacy/page.tsx` | wrap the shell; say what is kept, with a new date |
| `site/tests/{track,database,admin}.test.ts`, `site/tests/e2e/{visits,admin}.spec.ts` | tests |

---

# Part 1: the labels (can go live by itself)

### Task 1: The label in the database and in the tracker

**Interfaces:**
- Produces: `labelOf(url: string): string | undefined` in `lib/track.ts`; `hit(name, path, ids, props?, details?, source?)`, whose result has `source` only when it is given; column `public.events.source text`.

- [ ] **Step 1: Failing tests.** In `tests/track.test.ts`:

```ts
test.each([
  ["?utm_source=LinkedIn&utm_campaign=launch", "linkedin"],
  ["?ref=producthunt", "producthunt"],
  ["?utm_source=x&ref=producthunt", "x"],
  ["?utm_source=me@mail.com", undefined],
  [`?utm_source=${"a".repeat(41)}`, undefined],
  ["", undefined],
])("the label of %s", (query, label) => expect(labelOf(`https://traylit.pranshubasak.site/${query}`)).toBe(label));

test("the label goes along without a yes, and nothing else does", () => {
  expect(hit("page_view", "/", null, { label: "x" }, detailsOf(glance), "reddit")).toEqual({ name: "page_view", path: "/", source: "reddit" });
});

test("a ref label is the session's source too, so that a visit is not counted twice", () => {
  expect(detailsOf({ ...glance, url: "https://traylit.pranshubasak.site/?ref=producthunt" }).utm_source).toBe("producthunt");
});
```

In `tests/database.test.ts`: `page_view` with `source: "LinkedIn"` is stored as `linkedin` with `consented: false` and no visitor; with `source: "me@x.com"` the row is stored with `source` null; a `download_click` with a source stores null. In `tests/e2e/visits.spec.ts` the two tests that open `/?utm_source=reddit` expect the first hit to be `{ name: "page_view", path: "/", source: "reddit" }`, and the next page's hit to have no `source`.

- [ ] **Step 2: Run them.** `npx vitest run tests/track.test.ts tests/database.test.ts`. Expected: FAIL, `labelOf` is not a function and column `source` does not exist.
- [ ] **Step 3: The migration** `20261227080000_labels.sql`: the line below, then `create or replace function public.track(text)` with the whole body of today's function and only the changes marked `+`.

```sql
alter table public.events add column source text check (source ~ '^[a-z0-9][a-z0-9._-]{0,39}$');
```
```diff
   s_id uuid;
+  label text;
 begin
 ...
+  -- Which link brought the visit, on its first page. A label that is not one word is dropped.
+  label := substring(lower(p ->> 'source') from '^[a-z0-9][a-z0-9._-]{0,39}$');
+
   -- The page sends the two numbers only after "Accept all". ...
 ...
-  insert into public.events (visitor_id, session_id, consented, name, path, props)
+  insert into public.events (visitor_id, session_id, consented, name, path, props, source)
   values (
     v_id, s_id, v_id is not null, p ->> 'name', p ->> 'path',
-    case when ... then p -> 'props' else '{}'::jsonb end
+    case when ... then p -> 'props' else '{}'::jsonb end,
+    case when p ->> 'name' = 'page_view' then label end
   );
```

- [ ] **Step 4: The tracker.** Write `labelOf` and the new `hit` parameter. `detailsOf` sets `utm_source` from `labelOf` when the address has no `utm_source`. `components/tracker.tsx` passes `labelOf(location.href)` for `page_view` only.
- [ ] **Step 5: Run** `npm run check`, then `npm run e2e -- visits`. Expected: PASS.

### Task 2: Say so on the privacy page, and put Part 1 live

- [ ] **Step 1: Failing test** in `tests/e2e/pages.spec.ts`: `/privacy` contains "the label of the link that brought you".
- [ ] **Step 2: The text.** In "The website, without your OK", replace the second sentence with: "An entry holds the name of what happened, the page, the time and, on the first page of a visit, the label of the link that brought you, such as “linkedin”." `/privacy` gets its own date, `27 December 2026`, as the terms and the cookies page have not changed.
- [ ] **Step 3: Run** `npm run check` and `npm run e2e -- pages`. Expected: PASS. Commit: `feat(site): the label of a link is counted for every visit`.
- [ ] **Step 4: Go live, on Pranshu's OK.** First the migration on the hosted project (today's site goes on working with it), then merge and push to `main`.
- [ ] **Step 5: Look.** Open `https://traylit.pranshubasak.site/?ref=plan-check` in a normal browser, choose nothing, and find one row with `source = 'plan-check'`, `consented = false` and no visitor. Delete that row.

---

# Part 2: the page

### Task 3: Who is admin, and the report

**Interfaces:**
- Produces: `public.admin_report(days integer default null) returns jsonb`, for the role `authenticated`:
  `{ now: Totals, before: Totals | null, days: {day, views, downloads}[], sources: Row[], pages: Row[], devices: Row[], versions: Row[], countries: {name, visits, downloads}[] }` with `Totals = {views, downloads, visitors}` and `Row = {name: string | null, count}`.
- Errors: `42501` for anyone who is not in `private.admins`, `22023` for `days` outside 1 to 400.

- [ ] **Step 1: Failing tests** in `tests/database.test.ts`, with stand-ins `auth.users(id)` and `auth.uid()` (reads the setting `test.uid`):
  - the admin gets the shape above, and 7 days have 7 rows of which the last is India's today;
  - an event one second before midnight in India counts for the day before;
  - `before` is null while no event is older than the period, and counts the same stretch before otherwise;
  - `sources` has one `linkedin` for a labelled visit without a yes, one `reddit.com` for a visit with a yes and only a referrer, and one, not two, for a visit with both;
  - another signed-in user gets `42501`, `anon` gets `42501`, and neither can read `private.admins` or `public.events`;
  - the text of the result holds no IP address, visitor number or session number;
  - `days` of 0 and 401 give `22023`.
- [ ] **Step 2: Run.** Expected: FAIL, `function public.admin_report(integer) does not exist`.
- [ ] **Step 3: The migration** `20261227090000_admin.sql`, exactly this (tried in PGlite on 27 December 2026):

```sql
-- The admin page: one report, for the people in private.admins and nobody else.

create schema private;
revoke all on schema private from public, anon, authenticated;

create table private.admins (user_id uuid primary key references auth.users (id) on delete cascade);
alter table private.admins enable row level security;
revoke all on private.admins from public, anon, authenticated;

create function private.totals(since timestamptz, until timestamptz)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object(
    'views', (select count(*) from public.events where name = 'page_view' and created_at >= since and created_at < until),
    'downloads', (select count(*) from public.downloads where created_at >= since and created_at < until),
    'visitors', (select count(distinct visitor_id) from public.events where created_at >= since and created_at < until)
  );
$$;
revoke all on function private.totals(timestamptz, timestamptz) from public, anon, authenticated;

-- `days` counts today; null is everything there is. Days are those of India, where the site is run.
create function public.admin_report(days integer default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  zone constant text := 'Asia/Kolkata';
  today date := (now() at time zone zone)::date;
  first_day date;
  since timestamptz;
begin
  if not exists (select 1 from private.admins where user_id = auth.uid()) then
    raise insufficient_privilege using message = 'not an admin';
  end if;
  if days not between 1 and 400 then
    raise invalid_parameter_value using message = 'days is 1 to 400';
  end if;
  first_day := coalesce(today - (days - 1), (select min(created_at at time zone zone)::date from public.events), today);
  since := first_day::timestamp at time zone zone;

  return jsonb_build_object(
    'now', private.totals(since, 'infinity'),
    -- The same stretch of time before, up to the same hour. Null while there is nothing that old.
    'before', case when days is not null and exists (select 1 from public.events where created_at < since)
      then private.totals(since - make_interval(days => days), now() - make_interval(days => days)) end,
    'days', (
      select jsonb_agg(jsonb_build_object('day', d.day::date, 'views', coalesce(v.n, 0), 'downloads', coalesce(l.n, 0)) order by d.day)
      from generate_series(first_day::timestamp, today::timestamp, interval '1 day') as d (day)
      left join (select (created_at at time zone zone)::date as day, count(*) as n from public.events
                 where name = 'page_view' and created_at >= since group by 1) v on v.day = d.day::date
      left join (select (created_at at time zone zone)::date as day, count(*) as n from public.downloads
                 where created_at >= since group by 1) l on l.day = d.day::date
    ),
    -- A label counts for everyone. Without one, the site somebody came from is known only after a yes.
    'sources', (
      select coalesce(jsonb_agg(t order by t.count desc, t.name), '[]') from (
        select a.name, count(*) from (
          select source as name from public.events where source is not null and created_at >= since
          union all
          select substring(referrer from '^https?://(?:www\.)?([^/:?#]+)') from public.sessions
          where utm_source is null and referrer is not null and started_at >= since
        ) a where a.name is not null group by a.name order by 2 desc, 1 limit 10
      ) t
    ),
    'pages', (
      select coalesce(jsonb_agg(t order by t.count desc, t.name), '[]') from (
        select path as name, count(*) from public.events where name = 'page_view' and created_at >= since
        group by path order by 2 desc, 1 limit 10
      ) t
    ),
    'countries', (
      select coalesce(jsonb_agg(t order by t.visits + t.downloads desc, t.name), '[]') from (
        select c.name, sum(c.visits)::int as visits, sum(c.downloads)::int as downloads from (
          select country as name, 1 as visits, 0 as downloads from public.sessions where started_at >= since
          union all
          select country, 0, 1 from public.downloads where created_at >= since
        ) c group by c.name order by sum(c.visits + c.downloads) desc, 1 limit 10
      ) t
    ),
    'devices', (
      select coalesce(jsonb_agg(t order by t.count desc, t.name), '[]') from (
        select concat_ws(', ', os, browser) as name, count(*) from public.sessions where started_at >= since
        group by 1 order by 2 desc, 1 limit 10
      ) t
    ),
    'versions', (
      select coalesce(jsonb_agg(t order by t.count desc, t.name), '[]') from (
        select r.version as name, count(*) from public.downloads d left join public.releases r on r.id = d.release_id
        where d.created_at >= since group by 1 order by 2 desc, 1 limit 10
      ) t
    )
  );
end;
$$;
revoke all on function public.admin_report(integer) from public, anon;
grant execute on function public.admin_report(integer) to authenticated;
```

- [ ] **Step 4: Run** `npx vitest run tests/database.test.ts`. Expected: PASS. Commit: `feat(site): a report for the admin, and for nobody else`.

### Task 4: From the report to what is shown

**Interfaces:**
- Produces, in `lib/admin.ts`: `type Report` (the shape of Task 3); `change(now: number, before: number | undefined): string | null`; `per100(downloads: number, views: number): string`; `bars(days: Report["days"]): { label: string; views: number; downloads: number }[]`; `countryName(code: string | null): string`.

- [ ] **Step 1: Failing tests** in `tests/admin.test.ts`:

```ts
expect(change(12, 10)).toBe("+20 %");
expect(change(8, 10)).toBe("−20 %");
expect(change(10, 10)).toBe("no change");
expect(change(5, 0)).toBeNull();
expect(change(5, undefined)).toBeNull();
expect(per100(5, 28)).toBe("17.9");
expect(per100(0, 0)).toBe("–");
expect(countryName("IN")).toBe("India");
expect(countryName(null)).toBe("Unknown");
expect(countryName("T1")).toBe("Unknown");
```

  `bars` keeps up to 62 days as days ("27 Dec") and adds up longer runs into weeks that begin on Monday ("week of 21 Dec"), with the same totals. A day's name comes from the database's date text, never from the browser's time zone: run that test with `TZ` set to `America/Los_Angeles`.
- [ ] **Step 2: Run** `npx vitest run tests/admin.test.ts`. Expected: FAIL. **Step 3: Write them**, with `Intl.DisplayNames` for countries. **Step 4: Run.** Expected: PASS. Commit.

### Task 5: Signing in, and the page

**Interfaces:**
- Consumes: `Report` and the helpers of Task 4; `admin_report` of Task 3.
- Produces, in `lib/admin.ts`: `ADMIN = "tl_admin"`; `authClient(): AuthClient` (made once, in the browser, with `url: ${BASE}/auth/v1`, the publishable key as `apikey` header, `storageKey: ADMIN`, `flowType: "pkce"`); `askLink(email): Promise<"sent" | "wait" | "failed">`; `fetchReport(token, days): Promise<Report | "signed-out" | "not-admin" | "failed">`. `lib/track.ts` exports `BASE` and `KEY`.

- [ ] **Step 1: Read** `getting-started/server-and-client-components.md` and `guides/lazy-loading.md` in the Next docs. Install `@supabase/auth-js@2.121.0`, and add its MIT licence to `THIRD_PARTY.md`.
- [ ] **Step 2: Failing browser tests** in `tests/e2e/admin.spec.ts`. `page.route` answers `http://localhost:3109/auth/v1/**` and `/rest/v1/rpc/admin_report`; a signed-in test puts a session into `localStorage.tl_admin` first.
  - Signed out: an email field and "Send me a link"; no report is asked for.
  - Sending posts `create_user: false` and comes back to `/admin`; the page then says "If that address may sign in, a link is on its way." It says the same when Supabase answers `otp_disabled`.
  - `over_email_send_rate_limit` says "Supabase sends two emails an hour. Try again later."
  - `/admin?error=access_denied&error_code=otp_expired` and `/admin?code=x` without the browser's half of the sign-in both show "This link has been used, is too old or was asked for in another browser." above the form.
    The package reports only the first of the two. In another browser it finds no half of its own and says nothing, so the page itself looks for a `code` that is still in the address after `initialize()` without a session.
  - Signed in: the four numbers, both charts and the lists show the answer's values; "30 days" asks with `{ days: 30 }` and "All" with `{ days: null }`; the choice is a group of buttons with `aria-pressed`.
  - An empty report shows zeros, "–" and "Nothing yet".
  - `403` shows "This account cannot see the numbers." with "Sign out"; `401` goes back to the form; a dead connection shows "The numbers did not come." with "Try again".
  - "Sign out" empties `localStorage.tl_admin` and shows the form.
  - The page has `noindex`, no footer, taskbar or cookie question, is not in `sitemap.xml`, and is linked from no other page.
  - 375 px: nothing runs out of the page sideways.
- [ ] **Step 3: Run** `npm run e2e -- admin`. Expected: FAIL, 404.
- [ ] **Step 4: Build it.** `PublicOnly` returns null when `usePathname()` is `/admin` and wraps `Footer`, `Taskbar` and `ConsentNote` in the layout. `app/admin/page.tsx` sets `robots: { index: false, follow: false }` and shows `<Admin />`, which is one of: loading, form, report. Without `NEXT_PUBLIC_SUPABASE_*` it says "This build counts nothing."
- [ ] **Step 5: The charts.** `bars.tsx` draws one series as SVG bars: views and downloads are two charts below each other with the same days, never one chart with two scales. Each has a title, its highest value, a tooltip by pointer and keyboard, and a table for screen readers. Lists show a name, a bar and a number. Under the sources: "A label counts for everyone. Other sites are known only from visitors who accepted cookies." Beside devices and visit countries: "Only visitors who accepted cookies."
- [ ] **Step 6: Run** `npm run check` and `npm run e2e -- admin`. Expected: PASS. Look at the page at 1280 and 375 px. Commit: `feat(site): a private page with the numbers`.

### Task 6: Leave the admin out of the count

- [ ] **Step 1: Failing tests** in `visits.spec.ts`: with `tl_admin` in `localStorage`, `/` sends nothing; without it, `/admin` sends nothing and `/` sends its page view.
- [ ] **Step 2:** `track()` in `components/tracker.tsx` returns early for `/admin` and when `localStorage.getItem(ADMIN)` is set, inside `try`, as some browsers refuse `localStorage`. `ADMIN` moves to `lib/consent.ts` if importing it would pull the sign-in package into every page.
- [ ] **Step 3:** Check that the home page loads no more script than before: compare the sizes of its `/_next/static` files. **Step 4: Run** the whole suite: `npm run check`, `npm run e2e`. Expected: PASS. Commit.

### Task 7: Put it live

Each step on Pranshu's OK, in this order.

- [ ] **Step 1:** Supabase sign-in settings: sign-ups off (`disable_signup: true`), site address `https://traylit.pranshubasak.site`, and `https://traylit.pranshubasak.site/admin` as the only address a link may return to. Read them back at `/auth/v1/settings`.
- [ ] **Step 2 (Pranshu):** Supabase > Authentication > Users > Add user, with the email of the Supabase account and "Auto Confirm User". The page never uses the password that the form asks for: let a password manager make a long one.
- [ ] **Step 3:** The migration of Task 3 on the hosted project. Then, after checking that `auth.users` holds exactly one row: `insert into private.admins select id from auth.users;`
- [ ] **Step 4:** Merge and push to `main`; wait for the deployment.
- [ ] **Step 5:** From outside, with the public key: `admin_report` is refused, and a sign-up is refused.
- [ ] **Step 6 (Pranshu):** Open `/admin`, ask for the link, sign in. The numbers match `metrics_daily` once the different midnight is allowed for.

## If something goes wrong

The page and the database are separate: reverting the commit takes the page away and counting goes on. The label column can stay. Taking the admin function away again is `drop function`, which I would ask about first.
