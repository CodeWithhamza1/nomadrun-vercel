-- Nomad's Run: the level of a player next to his name on the leaderboards. Run after 20261223000002_leaderboard.sql.
-- Optional: without it the game works the same and the boards simply show no levels. Safe to run twice.

-- the same sums as src/data/rewards.js: experience from totals and badges, and the level it makes
create or replace function game.level_of(stats jsonb, badges jsonb) returns integer language sql immutable set search_path = '' as $$
  select 1 + floor(sqrt((floor(
      game.int_of(stats -> 'dist', 0, 1000000000000, 0) * 0.1
    + game.int_of(stats -> 'goals', 0, 1000000000, 0) * 15
    + game.int_of(stats -> 'jinnBeaten', 0, 1000000000, 0) * 60
    + game.int_of(stats -> 'near', 0, 1000000000, 0) * 2
    + game.int_of(stats -> 'xp', 0, 1000000000, 0)
    + (select count(*) from jsonb_object_keys(case when jsonb_typeof(badges) = 'object' then badges else '{}' end) k where k not like 'r\_%') * 80
  ) / 60.0)::double precision))::integer
$$;
revoke all on function game.level_of(jsonb, jsonb) from public, anon, authenticated;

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
  end if;
  return null;
end $$;
revoke all on function public.leaderboard(text, text) from public, anon, authenticated;
grant execute on function public.leaderboard(text, text) to service_role;
