-- Nomad's Run: leaderboards and email limits. Run after 20261223000001_accounts.sql.
-- The boards are read only by the game's own server function, which caches them, so ten thousand players
-- opening the leaderboard in the same minute cost the database one query.

alter table public.players add column banned boolean not null default false; -- true: hidden for good, the player can not undo it

create function public.leaderboard(board text, land text default null) returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if board = 'world' then
    return (select coalesce(jsonb_agg(jsonb_build_array(q.username, q.country, q.rank_score, q.rank_dist)), '[]') from (
      select p.username, p.country, p.rank_score, p.rank_dist from public.players p
      where p.listed and p.username is not null and p.rank_score > 0
      order by p.rank_score desc, p.rank_at, p.id limit 50) q);
  elsif board = 'country' then
    return (select coalesce(jsonb_agg(jsonb_build_array(q.username, q.country, q.rank_score, q.rank_dist)), '[]') from (
      select p.username, p.country, p.rank_score, p.rank_dist from public.players p
      where p.country = land::char(2) and p.listed and p.username is not null and p.rank_score > 0
      order by p.rank_score desc, p.rank_at, p.id limit 50) q);
  elsif board = 'week' then
    return (select coalesce(jsonb_agg(jsonb_build_array(q.username, q.country, q.score, q.dist)), '[]') from (
      select p.username, p.country, w.score, w.dist from public.weekly w join public.players p on p.id = w.player_id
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
  end if;
  return null;
end $$;

-- the signed-in player's own places, always live
create function public.my_rank() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  p public.players;
  w public.weekly;
  this_week date := date_trunc('week', now() at time zone 'utc')::date;
  r jsonb;
begin
  select * into p from public.players where id = auth.uid();
  if not found then return '{}'; end if;
  r := jsonb_build_object('name', p.username, 'country', p.country, 'listed', p.listed, 'banned', p.banned, 'score', p.rank_score, 'dist', p.rank_dist);
  if not p.listed or p.username is null then return r; end if;
  if p.rank_score > 0 then
    r := r || jsonb_build_object(
      'world', 1 + (select count(*) from public.players o where o.listed and o.username is not null and o.rank_score > 0
        and o.rank_score >= p.rank_score and (o.rank_score > p.rank_score or (o.rank_at, o.id) < (p.rank_at, p.id))),
      'land', 1 + (select count(*) from public.players o where o.country = p.country and o.listed and o.username is not null and o.rank_score > 0
        and o.rank_score >= p.rank_score and (o.rank_score > p.rank_score or (o.rank_at, o.id) < (p.rank_at, p.id))));
  end if;
  select * into w from public.weekly where week = this_week and player_id = p.id;
  if found then
    r := r || jsonb_build_object('weekScore', w.score, 'weekDist', w.dist,
      'week', 1 + (select count(*) from public.weekly o join public.players q on q.id = o.player_id
        where o.week = this_week and o.score >= w.score and (o.score > w.score or (o.at, o.player_id) < (w.at, w.player_id)) and q.listed and q.username is not null));
  end if;
  return r;
end $$;

-- a player may leave the leaderboards and come back; a banned one may not
create function public.set_listed(show boolean) returns boolean language sql security definer set search_path = '' as $$
  update public.players set listed = coalesce(show, true) and not banned where id = auth.uid() returning listed
$$;

-- ---------------------------------------------------------------- email limits
-- Every code email is written down here first. `who` and `place` are scrambled forms of the address and the network.
create table public.mail_log (
  id    bigint generated always as identity primary key,
  who   text not null,
  place text not null,
  at    timestamptz not null default now()
);
create index mail_log_at on public.mail_log (at);
alter table public.mail_log enable row level security;
revoke all on public.mail_log from public, anon, authenticated;

-- seconds to wait before this email may be sent: 0 means go, -1 means the day's limit of the mail service is used up
create function public.allow_mail(who text, place text, daily integer) returns integer language plpgsql security definer set search_path = '' as $$
declare
  last timestamptz;
  n_hour integer; n_place integer; n_day integer;
begin
  perform pg_advisory_xact_lock(730512); -- one at a time, so parallel requests can not slip past a limit
  delete from public.mail_log m where m.at < now() - interval '1 day';
  select max(m.at) filter (where m.who = allow_mail.who),
    count(*) filter (where m.who = allow_mail.who and m.at > now() - interval '1 hour'),
    count(*) filter (where m.place = allow_mail.place and m.at > now() - interval '1 hour'),
    count(*) into last, n_hour, n_place, n_day from public.mail_log m;
  if last > now() - interval '50 seconds' then return ceil(extract(epoch from last + interval '50 seconds' - now())); end if;
  if n_hour >= 6 or n_place >= 40 then return 1800; end if;  -- 40 per network: many phones share one address
  if n_day >= daily then return -1; end if;
  insert into public.mail_log (who, place) values (allow_mail.who, allow_mail.place);
  return 0;
end $$;

revoke all on function public.leaderboard(text, text), public.my_rank(), public.set_listed(boolean), public.allow_mail(text, text, integer) from public, anon, authenticated;
grant execute on function public.my_rank(), public.set_listed(boolean) to authenticated;
grant execute on function public.leaderboard(text, text), public.allow_mail(text, text, integer), public.check_username(text) to service_role;
