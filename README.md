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
2. SQL Editor: run the five files in `supabase/migrations` one after the other, in the order of their names. The first two once only, the others may be run again.
   `20261226000003_levels.sql` is optional: it adds each player's level to the leaderboard. Everything else works without it.
   `20261231000004_races.sql` opens races with friends. Without it the button is there, but no room can be made.

Nothing else needs changing in Supabase. The game sends its own emails, so the SMTP and template pages there are not used.

**2. Vercel**

1. Import this repository. Vercel detects Vite by itself.
2. Open `.env.example`, fill in the values, and paste the whole block under Settings, Environment Variables.
3. Deploy. Values are read when the game is built, so redeploy after changing one.
4. Open `/api/health` on your site. It says what is ready and names anything missing or refused. It never shows a value.

`VITE_` values are public and end up in the game. `SUPABASE_SECRET_KEY`, `MAIL_PASSWORD` and `TURN_KEY_API_TOKEN` stay on the server. The build stops with an error if a secret key is put into `VITE_SUPABASE_KEY`.

## Emails

`api/account.js` creates the one-time codes and `server/emails.js` holds the design and wording. Limits: one email a minute and six an hour per address, 40 an hour per network, and a daily total just under the mail service's free plan. Set `MAIL_DAILY_LIMIT` to change the daily total.

## Leaderboard

World, one country, this week, and countries (the ten best players of each, added up). Boards are cached for one minute, countries for five. A player's own place is always live. Weeks start on Monday at 5 AM Pakistan time.

Runs that are impossible (too fast, too many points) are saved but never ranked. To remove a cheater for good, run this in the SQL Editor:

```sql
update public.players set banned = true, listed = false where lower(username) = lower('their_name');
```

## Races with friends

Two to four signed-in players, a room with a six-letter code, 2,000 metres of the same road (`src/race`). The normal game is not part of it: no coins, missions or runs are counted.

- `runner.js` holds the rules as plain numbers in fixed steps of 1/120 s, so the same moves give the same time on every phone. `roads.js` makes the road: from the id of the race, so that every phone builds the same one without asking, and the land from the code of the room. It puts four of seven parts between the start and the two ways (speed strips, token trail, flooded road, rotten bridge, swinging gates, moving walls, tunnel, rolling stones), each harder than the one before, and leaves one lane or one move free everywhere. `layouts.js` still holds the four roads of the first version: they are run when somebody in the room has an older game. Change speeds and distances in `runner.js` and `roads.js` only; the fastest possible time (112 s) is also a limit in the SQL file.
- `race.js` runs one race on the real clock, `course.js` and `pieces.js` build what stands on the road, `sky.js` gives it its hour and weather, `ghosts.js` draws the others, `hud.js` the display.
- `room.js` is the room: who is there, who is ready, the start, the result. `wire.js` speaks to Supabase Realtime directly, on a private channel that only members of the room can join (policies at the end of the SQL file). Each phone sends about one short message a second and one at every move: roughly 2,500 messages for a race of four. The free plan has 2 million a month and 100 a second.
- The database gives places and points: 10, 6, 4, 2 for a player's first ten races of a day (UTC). Equal times are decided by fewer hits, then more tokens. A race closes 45 seconds after the first runner is in. Impossible times are refused, and no time is believed to be more than ten seconds better than what the server's clock saw.
- **Voice chat** (`voice.js`, `api/voice.js`) needs a TURN key: Cloudflare dashboard, Realtime, TURN Server, Create. Put the two values into Vercel as `TURN_KEY_ID` and `TURN_KEY_API_TOKEN` and redeploy. Without them the two buttons do not show and everything else works. Sound always goes through the relay, never directly from phone to phone; the keys a phone gets are good for two hours. Cloudflare's first 1,000 GB a month are free. `/api/health` asks the relay for a real key and says so if it refuses. `mic.js` opens the microphone: on Android first without the phone's echo filter, because with it the phone goes into call mode and all sound jumps from the earphones to the loudspeaker. Two short notes find out which of the two he listens with. `line.js` is the connection to one friend, and `tend()` in `voice.js` makes it anew whenever it is missing or silent.
- Races are run at Lake Saif ul Malook and in the five outer realms (`LANDS` in `roads.js`). The lake is the last entry of `BIOMES` and never part of a normal run. `src/world/lake.js` is its scenery, `causeway.js` its ground, and `src/render/mirror.js` the mirror in the water and on the wet road.

