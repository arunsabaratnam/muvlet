# Food tab — design

The visual spec is the canvas "Muvlet Food tab" (https://claude.ai/artifact/KeV4GP9BCJGwtJGUufPoJu). Every screen named here has an artboard there. This document covers behaviour, data and build order.

## Intent

A Food tab where people log what they eat in seconds and see how their day stands against their goal, without clutter or lectures. It must work for every muvlet goal, not only muscle gain: people losing fat, people who want to eat better without counting, beginners, teens (13–17) and people who skipped "About you" in onboarding.

Research basis: people quit food logging within the first week when entry is slow; users complained when MyFitnessPal hid the day's diary behind taps; photo estimates are rough, so amounts must be easy to fix; pictures help people judge portions.

## Goals

- Log by photo (manual items until AI lands), label (manual values until AI lands), search, quick add, saved meals.
- The top of the tab follows the person's goal (protein-first, calories-first or "Just meals").
- Everything is editable after logging: amounts, portion eaten, servings, day/meal/time, delete with undo.
- Works offline. Data lives on the device.

## Non-goals (this build)

- AI meal recognition and AI label reading (separate project: needs a backend, provider, cost cap and privacy copy).
- Barcode scanning, branded/restaurant databases, accounts and sync, water tracking, weight tracking.
- Allergen or halal guarantees for database or scanned foods.

## Anti-goals

- Red "over" states, streak shaming, "cheat"/"bad" food language.
- Calorie targets or calorie countdowns for under-18s.
- Explanations on screen where a clear control would do.

## Who sees what (settings)

One pure function, `deriveSettings(answers, overrides)`, decides everything; screens never decide mode on their own.

| Situation | Mode | Targets |
|---|---|---|
| Goal "Get stronger" | `protein` (protein-led top card) | calories, protein, carbs, fat |
| Goal "Lose some fat" | `calories` (kcal-led, calm "over" state, weekly line) | all four |
| Goal "Feel fitter and healthier" or "Feel confident at the gym" | `meals` (Just meals) | protein only shown; calories hidden app-wide |
| Age 13–17 | `meals`, forced; Calories option and targets hidden on Goal & diet | none for calories; no deficit anywhere |
| Skipped "About you" / no details | goal's mode, but no targets: eaten totals + "Want daily targets?" | none |
| Override on Goal & diet | Show first: Calories / Protein / Just meals (minors can't pick Calories) | user-edited targets |

Targets: calories and protein come from `onboarding/plan.ts` (Mifflin-St Jeor, goal offset; protein 1.6 g/kg). Fat = 30% of calories ÷ 9, carbs = the rest ÷ 4, rounded to 5 g. `plan.ts` is fixed so 13–17-year-olds get no calorie target (and no deficit); protein stays.

"Just meals" hides calories on every screen (home, results, search rows, detail, history, recipes). Screens render calories through one `Kcal` component / `useShowCalories()`.

Fruit & veg: a serving is 80 g of a food flagged fruit/veg (juice and fries excluded); the home shows "N of 5".

## Data

On-device SQLite (`expo-sqlite`), migrations by `PRAGMA user_version`.

- `kv` — onboarding answers, Goal & diet overrides, diet/avoid prefs (JSON).
- `log_entry` — id, day (local `YYYY-MM-DD`), slot (breakfast/lunch/dinner/snack), time, name, photo uri, `saved_meal_id`, servings, portion (1, 0.75, 0.5, 0.25), created/updated, `deleted_at` (undo).
- `log_item` — entry id, food id (nullable), name, grams or amount, **snapshotted** per-item nutrients, fruit/veg grams, `extra` flag (one-off additions to a saved meal).
- `saved_meal` / `saved_meal_item` — name, photo, makes N servings, ingredients with snapshotted nutrients; `deleted_at`.
- `custom_food` — label-entered foods ("Save to my foods").

Snapshotting nutrients on each logged item means editing a saved meal or updating the food database never changes past days.

Rules: servings ≥ ¼; "Makes" ≥ 1; Quick add needs calories, protein or a name; deleting a saved meal keeps past logs; delete shows Undo for ~5 s, then the row is purged later.

## Food database

Start with PR #49's 45 USDA profiles (ported with English labels and a fruit/veg flag) so search works early. Then replace with a bundled, prebuilt read-only SQLite asset built by a script from USDA FNDDS (foods as eaten, with portion weights) plus selected SR Legacy ingredients, searched with FTS5 prefix queries. Fruit/veg from USDA FPED where available. Exact source and size are settled in that slice.

Settled in slice 3: FNDDS 2021–2023 as the base (foods as eaten, friendly portions, WWEIA categories give the fruit/veg flag instead of FPED) plus SR Legacy raw/dry ingredients for people who weigh before cooking; about 6,400 foods, 1.7 MB. PR #49's 45 foods and names seed a short list of everyday foods that rank first; it isn't shipped on its own.

## Screens and routes

- Food stack inside the tab (keeps the tab bar): home, past meals, ideas, recipe, goal & diet, logged meal, log a saved meal, edit meal.
- Logging opens as full-screen modal routes (no tab bar): camera, meal result, label result, search, food detail, quick add, new meal. Using routes instead of RN `Modal` avoids PR #49's status-bar overlap bug.
- "When" and pickers use the existing `Sheet`.

## Approaches considered

1. **App first, AI last (chosen).** Everything except AI recognition ships on-device; "Snap a meal" saves the photo and the person adds foods. No backend or cost until the AI project.
2. Server early: photo recognition sooner, but everything waits on provider, cost cap and privacy decisions.
3. Merge PR #49 then restyle: rejected — stale base, single-blob storage capped at 100 meals that loses all history on one bad record, laptop server and cleartext HTTP config that would be deleted.

PR #49 pieces worth keeping are ported with credit to its author: nutrition maths and tests, the foods.json format, the image-picker setup.

## Build order (one issue + one PR each)

1. Storage: SQLite + migrations, saved onboarding answers, `deriveSettings`, teen fix in `plan.ts`.
2. Food home (all modes, empty, over, no targets, day arrows), Quick add, logged meal (amounts, portion, When, delete + Undo).
3. Food search with database, food detail with drawn portion tiles, recents, no-match.
4. Camera and library without AI (photo + manual items), label result with manual values, Save to my foods.
5. Saved meals: create, log servings / other amount, extras, edit, delete.
6. Past meals and Goal & diet.
7. Ideas and recipes (authored, tagged content).
8. Today's protein tile from the food log.

Later project: AI meal and label recognition (backend, provider, quota, consent).

## Left to the builder

Exact component split, copy polish within the canvas's wording, animation, and test layout follow existing repo conventions (feature folders under `src/features/`, Jest + Testing Library, theme tokens).
