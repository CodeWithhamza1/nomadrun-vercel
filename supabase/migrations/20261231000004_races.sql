-- Nomad's Run: races with friends. Run after 20261226000003_levels.sql. Safe to run twice.
-- Rooms with a six-letter code, races, their results, points, the Races leaderboard, and who may listen to a room's live channel.
-- As everywhere in this game players never touch a table: every read and write goes through the functions below, which only ever
-- act for the signed-in player, and it is the database that ranks a race and gives the points.

alter table public.players
  add column if not exists race_points integer not null default 0,
  add column if not exists race_best   integer,                          -- best time in milliseconds
  add column if not exists race_wins   integer not null default 0,
  add column if not exists race_runs   integer not null default 0,
  add column if not exists race_day    date,                             -- the day the next column counts for (UTC)
  add column if not exists race_today  smallint not null default 0,      -- races that gave points on that day
  add column if not exists race_calls  smallint not null default 0,      -- calls in the current minute
  add column if not exists race_calls_at timestamptz not null default now();
create index if not exists players_races on public.players (race_points desc, race_best, id) where listed and username is not null and race_points > 0;
create index if not exists players_races_land on public.players (country, race_points desc, race_best, id) where listed and username is not null and race_points > 0;

create table if not exists public.race_rooms (
  code    text primary key check (code ~ '^[A-Z]{6}$'),
  made_by uuid references public.players (id) on delete set null,
  made_at timestamptz not null default now(),
  used_at timestamptz not null default now()                             -- rooms nobody has used for six hours are cleared away
);
create index if not exists race_rooms_made on public.race_rooms (made_by, made_at desc);
create index if not exists race_rooms_used on public.race_rooms (used_at);
create table if not exists public.race_members (
  code      text not null references public.race_rooms (code) on delete cascade,
  player_id uuid not null references public.players (id) on delete cascade,
  seen_at   timestamptz not null default now(),
  voices    smallint not null default 0,                                 -- keys for voice chat given out to him in this room
  primary key (code, player_id)
);
create index if not exists race_members_player on public.race_members (player_id);
create table if not exists public.races (
  id        uuid primary key default gen_random_uuid(),
  code      text not null,
  layout    smallint not null,
  starts_at timestamptz not null,
  closed    boolean not null default false
);
create index if not exists races_code on public.races (code, starts_at desc);
create index if not exists races_starts on public.races (starts_at);
create table if not exists public.race_results (
  race_id   uuid not null references public.races (id) on delete cascade,
  player_id uuid not null references public.players (id) on delete cascade,
  ms        integer,                                                     -- null: not at the finish yet
  hits      smallint not null default 0,
  tokens    smallint not null default 0,
  done_at   timestamptz,
  quit      boolean not null default false,
  place     smallint,
  points    smallint not null default 0,
  primary key (race_id, player_id)
);
create index if not exists race_results_player on public.race_results (player_id);

alter table public.race_rooms   enable row level security;
alter table public.race_members enable row level security;
alter table public.races        enable row level security;
alter table public.race_results enable row level security;
revoke all on public.race_rooms, public.race_members, public.races, public.race_results from public, anon, authenticated;

-- ---------------------------------------------------------------- helpers, in the schema the API does not expose

-- Who is calling: signed in, with a name, and not more than 60 times a minute. It holds on to the player's row, so whoever also needs
-- a room or a race takes that first: always in the same order, or two phones could wait for each other for ever.
create or replace function game.racer() returns uuid language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  p public.players;
begin
  if me is null then raise exception 'sign in first' using errcode = '42501'; end if;
  select * into p from public.players where id = me for no key update;
  if not found or p.username is null then raise exception 'a name first' using errcode = 'RNAME'; end if;
  if p.race_calls_at > now() - interval '1 minute' then
    if p.race_calls >= 60 then raise exception 'too many calls' using errcode = 'RSLOW'; end if;
    update public.players set race_calls = race_calls + 1 where id = me;
  else
    update public.players set race_calls = 1, race_calls_at = now() where id = me;
  end if;
  return me;
