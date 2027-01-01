/* What the reminders say. The Pakistani events have their words in the database, see supabase/migrations/20270101000005_notifications.sql.
   Short: a phone shows about 40 letters of the title and 100 of the text. */
const STEPS = [
  [
    ['The road has shifted again', 'New obstacles, same storm. One quick run?'],
    ['Your nomad is ready', 'Boots tied, goggles on. Two minutes are enough for a run.'],
    ["Today's challenge is waiting", "Finish it and today's reward is yours."],
    ['The storm is catching up', 'Someone has to outrun it. Might as well be you.']
  ],
  [
    ['Three days without a run', 'The coins are still lying on the road.'],
    ['The jinn think you gave up', 'Show them they are wrong.']
  ],
  [['A week away from the wilds', 'Thirteen lands, and your best run is still there to beat.']],
  [['The wilds are quiet without you', 'This is our last reminder. Come back whenever you like.']]
];
export function reminder({ step, streak }) {
  if (step === 1 && streak > 1)
    return { title: `Your ${streak}-day streak is waiting`, body: `Finish today's challenge and it becomes ${streak + 1}.` };
  const list = STEPS[Math.min(STEPS.length, Math.max(1, step)) - 1],
    [title, body] = list[Math.floor(Math.random() * list.length)];
  return { title, body };
}
export const WELCOME = { title: 'Notifications are on', body: 'One a day at most. Turn them off any time under Settings, Game.' };
