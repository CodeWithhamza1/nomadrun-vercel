-- Nomad's Run: notifications. Run after 20261231000004_races.sql. Safe to run twice: devices, dates you have changed and the keys stay.
-- Which devices want them, which days are celebrated, and a clock that asks the game's server every fifteen minutes to send what is due.
-- None of it can be reached by players. The functions at the end are for the game's own server only.

create table if not exists game.push_devices (
  id         bigint generated always as identity primary key,
  endpoint   text not null unique check (length(endpoint) <= 800),       -- the address the browser maker gave this device
  p256dh     text not null check (length(p256dh) between 80 and 100),    -- its public key and its secret: what is sent is encrypted with them
  auth       text not null check (length(auth) between 16 and 40),
  zone       text not null default 'Asia/Karachi',                       -- time zone, so that nothing arrives at night
  land       char(2),                                                    -- PK gets the Pakistani events
  reminders  boolean not null default true,
  events     boolean not null default true,
  streak     smallint not null default 0,
  seen_at    timestamptz not null default now(),                         -- last time the game was open
  step       smallint not null default 0,                                -- reminders sent since then
  said_at    timestamptz,                                                -- last notification
  said_event text,
  made_at    timestamptz not null default now()
);
create index if not exists push_devices_seen on game.push_devices (seen_at);

-- The calendar. One row is one notification on one day, at `hour` on the player's own clock. Change, add or delete rows at any time in
-- the Table Editor (schema "game"). land: PK, or empty for everybody. A row without a title is a day on which nothing is sent at all.
create table if not exists game.push_events (
  id    text primary key,
  day   date not null,
  land  char(2),
  hour  smallint not null default 11 check (hour between 9 and 20),
  title text check (length(title) <= 60),
  body  text check (length(body) <= 160)
);
create index if not exists push_events_day on game.push_events (day);

create table if not exists game.push_settings (k text primary key, v text not null);
insert into game.push_settings (k, v) values
  ('site', 'https://nomadsrun.vercel.app'),                              -- where the game lives
  ('pass', replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''))  -- how the game's server knows this clock. Made here, never shown
on conflict (k) do nothing;

alter table game.push_devices  enable row level security;
alter table game.push_events   enable row level security;
alter table game.push_settings enable row level security;
revoke all on game.push_devices, game.push_events, game.push_settings from public, anon, authenticated;

-- days with a fixed date
insert into game.push_events (id, day, land, hour, title, body)
select y || '-' || e.id, make_date(y, e.m, e.d), e.land, e.hour, e.title, e.body
from generate_series(2027, 2031) y, (values
  ('new-year',      1,  1, null, 11, 'Happy New Year!', 'New year, same storm behind you. Start it with a run.'),
  ('baloch-day',    3,  2, 'PK', 11, 'Happy Baloch Culture Day', 'Turban on, sandals tied. Today the road belongs to you.'),
  ('punjab-day',    3, 14, 'PK', 11, 'Happy Punjab Culture Day', 'Pagri, dhol and a good run. What else does a day need?'),
  ('pakistan-day',  3, 23, 'PK', 10, 'Pakistan Day Mubarak', '23 March: one promise, one country. Take a victory run today.'),
  ('azadi',         8, 14, 'PK', 10, 'Jashn-e-Azadi Mubarak!', 'Pakistan Zindabad! Run for the green and white today.'),
  ('pashtun-day',   9, 23, 'PK', 11, 'Happy Pashtun Culture Day', 'From the mountain passes to the plains: a run for the day.'),
  ('gilgit-day',   11,  1, 'PK', 11, 'Happy Gilgit-Baltistan Day', 'High peaks and cold air. A good day for the mountain road.'),
  ('iqbal-day',    11,  9, 'PK', 11, 'Iqbal Day', 'The poet of the shaheen was born today. Aim high and keep running.'),
  ('quaid-day',    12, 25, 'PK', 11, 'Quaid-e-Azam Day', 'Remembering the founder of our country today. And a happy Christmas to all who celebrate.')
) e (id, m, d, land, hour, title, body)
on conflict (id) do nothing;