## The outer realms and their monsters

Five more lands on the way: Frozen Highlands, Sunken Kingdom, Thunder Peaks, Forgotten Citadel, Bamboo Wilderness. Whoever has not been there yet comes to them early (`journey` in `src/data/biomes.js`).

- `src/data/realms.js` holds everything about them: look, light, photographs, what may follow, dangers, the task of the land (`errand`) and the five things that are found only there (`token`). `src/world/realms` builds their scenery, `src/game/realm-traps.js` their dangers (avalanche, flood, lightning, gale, swoop, darts, falling bamboo, pounce). Every danger is decided 1.3 s before the runner reaches it and does not change after that (`SETTLE`).
- `src/data/titans.js` holds the five monsters, `src/game/titans.js` the fight, `titan-ways.js` how each moves, `src/world/titans` how each is built.
- `src/game/omens.js` decides before a run who will be met in it. At most two monsters in a run, at least four lands apart, each in its own land only, and a chance that grows a little with every run without one. The King Cobra is asked first and never comes twice in a run.
- `src/game/errands.js` keeps the tasks and tokens of a visit.

## Notifications

For players who installed the game (offered once after their first run, and under Settings, Game for everybody). Works without an account.

- **Setup:** run `supabase/migrations/20270101000005_notifications.sql`. Nothing has to go into Vercel: the signing keys are made by themselves and stay in the database. Every fifteen minutes the database (`pg_cron`, `pg_net`) calls `/api/notify`, which sends what is due. If the site gets another address: `update game.push_settings set v = 'https://new-address' where k = 'site';`
- **Reminders** go out between 5 and 9 in the evening on the player's own clock, 10 hours, 3 days, 7 days and 14 days after the last visit, then no more. Opening the game starts the count anew. The times are in `push_due` in the SQL file, the words in `server/words.js`.
- **Events** are rows of `game.push_events`, filled until 2031: New Year for everybody, and for Pakistan Ramadan, both Eids, 23 March, 14 August, Iqbal Day, 25 December and the five culture days. Nothing at all is sent in Pakistan on 9 and 10 Muharram. Days that depend on the moon are set so that the greeting is right whichever day it turns out to be. To add one:

```sql
insert into game.push_events (id, day, land, hour, title, body)
values ('2027-basant', '2027-02-06', 'PK', 11, 'Basant Mubarak!', 'Kites up, and then a run.');
```

## Where things are

