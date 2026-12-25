-- Nomad's Run: accounts, progress and runs.
-- Players never touch a table directly. Row level security is on with no policies, and every read or write
-- goes through the three functions at the end, which only ever act on the signed-in player.

create table public.countries (code char(2) primary key check (code ~ '^[A-Z]{2}$'));
insert into public.countries select unnest(string_to_array('AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW', ' '));

-- names nobody may take: staff-like names must match whole, rude words match anywhere in a name
create table public.blocked_names (word text primary key check (word = lower(word)), anywhere boolean not null default true);
insert into public.blocked_names (word, anywhere) values
  ('admin', false), ('administrator', false), ('moderator', false), ('mod', false), ('support', false), ('system', false),
  ('official', false), ('nomadsrun', false), ('nomad', false), ('player', false), ('guest', false), ('null', false), ('undefined', false),
  ('fuck', true), ('shit', true), ('bitch', true), ('cunt', true), ('nigg', true), ('faggot', true), ('whore', true), ('slut', true),
  ('porn', true), ('rapist', true), ('hitler', true), ('chutiya', true), ('chutia', true), ('madarchod', true), ('behenchod', true),
  ('bhenchod', true), ('gandu', true), ('harami', true), ('randi', false);

create table public.players (
  id         uuid primary key references auth.users (id) on delete cascade,
  username   text check (username ~ '^[A-Za-z0-9_]{3,16}$'),
  country    char(2) references public.countries (code),
  listed     boolean not null default true,              -- false hides a player from every leaderboard
  coins      integer not null default 100 check (coins >= 0),
  shards     integer[] not null default '{0,0,0,0,0,0,0}' check (cardinality(shards) = 7),
  heroes     integer[] not null default '{0}',
  outfits    integer[] not null default '{0}',
  cloaks     integer[] not null default '{0}',
  hero       smallint not null default 0,
  outfit     smallint not null default 0,
  cloak      smallint not null default 0,
  -- personal bests as the device reports them, shown only to the player
  best       bigint not null default 0,
  best_dist  integer not null default 0,
  best_level integer not null default 1,
  -- bests from runs that passed the checks below; leaderboards use only these
  rank_score integer not null default 0,
  rank_dist  integer not null default 0,
  rank_hero  smallint not null default 0,
  rank_at    timestamptz not null default now(),
  stats      jsonb not null default '{}',
  maps       jsonb not null default '{}',
  badges     jsonb not null default '{}',
  created_at timestamptz not null default now(),
  seen_at    timestamptz not null default now(),
  calls      smallint not null default 0,                -- syncs in the current minute
  calls_at   timestamptz not null default now()
);
create unique index players_username on public.players (lower(username));
create index players_world on public.players (rank_score desc, rank_at, id) include (username, country, rank_dist, rank_hero)
  where listed and username is not null and rank_score > 0;
create index players_country on public.players (country, rank_score desc, rank_at, id) include (username, rank_dist, rank_hero)
  where listed and username is not null and rank_score > 0;

-- the latest 30 runs of each player
create table public.runs (
  id         uuid primary key,
  player_id  uuid not null references public.players (id) on delete cascade,
  score      integer not null,
  dist       integer not null,
  level      integer not null,
  coins      integer not null,
  secs       integer not null,
  hero       smallint not null,
  biome      smallint not null,
  difficulty smallint not null,
  jinn       smallint not null,
  continues  smallint not null,
  cause      text not null,
  counted    boolean not null,                           -- false: failed the checks, never ranked
  started_at timestamptz not null
);
create index runs_player on public.runs (player_id, started_at desc);

-- best run of each player in each week; weeks start on Monday 00:00 UTC, which is 5 AM in Pakistan
create table public.weekly (
  week      date not null,
  player_id uuid not null references public.players (id) on delete cascade,
  score     integer not null,
  dist      integer not null,
  hero      smallint not null,
  at        timestamptz not null,
  primary key (week, player_id)
);
create index weekly_top on public.weekly (week, score desc, at, player_id);
create index weekly_player on public.weekly (player_id);

-- one row per change set a device has sent. A change set that arrives twice is found here and ignored,
-- so coins are added exactly once however bad the connection is.
create table public.changes (
  op        uuid primary key,
  player_id uuid not null references public.players (id) on delete cascade,
  coins     integer not null,
  guest     boolean not null default false,              -- progress made before signing in; kept for good
  at        timestamptz not null default now()
);
create index changes_player on public.changes (player_id, at desc);

