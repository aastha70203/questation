# queSTation

*i grant myself complete permission*

A quest app for stepping out on your own: say what you want to do, get a plan, do it, keep a journal and watch each hobby grow.

## Use it

Live at https://aastha70203.github.io/questation/ (published from the `feature/full-skeleton` branch).

## Run it locally

```
npm start
```

Then open http://localhost:5178. It needs a small web server; opening `index.html` as a file will not work.

Run the tests with `npm test`.

## What works

- A sign in / register front door (email link, no password), then hobbies and optional past quests
- Guided planning chat that reads a time, place and "then..." from one sentence and skips those questions (an AI planner powered by Claude is built but switched off; see below)
- Quest page: plan, photo journal, hobby tracker, delay, schedule, delete and revive
- A kind message when a planned time has passed
- Location check-in that compares you with the quest's place, asked only for quests that use it
- Suggested cafés and parks around a quest (OpenStreetMap)
- Random quest ideas, placed in free time from your Google Calendar's secret address (refreshes every few hours) or an imported calendar file
- "Add to Google Calendar" link
- Progress and timeline for each hobby
- Profile, phone and laptop layouts
- An account is required: sign-in by email link, syncing quests and photos privately (Supabase)
- Friends by code (each person picks: approve requests, or open follow) and an opt-in Explore page, shown as posts with swipeable photos
- Likes (tap the heart or double-tap the photo) and comments on posts; delete your own comments, or any comment on your own post (`supabase/reactions.sql`)

## Not connected yet

| Feature | Today | What it needs | Where |
| --- | --- | --- | --- |
| Location timeline | a check-in while the site is open | a phone app | `js/screens/quest.js` |

## Privacy

Quests and photos are kept in your browser and also stored in the Supabase project, readable only by your account. Calendar busy times never leave the browser. A Google Calendar secret address is kept in the browser only; each refresh sends it to the `busy` Supabase function (`supabase/functions/busy`), which fetches the calendar and returns only start, end and repeat lines, never titles, places, notes or guests, and stores nothing. When signed in, every finished quest (title, hobby, date and photos) is shared with friends; the place, plan and check-ins are not. Explore shows only quests you tick. Likes and comments, with the commenter's display name, can be seen by anyone who can see that post. A check-in records the time, not the position; your position is never sent anywhere. When you ask for nearby places or check in, the quest's place name is sent to OpenStreetMap. Fonts load from Google Fonts. Links to Google Maps and Google Calendar send the quest's title or place only when you press them.

## Limits

- Calendar files: daily and weekly repeats are read; monthly and yearly repeats count only once. Times with a named time zone are read as your computer's time.
- The check-in only works while the website is open; it cannot read a location history. Vague place names may match the wrong spot.

## Layout

```
index.html        page shell
style.css         colours, type, motion
js/main.js        screen switching
js/logic.js       rules (tested)
js/store.js       saving
js/services.js    where outside services plug in
js/screens/       one file per area
tests/            npm test
```

## AI planner setup

The planner runs in `supabase/functions/plan` (model `claude-opus-5-6`). It needs the Supabase secret `ANTHROPIC_API_KEY`
(Supabase → Edge Functions → Secrets), from an Anthropic Console account with credits. Only signed-in people can use it,
60 messages each per day (`supabase/ai.sql`). The chat text, the current time and your hobby names are sent to Anthropic;
your name, email, places in other quests and photos are not. It is switched off for now: after adding the key, set `connected: true` in `js/services.js`.