end $$;

-- how a race stands, as every runner in it may see it
create or replace function game.race_view(race uuid) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('race', r.id, 'closed', r.closed,
    'left', case when r.closed then 0 else greatest(0, ceil(extract(epoch from least(
      (select min(x.done_at) from public.race_results x where x.race_id = r.id and x.ms is not null) + interval '45 seconds',
      r.starts_at + interval '6 minutes') - now())))::integer end,
    'list', (select jsonb_agg(jsonb_build_object('id', x.player_id, 'name', p.username, 'country', p.country, 'ms', x.ms, 'hits', x.hits,
      'tokens', x.tokens, 'quit', x.quit, 'place', x.place, 'points', x.points, 'total', p.race_points)
      order by x.ms nulls last, x.hits, x.tokens desc, x.done_at, x.player_id)
      from public.race_results x join public.players p on p.id = x.player_id where x.race_id = r.id))
  from public.races r where r.id = race
$$;

-- A race is over when everybody is at the finish or has given up, 45 seconds after the first one came in, or after six minutes.
-- Then, and only once, places and points are given: 10, 6, 4, 2, for a player's first ten races of a day.
create or replace function game.race_close(race uuid) returns void language plpgsql security definer set search_path = '' as $$
declare
  r public.races;
  x record;
  n smallint := 0;
  today date := (now() at time zone 'utc')::date;
  gain smallint;
begin
  select * into r from public.races where id = race for update;
  if not found or r.closed then return; end if;
  if exists (select 1 from public.race_results where race_id = race and ms is null and not quit)
    and now() < r.starts_at + interval '6 minutes'
    and now() < coalesce((select min(done_at) from public.race_results where race_id = race and ms is not null) + interval '45 seconds', 'infinity') then
    return;
  end if;
  perform 1 from public.players p where p.id in (select player_id from public.race_results where race_id = race) order by p.id for no key update;
  for x in select * from public.race_results where race_id = race and ms is not null order by ms, hits, tokens desc, done_at, player_id loop
    n := n + 1;
    select case when p.race_day = today and p.race_today >= 10 then 0 else (array[10, 6, 4, 2])[n] end into gain from public.players p where p.id = x.player_id;
    update public.race_results set place = n, points = gain where race_id = race and player_id = x.player_id;
    update public.players set
      race_points = race_points + gain,
      race_best = least(coalesce(race_best, x.ms), x.ms),
      race_wins = race_wins + (n = 1)::integer,
      race_runs = race_runs + 1,
      race_today = case when race_day = today then race_today else 0 end + (gain > 0)::integer,
      race_day = today
      where id = x.player_id;
  end loop;
  update public.races set closed = true where id = race;
end $$;

