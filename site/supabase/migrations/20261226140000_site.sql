-- Traylit website: visitors, sessions, events, releases and downloads, as on HotTake's.
-- There a function on the web server writes them. Here the browser calls public.track itself, so that the
-- website stays plain files. It calls with the publishable key, which can add a checked hit through that
-- one function and read the releases, and nothing else.

create extension if not exists pg_cron with schema pg_catalog;

-- ───────────── tables ─────────────

create table public.visitors (
  id uuid primary key,
  first_seen timestamptz not null default now(),
  last_seen timestamptz not null default now(),
  visits integer not null default 1 check (visits >= 1)
);

create table public.sessions (
  id uuid primary key,
  visitor_id uuid not null references public.visitors (id) on delete cascade,
  started_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  ip inet,
  country text,
  user_agent text,
  browser text,
  browser_version text,
  os text,
  device_type text,
  languages text[],
  timezone text,
  screen text,
  viewport text,
  pixel_ratio real,
  color_scheme text,
  reduced_motion boolean,
  cpu_cores smallint,
  device_memory real,
  connection text,
  touch boolean,
  referrer text,
  landing_path text,
  utm_source text,
  utm_medium text,
  utm_campaign text,
  utm_term text,
  utm_content text
);
create index sessions_visitor_id_idx on public.sessions (visitor_id);
create index sessions_started_at_idx on public.sessions (started_at);

create table public.events (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  visitor_id uuid references public.visitors (id) on delete cascade,
  session_id uuid references public.sessions (id) on delete cascade,
  consented boolean not null,
  name text not null check (name in ('page_view', 'page_leave', 'consent_given', 'download_click', 'copy_link', 'cta_click', 'outbound_link')),
  path text not null check (path ~ '^/' and char_length(path) <= 300),
  props jsonb not null default '{}'::jsonb
);
create index events_created_at_idx on public.events (created_at);
create index events_session_id_idx on public.events (session_id);
create index events_visitor_id_idx on public.events (visitor_id);

create table public.releases (
  id bigint generated always as identity primary key,
  version text not null unique,
  file_name text not null,
  url text not null,
  size_bytes bigint not null check (size_bytes > 0),
  sha256 text not null check (sha256 ~ '^[0-9a-f]{64}$'),
  notes text,
  published_at timestamptz not null default now(),
  is_latest boolean not null default false
);
create unique index releases_one_latest on public.releases (is_latest) where is_latest;

create table public.downloads (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  release_id bigint references public.releases (id) on delete set null,
  visitor_id uuid references public.visitors (id) on delete set null,
  ip inet,
  country text
);
create index downloads_created_at_idx on public.downloads (created_at);
create index downloads_release_id_idx on public.downloads (release_id);
create index downloads_visitor_id_idx on public.downloads (visitor_id);

-- ───────────── security ─────────────

alter table public.visitors enable row level security;
alter table public.sessions enable row level security;
alter table public.events enable row level security;
alter table public.releases enable row level security;
alter table public.downloads enable row level security;

revoke all on public.visitors, public.sessions, public.events, public.releases, public.downloads from anon, authenticated;
grant select on public.releases to anon, authenticated;
create policy "published releases are public" on public.releases for select to anon, authenticated using (true);

-- ───────────── the one way in ─────────────