| Folder             | Holds                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/main.js`      | Start-up and the main loop                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `src/core`         | Constants, device checks, saved settings, quality presets                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `src/data`         | Biomes, heroes, cloaks, jinn, the King Cobra (`cobra.js`), the outer realms (`realms.js`) and their monsters (`titans.js`), powers, levels, missions, shop prices, countries, rewards                                                                                                                                                                                                                                                                                        |
| `src/render`       | Photographs (`photos.js`), painted stand-ins, plants (`flora.js`), scanned stones (`stones.js`), shaders, geometry, camera, effects, frame pacing, the reward room (`vault.js`, `treasure-surfaces.js`)                                                                                                                                                                                                                                                                      |
| `src/world`        | Terrain, sky, scenery, weather, biome blending, the winding trail (`path.js`), streams (`rivers.js`), the natural lands (`nature.js`), the Deep Jungle (`jungle.js`), how the King Cobra is built (`serpent.js`), the outer realms (`realms`), their monsters (`titans`), footprints (`prints.js`), animals beside the trail (`animals.js`, `herds.js`), loose stones and leaves (`bits.js`), the sea and its creatures (`sea.js`, `sealife.js`)                             |
| `src/game`         | Runner, track, obstacles, rules, jinn, the King Cobra (`cobra.js`; who he is up against: `foes.js`), khanjar, power-ups, missions, road events, smart difficulty (`director.js`), how the runner steps and swings (`gait.js`), his body and cloak (`figure.js`, `cloth.js`), stored powers (`satchel.js`), keys and artefacts (`hoard.js`), chests (`finds.js`), forks in the trail (`forks.js`), the rune riddle (`riddle.js`), trap obstacles (`traps.js`, `sea-traps.js`) |
| `src/race`         | Races with friends: rules, road, the others, room, live connection, voice chat                                                                                                                                                                                                                                                                                                                                                                                               |
| `src/input`        | Touch, keyboard, tilt and shake                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `src/audio`        | Plays the recordings: `audio.js` (every single sound, place, echo, limits), `score.js` (music, land, weather, distant calls), `stream.js` (music decoded a few seconds at a time), `bank.js` (index, written by the sound build)                                                                                                                                                                                                                                             |
| `src/assets/audio` | The recordings (MP3) and `SOURCES.md`: where each one comes from and its licence                                                                                                                                                                                                                                                                                                                                                                                             |
| `src/player`       | Player profile, the reward chest (`trove.js`) and the online save                                                                                                                                                                                                                                                                                                                                                                                                            |
| `src/account`      | Supabase calls and the sign-in session                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `src/ui`           | One file per screen; `reward.js` tells the show after a run, `purchase.js` asks before anything is bought                                                                                                                                                                                                                                                                                                                                                                    |
| `src/styles`       | One stylesheet per area                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `src/pwa`          | Offline support (the build fills in its file list), notifications                                                                                                                                                                                                                                                                                                                                                                                                            |
| `api`              | Server functions: leaderboard, account emails, account deletion, relay keys for voice chat, notifications, setup check                                                                                                                                                                                                                                                                                                                                                       |
| `server`           | Code the functions share: settings, Supabase, mail, email design                                                                                                                                                                                                                                                                                                                                                                                                             |
| `public`           | Icons, screenshots, web app manifest                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `supabase`         | Database schema and rules                                                                                                                                                                                                                                                                                                                                                                                                                                                    |

`src/render/stage.js` holds the few objects many files share and replace: renderer, scene, camera, runner.

## Tuning the game

| To change                                                   | Edit                                                                                                                     |
| ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| Speed                                                       | `EASE` (everything at once), `START_V`, `TOP_V`, `CLIMB` in `src/data/levels.js`. A larger `CLIMB` speeds up more slowly |
| Room between obstacles                                      | `REST` (seconds between two dangers) and `BEAT` (between two moves of one pattern) in `src/data/levels.js`               |
| How far the game may slow down or speed up for one player   | `FLOW_MIN`, `FLOW_MAX` in `src/game/director.js`                                                                         |
| Animals and how close they come                             | `KINDS` in `src/world/herds.js`; `VERGE` keeps them off the trail                                                        |
| Missions, daily, weekly                                     | `src/data/missions.js`. Add a row; never change an existing id                                                           |
| Daily streak: challenges, rewards, rest days                | `src/data/streak.js`. Its cloaks are the rows with `streak` in `src/data/cloaks.js`                                      |
| Heroes, clothes, cloaks and what they cost                  | `src/data/heroes.js`, `src/data/cloaks.js`. After adding one, raise its number in `COUNT` in `src/core/save.js`          |
| Rewards after a run: experience, level bonus, ranks, chests | `src/data/rewards.js`. The experience sums also stand in `supabase/migrations/20261226000003_levels.sql`: change both    |
| Shop: boosts, upgrades, lucky charms                        | `src/data/souk.js`                                                                                                       |
| Power-ups                                                   | `src/data/powers.js`                                                                                                     |
| Coin values, rewards, continue costs                        | `src/data/economy.js`. How often coins lie on the road: `src/game/coin-value.js`                                         |
| Power combinations, what each jinn fears                    | `src/data/combos.js`                                                                                                     |
| Artefacts and what a collection opens                       | `src/data/artefacts.js`                                                                                                  |
| How often the trail forks                                   | `plan` in `src/game/forks.js`                                                                                            |
| Landmarks and where they may stand                          | `KINDS` in `src/world/landmarks.js`                                                                                      |
| Look, light, weather and hills of a land                    | `src/data/biomes.js`                                                                                                     |
| King Cobra: strength, bites, coins, the three powers        | `src/data/cobra.js`. How loud a move is: `cobra.hear(...)` in `src/game/rules.js`, 100 wakes it                          |
| Monsters of the outer realms: strength, moves, rewards      | `src/data/titans.js`. How often they are met: the numbers at the top of `src/game/omens.js`                              |
| The outer realms: look, dangers, tasks                      | `src/data/realms.js`                                                                                                     |
| Roads, lands and weather of the races                       | `src/race/roads.js`                                                                                                      |
| Which land follows which                                    | `LINKS` in `src/data/biomes.js`                                                                                          |
| Trees, rocks and grass of a natural land                    | `natureLayers` in `src/world/nature.js`. A larger `step` means fewer                                                     |
| How sharply the trail bends and climbs                      | `X` and `Y` in `src/world/path.js`                                                                                       |

Keep every speed under 66 m/s: the database does not rank faster runs.

## Pictures

- Ground, rock, bark, plants, stones, clouds and horizons are photographs and scans in the public domain. `src/assets/gfx/SOURCES.md` lists every one.
- `LAND` in `src/render/photos.js` says which photographs a land uses. Only those of the present and the next land are loaded and kept in memory; until they arrive, and if they do not, painted surfaces stand in. They are unpacked in a worker and handed to the graphics chip a few rows with every picture, into memory that is set aside while the menu is up: nothing is made or thrown away during a run.
- Colours of the trail, its sides and the rock of a land are the three rows of `tint` in `src/data/biomes.js`.

## Sound

- Loading starts together with the page and everything needed first is decoded before the first touch. The rest (17 MB in all, 7 MB of it music) comes in quietly while the menu is up; with data saver on, only when it is needed. The sounds of an outer realm and of its monster are fetched when that land comes near, and given back afterwards.
- A run that is cut short by closing the game is set aside when the page is hidden (`park()` in `src/player/profile.js`) and counted at the next start.
- What stays on the phone: for a visitor in a browser tab only the game itself (under 2 MB). An installed game also keeps the photographs of the lands (7 MB), effects, landscapes and weather (10 MB), and each tune once it has been played. Older versions are removed. See `src/pwa/sw.js`.
- Levels of single sounds are the first number of each entry in `src/audio/bank.js`; which tune belongs to which land is `TUNE` in `src/audio/score.js`.
- Players set music, effects, nature and weather, and footsteps separately in Settings. With the sound off the engine sleeps.
- Twelve recordings were made with ElevenLabs on its Free plan: the credit in Settings has to stay, and before the game earns money they must be made again on a paid plan. They are listed in `src/assets/audio/SOURCES.md`.

## Google tag

- The tag `GTM-KC7NSFZP` stands at the top of `index.html`. It is not on the privacy and deletion pages.
- The site only runs scripts named in the `Content-Security-Policy` of `vercel.json`: the inline part of the tag by its fingerprint, and Google's own by address. If the inline part changes, the build stops and prints the new fingerprint. Only Google Analytics is let through; tags of other companies, and custom HTML tags in Tag Manager, stay blocked until their addresses are added there.
- Consent: everything for advertising is denied, and analytics cookies are denied in the EEA, the UK and Switzerland, because the game shows no cookie question.
- In Google Analytics, automatic collection of user-provided data has to be off. It looks for email addresses on the page, and the game has a sign-in form. `privacy.html` says that Google does not get them.

## How saving works

The game always plays from the device and never waits for the server. What changed is sent as one numbered change set from the menu and the results screen, never during a run. The server counts each change set once, so a lost connection can not add coins twice. See the comment at the top of `src/player/cloud.js`.

## Google Play

- `privacy.html` is `/privacy` and `delete-account.html` is `/delete-account`. `src/pages` holds their style and the form. Change the privacy policy, and the date at its top, before the game starts to handle data differently.
- **Deleting an account.** The game or the page asks `api/account.js` for a code by email. Supabase turns the right code into a token, and `api/delete-account.js` deletes the account that token belongs to. It accepts no name, id or email, and refuses a token without a code entered in the last 15 minutes. Every table with player data must point at `auth.users` or `players` with `on delete cascade`, or its rows stay behind.
- `public/.well-known/assetlinks.json` ties the Android app to this website. Replace the two placeholders with the SHA-256 fingerprints of the Play app signing key and of the upload key. Until then the app opens with a browser bar at the top.
- An installed game that was left open looks for a new version when the player comes back after an hour, and moves to it from the plain menu (`follow()` in `src/ui/install.js`).
