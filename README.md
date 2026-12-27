# Prep

A phone-first contest prep tracker: weight, food, steps, supplements, cardio and workouts, set by set.
Plain HTML, CSS and JavaScript with no build step, served by GitHub Pages. Entries live in Supabase.

No personal data belongs in this repository. Entries, targets and the training plan are all in the
database, which only answers the signed-in owner.

| Path | What it is |
| --- | --- |
| `js/app.js` | The screens |
| `js/store.js` | Sign-in, saving, offline copies |
| `js/config.js` | The Supabase address and publishable key |
| `css/app.css` | The look. Every color comes from one hue, `--h` |
| `sw.js` | Keeps the app on the phone so it opens without a signal |
| `supabase/migrations/` | The table, its access rules and the one-account lock |

## Changing the app

1. Edit the files.
2. Run `node tools/stamp.mjs`. Phones only fetch an update when the stamp in `sw.js` changes.
3. Commit to `main`. GitHub Pages picks it up within a few minutes.

## Setting up the database

1. Run the files in `supabase/migrations/` in order.
2. Add one user under Authentication, Users, with "Auto Confirm User" on. The database refuses a second one.
3. Put the project's address and publishable key in `js/config.js`. Never put a secret key there.