-- One parameter without a name, of type text, is what lets a browser send plain text, for which it needs no
-- permission first (see lib/track.ts).
create function public.track(text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  p jsonb;
  d jsonb;
  headers jsonb := coalesce(nullif(current_setting('request.headers', true), ''), '{}')::jsonb;
  agent text := left(headers ->> 'user-agent', 500);
  nation text := left(headers ->> 'cf-ipcountry', 2);
  address inet;
  v_id uuid;
  s_id uuid;
begin
  if octet_length($1) > 4000 or agent ~* 'bot|crawl|spider|slurp|headless|preview|lighthouse' then
    return;
  end if;
  -- Anyone can call this, so a flood ends here: at most 600 hits a minute from all visitors together.
  if (select count(*) from public.events where created_at > now() - interval '1 minute') >= 600 then
    return;
  end if;
  p := $1::jsonb;
  if jsonb_typeof(p) <> 'object' then
    return;
  end if;

  -- The page sends the two numbers only after "Accept all". Without them nothing about the visitor is kept.
  v_id := (p ->> 'visitor')::uuid;
  s_id := (p ->> 'session')::uuid;
  if v_id is not null and s_id is not null then
    d := coalesce(p -> 'details', '{}'::jsonb);
    begin
      address := trim(split_part(headers ->> 'x-forwarded-for', ',', 1))::inet;
    exception when invalid_text_representation then
      address := null;
    end;

    insert into public.visitors as v (id) values (v_id)
    on conflict (id) do update
      set last_seen = now(), visits = v.visits + case when (p ->> 'fresh')::boolean then 1 else 0 end;

    insert into public.sessions as s (
      id, visitor_id, ip, country, user_agent, browser, browser_version, os, device_type, languages, timezone,
      screen, viewport, pixel_ratio, color_scheme, reduced_motion, cpu_cores, device_memory, connection, touch,
      referrer, landing_path, utm_source, utm_medium, utm_campaign, utm_term, utm_content
    ) values (
      s_id, v_id, address, nation, agent, left(d ->> 'browser', 40), left(d ->> 'browser_version', 20),
      left(d ->> 'os', 40), left(d ->> 'device_type', 20),
      case when jsonb_typeof(d -> 'languages') = 'array'
        then array(select left(l, 35) from jsonb_array_elements_text(d -> 'languages') as l limit 10) end,
      left(d ->> 'timezone', 60), left(d ->> 'screen', 20), left(d ->> 'viewport', 20), (d ->> 'pixel_ratio')::real,
      left(d ->> 'color_scheme', 10), (d ->> 'reduced_motion')::boolean, (d ->> 'cpu_cores')::smallint,
      (d ->> 'device_memory')::real, left(d ->> 'connection', 20), (d ->> 'touch')::boolean,
      left(d ->> 'referrer', 500), left(p ->> 'path', 300), left(d ->> 'utm_source', 100), left(d ->> 'utm_medium', 100),
      left(d ->> 'utm_campaign', 100), left(d ->> 'utm_term', 100), left(d ->> 'utm_content', 100)
    )
    on conflict (id) do update set last_seen_at = now() where s.visitor_id = excluded.visitor_id;
    if not found then
      return; -- The session is somebody else's.
    end if;
  else
    v_id := null;
    s_id := null;
  end if;

  insert into public.events (visitor_id, session_id, consented, name, path, props)
  values (
    v_id, s_id, v_id is not null, p ->> 'name', p ->> 'path',
    case when v_id is not null and jsonb_typeof(p -> 'props') = 'object' then p -> 'props' else '{}'::jsonb end
  );

  if p ->> 'name' = 'download_click' then
    insert into public.downloads (release_id, visitor_id, ip, country)
    values ((select id from public.releases where is_latest), v_id, address, nation);
  end if;
exception
  -- What does not fit the tables is not a hit of the website.
  when data_exception or integrity_constraint_violation then
    return;
end;
$$;
revoke all on function public.track(text) from public, authenticated;
grant execute on function public.track(text) to anon;

-- ───────────── retention, as the privacy page says ─────────────

create function public.purge_old_metrics()
returns void
language sql
security definer
set search_path = ''
as $$
  update public.sessions set ip = null, user_agent = null where started_at < now() - interval '90 days' and (ip is not null or user_agent is not null);
  update public.downloads set ip = null where created_at < now() - interval '90 days' and ip is not null;
  delete from public.events where created_at < now() - interval '13 months';
  delete from public.sessions where started_at < now() - interval '13 months';
  delete from public.visitors where last_seen < now() - interval '13 months';
$$;
revoke all on function public.purge_old_metrics() from public, anon, authenticated;
select cron.schedule('traylit-purge-old-metrics', '17 3 * * *', 'select public.purge_old_metrics()');

-- ───────────── reports, to read in the Supabase dashboard ─────────────

create view public.metrics_daily with (security_invoker = true) as
select created_at::date as day,
       count(*) filter (where name = 'page_view') as page_views,
       count(*) filter (where name = 'page_view' and not consented) as anonymous_page_views,
       count(distinct visitor_id) as visitors,
       count(distinct session_id) as sessions,
       count(*) filter (where name = 'download_click') as download_clicks,
       round(avg((props ->> 'seconds')::numeric) filter (where name = 'page_leave')) as average_seconds
from public.events
group by 1
order by 1 desc;

create view public.metrics_top_pages with (security_invoker = true) as
select path, count(*) as views, count(distinct visitor_id) as visitors
from public.events
where name = 'page_view' and created_at > now() - interval '30 days'
group by path
order by views desc;

create view public.metrics_countries with (security_invoker = true) as
select coalesce(country, 'unknown') as country, count(*) as sessions
from public.sessions
where started_at > now() - interval '30 days'
group by 1
order by sessions desc;

create view public.metrics_devices with (security_invoker = true) as
select coalesce(device_type, 'unknown') as device_type, coalesce(os, 'unknown') as os, coalesce(browser, 'unknown') as browser, count(*) as sessions
from public.sessions
where started_at > now() - interval '30 days'
group by 1, 2, 3
order by sessions desc;

create view public.metrics_sources with (security_invoker = true) as
select coalesce(utm_source, substring(referrer from '^https?://([^/]+)'), 'direct') as came_from, count(*) as sessions
from public.sessions
where started_at > now() - interval '30 days'
group by 1
order by sessions desc;

create view public.metrics_downloads_daily with (security_invoker = true) as
select d.created_at::date as day, r.version, count(*) as downloads
from public.downloads d left join public.releases r on r.id = d.release_id
group by 1, 2
order by 1 desc;

revoke all on public.metrics_daily, public.metrics_top_pages, public.metrics_countries, public.metrics_devices,
  public.metrics_sources, public.metrics_downloads_daily from anon, authenticated;

-- ───────────── the bucket for the app ─────────────

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('releases', 'releases', true, 52428800, array['application/zip', 'application/x-zip-compressed', 'application/octet-stream', 'application/json'])
on conflict (id) do nothing;
