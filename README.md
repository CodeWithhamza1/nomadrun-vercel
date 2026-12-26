# Nomad's Run: The Shifting Wilds

Three.js endless runner with online accounts. Vite builds it, Vercel hosts it, Supabase holds accounts and progress.

## Run it locally

```
npm install
npm run dev
```

Without the two Supabase values the game runs as usual and shows no account screens.

The leaderboard and emails need the server functions in `api/`. To run those locally too, use `npx vercel dev`.

## Set up

**1. Supabase**

1. Create a project in the **Mumbai (ap-south-1)** region.
2. SQL Editor: run the two files in `supabase/migrations`, in this order: `20261223000001_accounts.sql`, then `20261223000002_leaderboard.sql`. Run each one once.

Nothing else needs changing in Supabase. The game sends its own emails, so the SMTP and template pages there are not used.

**2. Vercel**

1. Import this repository. Vercel detects Vite by itself.
2. Open `.env.example`, fill in the values, and paste the whole block under Settings, Environment Variables.
3. Deploy. Values are read when the game is built, so redeploy after changing one.
4. Open `/api/health` on your site. It says what is ready and names anything missing or refused. It never shows a value.

`VITE_` values are public and end up in the game. `SUPABASE_SECRET_KEY` and `MAIL_PASSWORD` stay on the server. The build stops with an error if a secret key is put into `VITE_SUPABASE_KEY`.

## Emails

`api/account.js` creates the one-time codes and `server/emails.js` holds the design and wording. Limits: one email a minute and six an hour per address, 40 an hour per network, and a daily total just under the mail service's free plan. Set `MAIL_DAILY_LIMIT` to change the daily total.

## Leaderboard

World, one country, this week, and countries (the ten best players of each, added up). Boards are cached for one minute, countries for five. A player's own place is always live. Weeks start on Monday at 5 AM Pakistan time.

Runs that are impossible (too fast, too many points) are saved but never ranked. To remove a cheater for good, run this in the SQL Editor:

```sql
update public.players set banned = true, listed = false where lower(username) = lower('their_name');
```

## Where things are

| Folder        | Holds                                                                                                                                                                                                                                                                                                                                                                                                          |
| ------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/main.js` | Start-up and the main loop                                                                                                                                                                                                                                                                                                                                                                                     |
| `src/core`    | Constants, device checks, saved settings, quality presets                                                                                                                                                                                                                                                                                                                                                      |
| `src/data`    | Biomes, heroes, cloaks, jinn, powers, levels, missions, shop prices, countries                                                                                                                                                                                                                                                                                                                                 |
| `src/render`  | Textures, painted plants (`flora.js`), shaders, geometry, camera, effects, frame pacing                                                                                                                                                                                                                                                                                                                        |
| `src/world`   | Terrain, sky, scenery, weather, biome blending, the winding trail (`path.js`), streams (`rivers.js`), the natural lands (`nature.js`), footprints (`prints.js`), animals beside the trail (`animals.js`, `herds.js`), loose stones and leaves (`bits.js`), the sea and its creatures (`sea.js`, `sealife.js`)                                                                                                  |
| `src/game`    | Runner, track, obstacles, rules, jinn, khanjar, power-ups, missions, road events, smart difficulty (`director.js`), how the runner steps and swings (`gait.js`), his body and cloak (`figure.js`, `cloth.js`), stored powers (`satchel.js`), keys and artefacts (`hoard.js`), chests (`finds.js`), forks in the trail (`forks.js`), the rune riddle (`riddle.js`), trap obstacles (`traps.js`, `sea-traps.js`) |
| `src/input`   | Touch, keyboard, tilt and shake                                                                                                                                                                                                                                                                                                                                                                                |
| `src/audio`   | Synthesised sound and music                                                                                                                                                                                                                                                                                                                                                                                    |
| `src/player`  | Player profile and the online save                                                                                                                                                                                                                                                                                                                                                                             |
| `src/account` | Supabase calls and the sign-in session                                                                                                                                                                                                                                                                                                                                                                         |
| `src/ui`      | One file per screen                                                                                                                                                                                                                                                                                                                                                                                            |
| `src/styles`  | One stylesheet per area                                                                                                                                                                                                                                                                                                                                                                                        |
| `src/pwa`     | Offline support; the build fills in its file list                                                                                                                                                                                                                                                                                                                                                              |
| `api`         | Server functions: leaderboard, account emails, setup check                                                                                                                                                                                                                                                                                                                                                     |
| `server`      | Code the functions share: settings, Supabase, mail, email design                                                                                                                                                                                                                                                                                                                                               |
| `public`      | Icons, screenshots, web app manifest                                                                                                                                                                                                                                                                                                                                                                           |
| `supabase`    | Database schema and rules                                                                                                                                                                                                                                                                                                                                                                                      |

`src/render/stage.js` holds the few objects many files share and replace: renderer, scene, camera, runner.

## Tuning the game

| To change                                                 | Edit                                                                                                                     |
| --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| Speed                                                     | `EASE` (everything at once), `START_V`, `TOP_V`, `CLIMB` in `src/data/levels.js`. A larger `CLIMB` speeds up more slowly |
| Room between obstacles                                    | `REST` (seconds between two dangers) and `BEAT` (between two moves of one pattern) in `src/data/levels.js`               |
| How far the game may slow down or speed up for one player | `FLOW_MIN`, `FLOW_MAX` in `src/game/director.js`                                                                         |
| Animals and how close they come                           | `KINDS` in `src/world/herds.js`; `VERGE` keeps them off the trail                                                        |
| Missions, daily, weekly                                   | `src/data/missions.js`. Add a row; never change an existing id                                                           |
| Shop: boosts, upgrades, lucky charms                      | `src/data/souk.js`                                                                                                       |
| Power-ups                                                 | `src/data/powers.js`                                                                                                     |
| Coin values, rewards, continue costs                      | `src/data/economy.js`. How often coins lie on the road: `src/game/coin-value.js`                                         |
| Power combinations, what each jinn fears                  | `src/data/combos.js`                                                                                                     |
| Artefacts and what a collection opens                     | `src/data/artefacts.js`                                                                                                  |
| How often the trail forks                                 | `plan` in `src/game/forks.js`                                                                                            |
| Landmarks and where they may stand                        | `KINDS` in `src/world/landmarks.js`                                                                                      |
| Look, light, weather and hills of a land                  | `src/data/biomes.js`                                                                                                     |
| Which land follows which                                  | `LINKS` in `src/data/biomes.js`                                                                                          |
| Trees, rocks and grass of a natural land                  | `natureLayers` in `src/world/nature.js`. A larger `step` means fewer                                                     |
| How sharply the trail bends and climbs                    | `X` and `Y` in `src/world/path.js`                                                                                       |

Keep every speed under 66 m/s: the database does not rank faster runs.

## How saving works

The game always plays from the device and never waits for the server. What changed is sent as one numbered change set from the menu and the results screen, never during a run. The server counts each change set once, so a lost connection can not add coins twice. See the comment at the top of `src/player/cloud.js`.