-- Sindhi Culture Day is the first Sunday of December
insert into game.push_events (id, day, land, hour, title, body)
select y || '-sindh-day', make_date(y, 12, 1) + ((7 - extract(dow from make_date(y, 12, 1))::int) % 7), 'PK', 11,
  'Happy Sindhi Culture Day', 'Ajrak on, topi straight. Show them how a Sindhi runs!'
from generate_series(2027, 2031) y
on conflict (id) do nothing;

-- Days that depend on the moon. Nobody knows them for certain in advance, so each greeting goes out on a day that is right either way:
-- on the second or third possible day of Eid, and on the evening of the second possible day of Ramadan.
insert into game.push_events (id, day, land, hour, title, body) values
  ('2027-ramadan-1448', date '2027-02-09', 'PK', 20, 'Ramadan Mubarak', 'May this month bring you peace and ease. The road waits until you have time for it.'),
  ('2027-eid-fitr-1448', date '2027-03-11', 'PK', 12, 'Eid Mubarak!', 'Wishing you and your family a happy Eid ul-Fitr. A short run between the visits?'),
  ('2027-eid-adha-1448', date '2027-05-18', 'PK', 12, 'Eid ul-Adha Mubarak!', 'Happy Eid to you and your family. The nomads have saved you a place by the fire.'),
  ('2028-ramadan-1449', date '2028-01-29', 'PK', 20, 'Ramadan Mubarak', 'May this month bring you peace and ease. The road waits until you have time for it.'),
  ('2028-eid-fitr-1449', date '2028-02-28', 'PK', 12, 'Eid Mubarak!', 'Wishing you and your family a happy Eid ul-Fitr. A short run between the visits?'),
  ('2028-eid-adha-1449', date '2028-05-07', 'PK', 12, 'Eid ul-Adha Mubarak!', 'Happy Eid to you and your family. The nomads have saved you a place by the fire.'),
  ('2029-ramadan-1450', date '2029-01-17', 'PK', 20, 'Ramadan Mubarak', 'May this month bring you peace and ease. The road waits until you have time for it.'),
  ('2029-eid-fitr-1450', date '2029-02-16', 'PK', 12, 'Eid Mubarak!', 'Wishing you and your family a happy Eid ul-Fitr. A short run between the visits?'),
  ('2029-eid-adha-1450', date '2029-04-26', 'PK', 12, 'Eid ul-Adha Mubarak!', 'Happy Eid to you and your family. The nomads have saved you a place by the fire.'),
  ('2030-ramadan-1451', date '2030-01-06', 'PK', 20, 'Ramadan Mubarak', 'May this month bring you peace and ease. The road waits until you have time for it.'),
  ('2030-eid-fitr-1451', date '2030-02-06', 'PK', 12, 'Eid Mubarak!', 'Wishing you and your family a happy Eid ul-Fitr. A short run between the visits?'),
  ('2030-eid-adha-1451', date '2030-04-15', 'PK', 12, 'Eid ul-Adha Mubarak!', 'Happy Eid to you and your family. The nomads have saved you a place by the fire.'),
  ('2030-ramadan-1452', date '2030-12-27', 'PK', 20, 'Ramadan Mubarak', 'May this month bring you peace and ease. The road waits until you have time for it.'),
  ('2031-eid-fitr-1452', date '2031-01-26', 'PK', 12, 'Eid Mubarak!', 'Wishing you and your family a happy Eid ul-Fitr. A short run between the visits?'),
  ('2031-eid-adha-1452', date '2031-04-04', 'PK', 12, 'Eid ul-Adha Mubarak!', 'Happy Eid to you and your family. The nomads have saved you a place by the fire.')
on conflict (id) do nothing;