revoke all on function game.racer(), game.race_view(uuid), game.race_close(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------- what the game may call

-- a new room. Answers {"code": "ABCDEF", "now": milliseconds}
create or replace function public.race_open() returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  me uuid := game.racer();
  letters constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ';                    -- no I and no O: they are mistaken for 1 and 0
  c text;
begin
  if (select count(*) from public.race_rooms where made_by = me and made_at > now() - interval '1 hour') >= 20 then return '{"error": "slow"}'; end if;
  -- keep the tables small; points have long been added to the players
  delete from public.race_rooms where used_at < now() - interval '6 hours';
  delete from public.races where starts_at < now() - interval '2 days';
  loop
    select string_agg(substr(letters, 1 + (get_byte(b, i) % 24), 1), '') into c from (select decode(replace(gen_random_uuid()::text, '-', ''), 'hex') as b) q, generate_series(0, 5) i;
    insert into public.race_rooms (code, made_by) values (c, me) on conflict do nothing;
    exit when found;
  end loop;
  delete from public.race_members where player_id = me;
  insert into public.race_members (code, player_id) values (c, me);
  return jsonb_build_object('code', c, 'now', floor(extract(epoch from clock_timestamp()) * 1000));
end $$;

-- into a room, or a sign of life from someone already in it. Answers like race_open, or {"error": "none" | "full"}
create or replace function public.race_join(room text) returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  me uuid;
  c text := upper(regexp_replace(coalesce(room, ''), '[^A-Za-z]', '', 'g'));
  there boolean;
begin
  perform 1 from public.race_rooms where code = c for update;             -- one at a time, so that a fifth can not slip in
  there := found;
  me := game.racer();
  if not there then return '{"error": "none"}'; end if;
  if not exists (select 1 from public.race_members where code = c and player_id = me) then
    delete from public.race_members where code = c and seen_at < now() - interval '12 minutes';
    if (select count(*) from public.race_members where code = c) >= 4 then return '{"error": "full"}'; end if;
    delete from public.race_members where player_id = me;
  end if;
  insert into public.race_members (code, player_id) values (c, me) on conflict (code, player_id) do update set seen_at = now();
  update public.race_rooms set used_at = now() where code = c;
  return jsonb_build_object('code', c, 'now', floor(extract(epoch from clock_timestamp()) * 1000));
end $$;

create or replace function public.race_leave(room text) returns boolean language plpgsql volatile security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
begin
  delete from public.race_members where player_id = me and code = upper(room);
  delete from public.race_rooms r where r.code = upper(room) and not exists (select 1 from public.race_members m where m.code = r.code);
  return true;
end $$;

-- a race for everyone who is ready. If two phones ask at once, both get the same race.
create or replace function public.race_start(room text, roster uuid[]) returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  me uuid;
  r public.races;
  who uuid[];
  there boolean;
begin
  perform 1 from public.race_rooms where code = room for update;
  there := found;
  me := game.racer();
  if not there or not exists (select 1 from public.race_members where code = room and player_id = me) then return '{"error": "none"}'; end if;
  select * into r from public.races where code = room order by starts_at desc limit 1;
  if not found or r.starts_at < now() - interval '20 seconds' then
    select array_agg(player_id) into who from public.race_members where code = room and player_id = any (roster);
    if coalesce(cardinality(who), 0) not between 2 and 4 or not me = any (who) then return '{"error": "alone"}'; end if;
    insert into public.races (code, layout, starts_at)
      values (room, (coalesce(r.layout, floor(random() * 4)::integer) + 1 + floor(random() * 3)::integer) % 4, now() + interval '5 seconds') returning * into r;
    insert into public.race_results (race_id, player_id) select r.id, unnest(who);
    update public.race_rooms set used_at = now() where code = room;
    update public.race_members set seen_at = now() where code = room and player_id = any (who);
  end if;
  return jsonb_build_object('race', r.id, 'layout', r.layout, 'at', floor(extract(epoch from r.starts_at) * 1000),
    'now', floor(extract(epoch from clock_timestamp()) * 1000),
    'roster', (select jsonb_agg(player_id) from public.race_results where race_id = r.id));
end $$;

-- At the finish. Nobody can run it faster than 112 seconds, or be there before that time has really gone by; and a time is never
-- believed to be more than ten seconds better than what this clock saw (the message may have needed a second and a third try).
create or replace function public.race_finish(race uuid, ms integer, hits integer, tokens integer) returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  me uuid;
  r public.races;
  gone integer;
begin
  select * into r from public.races where id = race_finish.race for update;
  me := game.racer();
  if r.id is null or not exists (select 1 from public.race_results x where x.race_id = r.id and x.player_id = me) then return '{"error": "none"}'; end if;
  gone := floor(extract(epoch from now() - r.starts_at) * 1000);
  if coalesce(race_finish.ms, 0) not between 112000 and 360000 or gone < race_finish.ms - 3000
    or coalesce(race_finish.hits, -1) not between 0 and 99 or coalesce(race_finish.tokens, -1) not between 0 and 68 then
    update public.race_results x set quit = true where x.race_id = r.id and x.player_id = me and x.ms is null;
    perform game.race_close(r.id);
    return '{"error": "refused"}';
  end if;
  update public.race_results x set ms = greatest(race_finish.ms, (gone - 10000) / 10 * 10), hits = race_finish.hits, tokens = race_finish.tokens, done_at = now()
    where x.race_id = r.id and x.player_id = me and x.ms is null and not x.quit and not r.closed;
  perform game.race_close(r.id);
  return game.race_view(r.id);
end $$;

-- gave up, or left while the others run on
create or replace function public.race_quit(race uuid) returns boolean language plpgsql volatile security definer set search_path = '' as $$
begin
  perform 1 from public.races where id = race for update;
  update public.race_results x set quit = true where x.race_id = race and x.player_id = auth.uid() and x.ms is null;
  if found then perform game.race_close(race); end if;
  return true;
end $$;

-- how it stands; closes the race when its time has come
create or replace function public.race_state(race uuid) returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  me uuid;
begin
  perform 1 from public.races where id = race for update;
  me := game.racer();
  if not exists (select 1 from public.race_results x where x.race_id = race and x.player_id = me) then return '{"error": "none"}'; end if;
  perform game.race_close(race);
  return game.race_view(race);
end $$;

-- voice chat: may he have a key for the relay? Asked by the game's own server, with the player's token (api/voice.js)
create or replace function public.race_voice(room text) returns boolean language plpgsql volatile security definer set search_path = '' as $$
begin
  update public.race_members set voices = voices + 1 where code = room and player_id = auth.uid() and voices < 40;
  return found;
end $$;

-- is the player in the room this live channel belongs to?
create or replace function public.in_race_room(topic text) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.race_members m where m.player_id = auth.uid() and topic = 'race:' || m.code)
$$;

