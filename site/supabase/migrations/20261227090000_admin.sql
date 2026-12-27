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