-- 9 and 10 Muharram, with a day to spare for the moon: nothing is sent in Pakistan
insert into game.push_events (id, day, land) values
  ('quiet-2027-06-14', date '2027-06-14', 'PK'),
  ('quiet-2027-06-15', date '2027-06-15', 'PK'),
  ('quiet-2027-06-16', date '2027-06-16', 'PK'),
  ('quiet-2028-06-02', date '2028-06-02', 'PK'),
  ('quiet-2028-06-03', date '2028-06-03', 'PK'),
  ('quiet-2028-06-04', date '2028-06-04', 'PK'),
  ('quiet-2029-05-22', date '2029-05-22', 'PK'),
  ('quiet-2029-05-23', date '2029-05-23', 'PK'),
  ('quiet-2029-05-24', date '2029-05-24', 'PK'),
  ('quiet-2030-05-11', date '2030-05-11', 'PK'),
  ('quiet-2030-05-12', date '2030-05-12', 'PK'),
  ('quiet-2030-05-13', date '2030-05-13', 'PK'),
  ('quiet-2031-05-01', date '2031-05-01', 'PK'),
  ('quiet-2031-05-02', date '2031-05-02', 'PK'),
  ('quiet-2031-05-03', date '2031-05-03', 'PK')
on conflict (id) do nothing;

-- ---------------------------------------------------------------- for the game's server

-- a device says yes, or comes back with new details
create or replace function public.push_save(device jsonb) returns boolean language plpgsql volatile security definer set search_path = '' as $$
declare
  z text := device ->> 'zone';
begin
  begin
    perform now() at time zone z;
  exception when others then
    z := null;
  end;
  /* a bound on what somebody could pile up here by hand */
  if (select count(*) from game.push_devices where made_at > now() - interval '1 hour') > 3000 then return false; end if;
  insert into game.push_devices as d (endpoint, p256dh, auth, zone, land, reminders, events, streak)
  values (device ->> 'endpoint', device ->> 'p256dh', device ->> 'auth', coalesce(z, 'Asia/Karachi'), nullif(device ->> 'land', ''),
    coalesce((device ->> 'reminders')::boolean, true), coalesce((device ->> 'events')::boolean, true),
    least(9999, greatest(0, coalesce((device ->> 'streak')::integer, 0))))
  on conflict (endpoint) do update set p256dh = excluded.p256dh, auth = excluded.auth, zone = excluded.zone, land = excluded.land,
    reminders = excluded.reminders, events = excluded.events, streak = excluded.streak, seen_at = now(), step = 0;
  return true;
end $$;

-- the game is open on it. false: this device is not known (any more)
create or replace function public.push_seen(address text, streak integer default 0) returns boolean language plpgsql volatile security definer set search_path = '' as $$
begin
  update game.push_devices d set seen_at = now(), step = 0, streak = least(9999, greatest(0, push_seen.streak)) where d.endpoint = address;
  return found;
end $$;

-- a device says no, or the browser maker says that it is gone
create or replace function public.push_drop(addresses text[]) returns integer language plpgsql volatile security definer set search_path = '' as $$
declare
  n integer;
begin
  delete from game.push_devices where endpoint = any (addresses);
  get diagnostics n = row_count;
  return n;
end $$;

-- the keys the messages are signed with: made by the server the first time, kept here from then on
create or replace function public.push_keys(fresh jsonb default null) returns jsonb language plpgsql volatile security definer set search_path = '' as $$
begin
  if fresh is not null then
    insert into game.push_settings (k, v) values ('keys', fresh::text) on conflict (k) do nothing;
  end if;
  return (select v::jsonb from game.push_settings where k = 'keys');
end $$;

-- What has to be sent right now, at most `most` at a time. Whatever is handed out counts as sent, so two calls at once never send twice.
--   an event    on its day, from its hour until nine in the evening
--   a reminder  between five and nine in the evening, ten hours, three days, a week and two weeks after the last visit, then no more;
--               never within twenty hours of another notification, and not on a day with an event or a quiet day
create or replace function public.push_due(pass text, most integer default 300) returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  a jsonb;
  b jsonb;
