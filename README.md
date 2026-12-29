# Prep

A phone-first contest prep tracker: weight, food, water, steps, supplements, cardio and workouts, set by set.
Two people can race each other on daily scores without seeing each other's entries.
Plain HTML, CSS and JavaScript with no build step, served by GitHub Pages. Entries live in Supabase.

No personal data belongs in this repository. Entries, targets and the training plan are all in the
database, which only gives signed-in people their own entries and photos and their crew's scores.

| Path | What it is |
| --- | --- |
| `js/app.js` | The screens |
| `js/body.js` | The 3D body: which muscles an exercise trains (read from its name) and lighting them up |
| `js/coach.js` | Check-ins with an outside coach: writes the week to paste into a chat, reads the plan that comes back. Shown when `settings/app.coach` holds the coach's name |
| `js/faces.js` | Cartoon heads that change with the score: draws a look (kept in `prep_private.members.face`) in one of eight moods |
| `js/food.js` | The food log: a day's meals, its total, and saved meals |
| `js/foods.js` | The food library: USDA numbers for foods that get weighed, the search, and what a weight comes to |
| `js/fuel.js` | The food score: how well the food so far fits the day's targets. `prep_private.fuel` in the database is the same sum |
| `js/moves.js` | The exercise library: names, equipment, stand-ins for an exercise that's taken, and the search |
| `js/foodart.js` | Its drawings |
| `js/keep.js` | The phone's own storage for photos |
| `js/lens.js` | The full screen camera, which lays the last photo over the new one, and the viewer that swipes through the days |
| `js/photos.js` | Photos of meals: shrinks them, keeps them on the phone, sends and fetches them |
| `js/shots.js` | The daily photo of yourself: kept large and dated, with a small copy for the grid |
| `js/store.js` | Sign-in, saving, offline copies |
| `js/config.js` | The address the app talks to |
| `css/app.css` | The look. One block of colors per theme at the top |
| `img/` | The mountains: one picture for the shape, one for the light, colored by the theme. The body works the same way, plus a map of its muscles |
| `sw.js` | Keeps the app on the phone so it opens without a signal |
| `supabase/migrations/` | The entries and their access rules, the scores (`prep_private.parts` is how a day is judged), meal photos, the food score, what a coach sees, daily photos, then the coach's link |
| `supabase/functions/coach/` | An MCP server for an outside coach. The key in its address reaches one person's data only; they make it and turn it off in the app |
| `supabase/functions/prep/` | The only way in: passes on sign-ins, a person's own entries and photos, and their crew's scores |

## Changing the app

1. Edit the files.
2. Run `node tools/stamp.mjs`. Phones only fetch an update when the stamp in `sw.js` changes.
3. Commit to `main`. GitHub Pages picks it up within a few minutes.

## Setting up the database

1. Run the files in `supabase/migrations/`, oldest first.
2. Deploy `supabase/functions/prep` with JWT verification off. It has to answer before anyone is signed in,
   and it checks every other request for a sign-in itself.
3. Add each person under Authentication, Users, with "Auto Confirm User" on.
4. To let two people race, add a row to `prep_private.crews` and one per person to `prep_private.members`.
   What each part is worth can be changed in the crew's `rules`, for example `{"steps": 20}`.

The project's API keys must never appear in this repository. The app doesn't need one.

## Credits

The body is modeled from the muscle outlines in
[react-native-body-highlighter](https://www.npmjs.com/package/react-native-body-highlighter), under the MIT license in
`licenses/react-native-body-highlighter.txt`.
