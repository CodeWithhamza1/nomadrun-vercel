/* The interface is one object, written in one file per screen and put together here. */
import { accountUi } from './account-sheet.js';
import { codexUi } from './codex.js';
import { hudUi } from './hud.js';
import { questsUi } from './quests-sheet.js';
import { ranksUi } from './leaderboard-sheet.js';
import { raceUi } from './race-sheet.js';
import { profileUi } from './profile-sheet.js';
import { resultsUi } from './results.js';
import { settingsUi } from './settings.js';
import { soukUi } from './souk-sheet.js';
import { ui } from './ui.js';
import { wardrobeUi } from './wardrobe.js';

Object.assign(ui, hudUi, settingsUi, resultsUi, wardrobeUi, codexUi, profileUi, accountUi, ranksUi, raceUi, questsUi, soukUi);
export { ui };