revoke all on function public.race_open(), public.race_join(text), public.race_leave(text), public.race_start(text, uuid[]), public.race_finish(uuid, integer, integer, integer),
  public.race_quit(uuid), public.race_state(uuid), public.race_voice(text), public.in_race_room(text) from public, anon, authenticated;
grant execute on function public.race_open(), public.race_join(text), public.race_leave(text), public.race_start(text, uuid[]), public.race_finish(uuid, integer, integer, integer),
  public.race_quit(uuid), public.race_state(uuid), public.race_voice(text), public.in_race_room(text) to authenticated;

-- ---------------------------------------------------------------- the live channel of a room (Supabase Realtime)
-- Only who is in the room may listen or speak there.
drop policy if exists "race rooms: listen" on realtime.messages;
create policy "race rooms: listen" on realtime.messages for select to authenticated
  using (extension in ('broadcast', 'presence') and (select public.in_race_room((select realtime.topic()))));
drop policy if exists "race rooms: speak" on realtime.messages;
create policy "race rooms: speak" on realtime.messages for insert to authenticated
  with check (extension in ('broadcast', 'presence') and (select public.in_race_room((select realtime.topic()))));

-- ---------------------------------------------------------------- the leaderboards: the old ones as they were, and three for races
create or replace function public.leaderboard(board text, land text default null) returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if board = 'world' then
    return (select coalesce(jsonb_agg(jsonb_build_array(q.username, q.country, q.rank_score, q.rank_dist, game.level_of(q.stats, q.badges))), '[]') from (
      select p.username, p.country, p.rank_score, p.rank_dist, p.stats, p.badges from public.players p
      where p.listed and p.username is not null and p.rank_score > 0
      order by p.rank_score desc, p.rank_at, p.id limit 50) q);
  elsif board = 'country' then
    return (select coalesce(jsonb_agg(jsonb_build_array(q.username, q.country, q.rank_score, q.rank_dist, game.level_of(q.stats, q.badges))), '[]') from (
      select p.username, p.country, p.rank_score, p.rank_dist, p.stats, p.badges from public.players p
      where p.country = land::char(2) and p.listed and p.username is not null and p.rank_score > 0
      order by p.rank_score desc, p.rank_at, p.id limit 50) q);
  elsif board = 'week' then
    return (select coalesce(jsonb_agg(jsonb_build_array(q.username, q.country, q.score, q.dist, game.level_of(q.stats, q.badges))), '[]') from (
      select p.username, p.country, w.score, w.dist, p.stats, p.badges from public.weekly w join public.players p on p.id = w.player_id
      where w.week = date_trunc('week', now() at time zone 'utc')::date and p.listed and p.username is not null
      order by w.score desc, w.at, w.player_id limit 50) q);
  elsif board = 'countries' then
    -- a country's score is the sum of its ten best players, so a small country can beat a big one
    return (select coalesce(jsonb_agg(jsonb_build_array(q.code, q.total, q.best)), '[]') from (
      select c.code, t.total, t.best from public.countries c cross join lateral (
        select sum(z.rank_score) as total, (array_agg(z.username))[1] as best from (
          select p.rank_score, p.username from public.players p
          where p.country = c.code and p.listed and p.username is not null and p.rank_score > 0
          order by p.rank_score desc, p.rank_at, p.id limit 10) z) t
      where t.total > 0 order by t.total desc, c.code limit 50) q);
  elsif board = 'races' then
    return (select coalesce(jsonb_agg(jsonb_build_array(q.username, q.country, q.race_points, q.race_best, q.race_wins)), '[]') from (
      select p.username, p.country, p.race_points, p.race_best, p.race_wins from public.players p
      where p.listed and p.username is not null and p.race_points > 0
      order by p.race_points desc, p.race_best, p.id limit 50) q);
  elsif board = 'racesland' then
    return (select coalesce(jsonb_agg(jsonb_build_array(q.username, q.country, q.race_points, q.race_best, q.race_wins)), '[]') from (
      select p.username, p.country, p.race_points, p.race_best, p.race_wins from public.players p
      where p.country = land::char(2) and p.listed and p.username is not null and p.race_points > 0
      order by p.race_points desc, p.race_best, p.id limit 50) q);
  elsif board = 'racesnations' then
    return (select coalesce(jsonb_agg(jsonb_build_array(q.code, q.total, q.best)), '[]') from (
      select c.code, t.total, t.best from public.countries c cross join lateral (
        select sum(z.race_points) as total, (array_agg(z.username))[1] as best from (
          select p.race_points, p.username from public.players p
          where p.country = c.code and p.listed and p.username is not null and p.race_points > 0
          order by p.race_points desc, p.race_best, p.id limit 10) z) t
      where t.total > 0 order by t.total desc, c.code limit 50) q);
  end if;
  return null;
