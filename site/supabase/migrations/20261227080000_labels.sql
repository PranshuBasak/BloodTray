-- The label of the link that brought a visit ("linkedin") is kept with its first page, with or without a yes to
-- cookies. No number, address or device goes with it.

alter table public.events add column source text check (source ~ '^[a-z0-9][a-z0-9._-]{0,39}$');

-- As before, with the label.
create or replace function public.track(text)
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
  label text;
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

  -- Which link brought the visit, on its first page. A label that is not one word is dropped.
  label := substring(lower(p ->> 'source') from '^[a-z0-9][a-z0-9._-]{0,39}$');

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

  insert into public.events (visitor_id, session_id, consented, name, path, props, source)
  values (
    v_id, s_id, v_id is not null, p ->> 'name', p ->> 'path',
    case when v_id is not null and jsonb_typeof(p -> 'props') = 'object' then p -> 'props' else '{}'::jsonb end,
    case when p ->> 'name' = 'page_view' then label end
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