alter table public.countries     enable row level security;
alter table public.blocked_names enable row level security;
alter table public.players       enable row level security;
alter table public.runs          enable row level security;
alter table public.weekly        enable row level security;
alter table public.changes       enable row level security;
revoke all on public.countries, public.blocked_names, public.players, public.runs, public.weekly, public.changes from public, anon, authenticated;

-- ---------------------------------------------------------------- helpers, in a schema the API does not expose
create schema if not exists game;
revoke all on schema game from public, anon, authenticated;

-- a whole number held to its limits; anything that is missing or not a number becomes `other`
create function game.int_of(v jsonb, lo bigint, hi bigint, other bigint) returns bigint language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(v) = 'number' then least(greatest(round((v #>> '{}')::numeric), lo), hi)::bigint else other end
$$;
create function game.uuid_of(v text) returns uuid language sql immutable set search_path = '' as $$
  select case when v ~* '^[0-9a-f]{8}-([0-9a-f]{4}-){3}[0-9a-f]{12}$' then v::uuid end
$$;
-- adds counters: {"jump": 3} + {"jump": 2, "slide": 1} = {"jump": 5, "slide": 1}
create function game.add_counts(a jsonb, b jsonb) returns jsonb language sql immutable set search_path = '' as $$
  select a || coalesce(jsonb_object_agg(k, game.int_of(a -> k, 0, 1000000000000, 0) + game.int_of(v, 0, 1000000000, 0)), '{}')
  from (select key as k, value as v from jsonb_each(case when jsonb_typeof(b) = 'object' then b else '{}' end)
        where key ~ '^[A-Za-z0-9_-]{1,24}$' limit 40) q
$$;
-- everything owned on either side, never anything lost
create function game.merge_owned(a integer[], b jsonb) returns integer[] language sql immutable set search_path = '' as $$
  select array(select distinct n from (
    select unnest(a) as n
    union select game.int_of(value, 0, 63, 0)::integer from jsonb_array_elements(case when jsonb_typeof(b) = 'array' then b else '[]' end)
    where jsonb_typeof(value) = 'number') q order by n)
$$;
-- could this run have happened? The game tops out at 66 m/s, and combo, goal and level bonuses set the score limit.
create function game.run_ok(score bigint, dist bigint, secs bigint) returns boolean language sql immutable set search_path = '' as $$
  select dist <= secs * 66 + 60 and score <= 4000 + dist * 45 + 130 * power(dist / 250.0, 2)
$$;
create function game.name_state(name text, me uuid) returns text language sql stable set search_path = '' as $$
  select case
    when name is null or name !~ '^[A-Za-z0-9_]{3,16}$' then 'bad'
    when exists (select 1 from public.blocked_names b where case when b.anywhere then strpos(lower(name), b.word) > 0 else lower(name) = b.word end) then 'blocked'
    when exists (select 1 from public.players p where lower(p.username) = lower(name) and p.id is distinct from me) then 'taken'
    else 'free' end
$$;

-- ---------------------------------------------------------------- what the game may call

-- 'free', 'taken', 'blocked' or 'bad'; used while someone types a name
create function public.check_username(name text) returns text language sql stable security definer set search_path = '' as $$
  select game.name_state(name, auth.uid())
$$;

-- name and country; answers {"ok": true} or {"error": "taken" | "blocked" | "bad" | "country"}
create function public.save_identity(name text, country text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  state text := game.name_state(name, me);
begin
  if me is null then raise exception 'sign in first' using errcode = '42501'; end if;
  if state <> 'free' then return jsonb_build_object('error', state); end if;
  if not exists (select 1 from public.countries c where c.code = save_identity.country) then return jsonb_build_object('error', 'country'); end if;
  insert into public.players as p (id, username, country) values (me, name, save_identity.country)
    on conflict (id) do update set username = excluded.username, country = excluded.country;
  return jsonb_build_object('ok', true);
exception when unique_violation then return jsonb_build_object('error', 'taken');
end $$;

-- one call does it all: takes what changed on the device, answers with the player as the server now has them
create function public.sync_player(change jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  meta jsonb := coalesce(auth.jwt() -> 'user_metadata', '{}');
  p public.players;
  op uuid := game.uuid_of(change ->> 'op');
  fresh boolean := false;
  gain integer := game.int_of(change -> 'coins', -1000000, 1000000, 0);
  r jsonb; rid uuid; score bigint; dist bigint; secs bigint; good boolean; began timestamptz; wk date; k text;
begin
  if me is null then raise exception 'sign in first' using errcode = '42501'; end if;

  select * into p from public.players where id = me for update;
  if not found then
    insert into public.players (id) values (me) on conflict (id) do nothing;
    -- the name and country typed on the sign-up form, if they are still free
    if game.name_state(meta ->> 'username', me) = 'free' and exists (select 1 from public.countries c where c.code = meta ->> 'country') then
      begin
        update public.players set username = meta ->> 'username', country = meta ->> 'country' where id = me and username is null;
      exception when unique_violation then null; -- taken a moment ago: the game asks for another
      end;
    end if;
    -- a profile file exported from this account can not be brought back in as guest progress
    insert into public.changes (op, player_id, coins, guest) values (me, me, 0, true) on conflict do nothing;
    select * into p from public.players where id = me for update;
  end if;

  if p.calls_at > now() - interval '1 minute' then
    if p.calls >= 40 then return jsonb_build_object('slow', true); end if;
    p.calls := p.calls + 1;
  else
    p.calls := 1; p.calls_at := now();
  end if;

  if op is not null then
    insert into public.changes (op, player_id, coins, guest) values (op, me, gain, coalesce(change -> 'guest' = 'true', false)) on conflict do nothing;
    fresh := found;
  end if;
  if fresh then
    p.coins := least(greatest(p.coins + gain, 0), 100000000);
    p.shards := array(select least(greatest(p.shards[i] + game.int_of(change -> 'shards' -> (i - 1), -10000, 10000, 0), 0), 1000000)::integer from generate_series(1, 7) i);
    p.heroes := game.merge_owned(p.heroes, change -> 'heroes');
    p.outfits := game.merge_owned(p.outfits, change -> 'outfits');
    p.cloaks := game.merge_owned(p.cloaks, change -> 'cloaks');
    p.best := greatest(p.best, game.int_of(change -> 'best', 0, 1000000000000, 0));
    p.best_dist := greatest(p.best_dist, game.int_of(change -> 'bestDist', 0, 1000000000, 0));
    p.best_level := greatest(p.best_level, game.int_of(change -> 'bestLevel', 1, 1000000, 1));
    p.stats := game.add_counts(p.stats, change -> 'stats');
    foreach k in array array['powers', 'met', 'beaten', 'biomes', 'heroes', 'ends'] loop
      p.maps := p.maps || jsonb_build_object(k, game.add_counts(coalesce(p.maps -> k, '{}'), change -> 'maps' -> k));
    end loop;
    -- a badge keeps the day it was first earned
    p.badges := p.badges || coalesce((select jsonb_object_agg(b.key, game.int_of(b.value, 1, 100000000000000, 1)) from (
      select key, value from jsonb_each(case when jsonb_typeof(change -> 'badges') = 'object' then change -> 'badges' else '{}' end)
      where key ~ '^[A-Za-z0-9_-]{1,24}$' limit 60) b where not p.badges ? b.key), '{}');
    -- worn items: last change wins, but only something owned
    if game.int_of(change -> 'hero', -1, 63, -1) = any (p.heroes) then p.hero := game.int_of(change -> 'hero', -1, 63, -1); end if;
    if game.int_of(change -> 'outfit', -1, 63, -1) = any (p.outfits) then p.outfit := game.int_of(change -> 'outfit', -1, 63, -1); end if;
    if game.int_of(change -> 'cloak', -1, 63, -1) = any (p.cloaks) then p.cloak := game.int_of(change -> 'cloak', -1, 63, -1); end if;
  end if;

  -- runs carry their own id, so sending one again (after "Continue", or a lost reply) corrects it instead of adding it
  for r in select value from jsonb_array_elements(case when jsonb_typeof(change -> 'runs') = 'array' then change -> 'runs' else '[]' end) limit 200 loop
    rid := game.uuid_of(r ->> 'id');
    continue when rid is null;
    score := game.int_of(r -> 'score', 0, 2000000000, 0); dist := game.int_of(r -> 'dist', 0, 2000000000, 0); secs := game.int_of(r -> 'time', 0, 86400, 0);
    began := to_timestamp(game.int_of(r -> 'at', 0, 100000000000000, 0) / 1000.0);
    if began > now() then began := now() - make_interval(secs => secs); end if; -- a phone whose clock runs ahead
    good := game.run_ok(score, dist, secs) and began + make_interval(secs => secs) <= now() + interval '2 minutes';
    insert into public.runs as o (id, player_id, score, dist, level, coins, secs, hero, biome, difficulty, jinn, continues, cause, counted, started_at)
    values (rid, me, score, dist, game.int_of(r -> 'level', 1, 1000000, 1), game.int_of(r -> 'coins', 0, 1000000, 0), secs, game.int_of(r -> 'hero', 0, 63, 0),
      game.int_of(r -> 'biome', 0, 63, 0), game.int_of(r -> 'difficulty', 0, 2, 0), game.int_of(r -> 'jinn', 0, 30000, 0), game.int_of(r -> 'continues', 0, 30000, 0),
      left(regexp_replace(coalesce(r ->> 'cause', ''), '[^a-z]', '', 'g'), 12), good, began)
    on conflict (id) do update set score = excluded.score, dist = excluded.dist, level = excluded.level, coins = excluded.coins, secs = excluded.secs,
      biome = excluded.biome, jinn = excluded.jinn, continues = excluded.continues, cause = excluded.cause, counted = excluded.counted
      where o.player_id = me and excluded.dist >= o.dist;
    continue when not found or not good or score = 0;
    if score > p.rank_score then p.rank_score := score; p.rank_dist := dist; p.rank_hero := game.int_of(r -> 'hero', 0, 63, 0); p.rank_at := now(); end if;
    -- a run played offline counts for the week it was played in, up to a week back
    wk := date_trunc('week', greatest(began, now() - interval '7 days') at time zone 'utc')::date;
    insert into public.weekly as w (week, player_id, score, dist, hero, at) values (wk, me, score, dist, game.int_of(r -> 'hero', 0, 63, 0), now())
    on conflict (week, player_id) do update set score = excluded.score, dist = excluded.dist, hero = excluded.hero, at = excluded.at where excluded.score > w.score;
  end loop;

  update public.players set coins = p.coins, shards = p.shards, heroes = p.heroes, outfits = p.outfits, cloaks = p.cloaks, hero = p.hero, outfit = p.outfit,
    cloak = p.cloak, best = p.best, best_dist = p.best_dist, best_level = p.best_level, rank_score = p.rank_score, rank_dist = p.rank_dist, rank_hero = p.rank_hero,
    rank_at = p.rank_at, stats = p.stats, maps = p.maps, badges = p.badges, seen_at = now(), calls = p.calls, calls_at = p.calls_at where id = me;

  -- keep storage small: the last 30 runs and the last 40 change sets
  delete from public.runs where player_id = me and id in (select id from public.runs where player_id = me order by started_at desc offset 30);
  delete from public.changes c where c.player_id = me and not c.guest and c.op in (select x.op from public.changes x where x.player_id = me and not x.guest order by x.at desc offset 40);

  return jsonb_build_object(
    'player', jsonb_build_object('id', p.id, 'name', p.username, 'country', p.country, 'created', floor(extract(epoch from p.created_at) * 1000)),
    'progress', jsonb_build_object('best', p.best, 'bestDist', p.best_dist, 'bestLevel', p.best_level, 'coins', p.coins, 'shards', p.shards, 'heroes', p.heroes,
      'outfits', p.outfits, 'cloaks', p.cloaks, 'hero', p.hero, 'outfit', p.outfit, 'cloak', p.cloak),
    'stats', p.stats, 'maps', p.maps, 'badges', p.badges)
    || case when change -> 'history' = 'true' then jsonb_build_object('runs', coalesce((select jsonb_agg(jsonb_build_object('id', q.id,
      'at', floor(extract(epoch from q.started_at) * 1000), 'dist', q.dist, 'score', q.score, 'level', q.level, 'coins', q.coins, 'time', q.secs, 'hero', q.hero,
      'biome', q.biome, 'difficulty', q.difficulty, 'jinn', q.jinn, 'continues', q.continues, 'cause', q.cause) order by q.started_at desc)
      from public.runs q where q.player_id = me), '[]')) else '{}' end;
end $$;

revoke all on function public.check_username(text), public.save_identity(text, text), public.sync_player(jsonb) from public, anon, authenticated;
grant execute on function public.check_username(text) to anon, authenticated;
grant execute on function public.save_identity(text, text), public.sync_player(jsonb) to authenticated;