end $$;
revoke all on function public.leaderboard(text, text) from public, anon, authenticated;
grant execute on function public.leaderboard(text, text) to service_role;

-- the signed-in player's own place among the racers, always live
create or replace function public.my_race_rank() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  p public.players;
begin
  select * into p from public.players where id = auth.uid();
  if not found then return '{}'; end if;
  return jsonb_build_object('points', p.race_points, 'best', p.race_best, 'wins', p.race_wins, 'races', p.race_runs,
    'today', case when p.race_day = (now() at time zone 'utc')::date then p.race_today else 0 end)
    || case when p.listed and p.username is not null and p.race_points > 0 then jsonb_build_object(
      'world', 1 + (select count(*) from public.players o where o.listed and o.username is not null and o.race_points > 0
        and (o.race_points > p.race_points or (o.race_points = p.race_points and (o.race_best, o.id) < (p.race_best, p.id)))),
      'land', 1 + (select count(*) from public.players o where o.country = p.country and o.listed and o.username is not null and o.race_points > 0
        and (o.race_points > p.race_points or (o.race_points = p.race_points and (o.race_best, o.id) < (p.race_best, p.id))))) else '{}' end;
end $$;
revoke all on function public.my_race_rank() from public, anon, authenticated;
grant execute on function public.my_race_rank() to authenticated;