begin
  if pass is distinct from (select v from game.push_settings where k = 'pass') then raise exception 'wrong pass' using errcode = '42501'; end if;
  insert into game.push_settings (k, v) values ('asked', now()::text) on conflict (k) do update set v = excluded.v;
  delete from game.push_devices where seen_at < now() - interval '200 days';

  with due as (
    select d.id, e.id as event, e.title, e.body
    from game.push_devices d
    cross join lateral (
      select x.* from game.push_events x
      where x.day = (now() at time zone d.zone)::date and x.title is not null and (x.land is null or x.land = d.land)
        and extract(hour from now() at time zone d.zone) between x.hour and 20
      order by x.land nulls last, x.id limit 1) e
    where d.events and d.said_event is distinct from e.id and d.seen_at < now() - interval '20 minutes'
    limit most for update of d skip locked
  ), said as (
    update game.push_devices d set said_at = now(), said_event = due.event from due where d.id = due.id
    returning d.endpoint, d.p256dh, d.auth, due.title, due.body
  ) select jsonb_agg(to_jsonb(said)) into a from said;

  with due as (
    select d.id
    from game.push_devices d
    where d.reminders and d.step < 4
      and d.seen_at <= now() - (array['10 hours', '3 days', '7 days', '14 days'])[d.step + 1]::interval
      and (d.said_at is null or d.said_at < now() - interval '20 hours')
      and extract(hour from now() at time zone d.zone) between 17 and 20
      and not exists (select 1 from game.push_events x where x.day = (now() at time zone d.zone)::date
        and (x.land is null or x.land = d.land) and (x.title is null or d.events))
    order by d.seen_at desc limit greatest(0, most - coalesce(jsonb_array_length(a), 0)) for update of d skip locked
  ), said as (
    update game.push_devices d set said_at = now(), step = d.step + 1 from due where d.id = due.id
    returning d.endpoint, d.p256dh, d.auth, d.step, case when d.seen_at > now() - interval '44 hours' then d.streak else 0 end as streak
  ) select jsonb_agg(to_jsonb(said)) into b from said;
  return coalesce(a, '[]') || coalesce(b, '[]');
end $$;

-- for the setup page: how many devices, when the clock last asked
create or replace function public.push_state() returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('devices', (select count(*) from game.push_devices),
    'asked', (select extract(epoch from now() - v::timestamptz)::integer from game.push_settings where k = 'asked'))
$$;

revoke all on function public.push_save(jsonb), public.push_seen(text, integer), public.push_drop(text[]), public.push_keys(jsonb),
  public.push_due(text, integer), public.push_state() from public, anon, authenticated;
grant execute on function public.push_save(jsonb), public.push_seen(text, integer), public.push_drop(text[]), public.push_keys(jsonb),
  public.push_due(text, integer), public.push_state() to service_role;

-- ---------------------------------------------------------------- the clock: Supabase's own pg_cron calls the server with pg_net

create or replace function game.push_call() returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  /* nobody to write to: no need to wake the server */
  if not exists (select 1 from game.push_devices) then
    insert into game.push_settings (k, v) values ('asked', now()::text) on conflict (k) do update set v = excluded.v;
    return;
  end if;
  perform net.http_post(
    url := (select v from game.push_settings where k = 'site') || '/api/notify',
    body := jsonb_build_object('pass', (select v from game.push_settings where k = 'pass')),
    headers := '{"Content-Type": "application/json"}'::jsonb,
    timeout_milliseconds := 20000);
end $$;
revoke all on function game.push_call() from public, anon, authenticated;

do $$
begin
  create extension if not exists pg_cron with schema pg_catalog;
  create extension if not exists pg_net with schema extensions;
  perform cron.schedule('nomadsrun-notifications', '3,18,33,48 * * * *', 'select game.push_call()');
exception when others then
  raise warning 'The clock could not be set: %. Turn on pg_cron and pg_net under Database, Extensions, then run this file again.', sqlerrm;
end $$;
