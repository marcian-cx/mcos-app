# data

The app reads and writes these files; you can edit them by hand too.

- `inbox.md`, `next.md`, `waiting.md`, `someday.md`: one task per line, grouped under `## project`. The comment holds the dates the app works ages from (added, moved, touched) and `today` for today's one thing. A line with no comment counts as added today.
- `projects.md`: the projects, in order. Remove a line to archive one.
- `habits.md`: `- name · cue · 05:30 · 20m · days`, where `05:30` is when it starts, `20m` is how long it takes and days is `daily` or some of `mon tue wed thu fri sat sun`. The cue, the start and the duration are optional. A routine has sub habits indented under it (`  - name · cue · 20m`); they take the routine's days and make up its time, are logged as `routine / name`, and the routine counts as done on a day when all of them are, and as half a day for the run when some are. A sub habit can list steps indented under it (`    - name · note · 5m · mon thu`), shown on their days when the routine is open; they are part of its one tick. A sub habit added to a routine with a past ends in `since 2026-12-21`: days before that don't ask for it, so the run holds.
- `habit-log.md`: one line per day, with the habits ticked that day. `name (skipped)` is one skipped that day: the run neither grows nor breaks.
- `reviews.md`: the dates of each weekly review.
- `stats.md`: daily numbers for the dashboard, one line a day: `- 2027-01-01 · account / place: followers 1204, views 8800 · account / other place: …`. Written by the app once a day when stats are on. Days older than 90 thin out to one a week.
- `sources.json`: whether stats are on, and the accounts they come from. An endpoint is `{"id": "shop", "kind": "endpoint", "account": "shop", "with": {"url": "https://…"}}`. Never a key: those stay on the device they were typed into.
- `notes.md`: one free-form note. Everything under the `# notes` title is kept as written.

A done or deleted task is removed from its file; git history keeps it.
