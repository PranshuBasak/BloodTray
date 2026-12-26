-- Traylit's visitor counting. Run it once in the SQL editor of a Supabase project. It can share the one of
-- another site: everything is in a schema of its own. Safe to run again.
--
-- The website sends its hits straight here with the project's publishable key. That key can call
-- traylit_hit, which only adds a checked row, and nothing else: it cannot read, change or delete.

create schema if not exists traylit;

create table if not exists traylit.hits (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  name text not null check (name in ('view', 'leave', 'download', 'copy')),
  path text not null check (path ~ '^/' and char_length(path) <= 100),
  entry boolean,
  referrer text check (char_length(referrer) <= 100),
  source text check (char_length(source) <= 40),
  browser text check (browser in ('Chrome', 'Edge', 'Firefox', 'Safari', 'Opera', 'Samsung', 'other')),
  system text check (system in ('Windows', 'macOS', 'Linux', 'iOS', 'Android', 'ChromeOS', 'other')),
  device text check (device in ('computer', 'phone', 'tablet')),
  language text check (language ~ '^[a-z]{2}$'),
  zone text check (char_length(zone) <= 40),
  width integer check (width between 0 and 4000),
  seconds integer check (seconds between 0 and 3600),
  scroll integer check (scroll between 0 and 100),
  section text check (section ~ '^[a-z]{1,20}$')
);
create index if not exists hits_at on traylit.hits (at);

alter table traylit.hits enable row level security;
revoke all on schema traylit from public, anon, authenticated;
revoke all on all tables in schema traylit from public, anon, authenticated;

-- One parameter without a name, of type text, is what lets a browser send plain text (see lib/metrics.ts).
create or replace function public.traylit_hit(text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  p jsonb;
begin
  -- Anyone can call this, so a flood ends here: at most 600 hits a minute from all visitors together.
  if octet_length($1) > 1000
     or (select count(*) from traylit.hits where at > now() - interval '1 minute') >= 600 then
    return;
  end if;
  p := $1::jsonb;
  insert into traylit.hits (name, path, entry, referrer, source, browser, system, device, language, zone, width, seconds, scroll, section)
  values (
    p ->> 'name', p ->> 'path', (p ->> 'entry')::boolean, p ->> 'referrer', p ->> 'source', p ->> 'browser',
    p ->> 'system', p ->> 'device', p ->> 'language', p ->> 'zone', (p ->> 'width')::integer,
    (p ->> 'seconds')::integer, (p ->> 'scroll')::integer, p ->> 'section'
  );
exception
  -- What does not fit the table is not a hit of the website.
  when check_violation or not_null_violation or invalid_text_representation or numeric_value_out_of_range
    or string_data_right_truncation or datetime_field_overflow or untranslatable_character then
    return;
end;
$$;
revoke all on function public.traylit_hit(text) from public, authenticated;
grant execute on function public.traylit_hit(text) to anon;

-- Kept for 13 months, as the privacy page says.
create extension if not exists pg_cron with schema pg_catalog;
select cron.schedule('traylit-old-hits', '23 3 * * *', $$delete from traylit.hits where at < now() - interval '13 months'$$);

-- To read in the Supabase dashboard: select * from traylit.daily;
create or replace view traylit.daily with (security_invoker = true) as
select at::date as day,
       count(*) filter (where name = 'view' and entry) as visits,
       count(*) filter (where name = 'view') as views,
       count(*) filter (where name = 'download') as downloads,
       round(avg(seconds) filter (where name = 'leave')) as average_seconds,
       round(avg(scroll) filter (where name = 'leave')) as average_scroll
from traylit.hits group by 1 order by 1 desc;

create or replace view traylit.sources with (security_invoker = true) as
select coalesce(source, referrer, 'direct') as came_from, count(*) as visits
from traylit.hits where name = 'view' and entry and at > now() - interval '30 days'
group by 1 order by 2 desc;

create or replace view traylit.visitors with (security_invoker = true) as
select system, browser, device, zone, count(*) as visits
from traylit.hits where name = 'view' and entry and at > now() - interval '30 days'
group by 1, 2, 3, 4 order by 5 desc;

create or replace view traylit.how_far with (security_invoker = true) as
select section as last_section, count(*) as visits, round(avg(seconds)) as average_seconds
from traylit.hits where name = 'leave' and path = '/' and at > now() - interval '30 days'
group by 1 order by 2 desc;
