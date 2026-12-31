# Workouts: your plan, logging a workout, and making the plan your own

**Design source:** the "Muvlet: Workouts and your plan" canvas
(https://claude.ai/artifact/UPjoTAfnHF1hJGvXWiMLW1). Its boards are the visual spec; this doc
says what gets built from them and how.

**Research behind it:**
- `reports/Adaptive workout engine architecture.md`, with its notes in
  `research_notes/Adaptive workout engine architecture/`.
- Hevy's logging flow and other live-workout screens, browsed on Mobbin.
- Strong's App Store listing.
- A review by Fable of which personal touches are worth what they cost to keep right.

## Why

The workout side of the app is a skeleton:
- Today always shows the same "Push Day A" with fixed weights (`MOCK_STEPS` in
  `src/features/today/day.ts`), and it resets on every launch.
- The Workouts tab is a placeholder.
- Progress reads sample history.
- Form check's "In today's workout" reads the same mock.
- Onboarding collects good answers, but `buildPlan` in `src/features/onboarding/plan.ts` turns
  them into day labels that nothing saves.

An app can only adapt to what it has a record of, and a gym app is only as good as its workout
screen. This is step 1 of five:

1. **This doc:**
   - a plan built from the onboarding answers, owned and editable by the user;
   - a Strong-style live workout logger;
   - exercises, plans and tuning kept as data;
   - one shared "today";
   - Progress's history and records read the real sessions.
2. Badges, per-exercise charts and records pages, and points for every Today step.
3. Progression: weights move by rules, a "find your weight" first session, misses and breaks, teen
   load caps.
4. The workout tables join the server sync (Phase 3 of the accounts spec).
5. AI for free-text questions, at the edges only.

## Decided with the owner

- **Approach:** build a plan from the user's answers, then let rules adjust it, as Alpha
  Progression, MacroFactor, Hevy Trainer and Apple's Gym Strength do. Not a fresh workout every
  session, and no AI writing plans.
- **The workout screen competes with Strong:**
  - a running workout timer;
  - set rows with Previous, weight, reps and a done tick;
  - a rest timer that starts on its own, with −15 s, +15 s and Skip;
  - add sets and exercises, swap or remove exercises;
  - a save screen.
- **The plan is the user's:** once picked, it's theirs to rename, re-order, add to, remove from and
  change, like Strong's templates. Picking another plan or making a new workout is always
  possible.
- **The Workouts tab stays small:** the next workout and a start button lead. The plan is a
  header, not a big card you read once.
- **Little subtext, few personal messages.** Fable's verdict: Strong and Hevy show almost none,
  each line is expensive to keep true once plans are editable, and the personal feel should come
  from the user's own numbers. Kept:
  1. a plan fitted to the user's kit, level, limits and time, built once;
  2. two reasons on onboarding's plan step, worked out once;
  3. the "Go easy: knees" tag on exercises;
  4. "Next up", plus when each workout was last done;
  5. the week tile and streak from real sessions.

  Cut: the "Why Rex picked this" sheet on the Workouts tab, the plan card's check lines, Rex's
  swap banner, "A was Friday", the "how it fits you" prose, the missed-day card, "It waits for
  Wednesday", and almost every helper line.
- **Content is data.** Exercises, plans and tuning numbers live in versioned files. Code holds
  the rules.
- **Pictures:** clear start-and-finish drawings. Strong's own art can't be reused, so we use
  Everkinetic's free set (below).
- **Budget:** one builder, $0, free tools only.
- **Conventions:** the app's tokens and patterns; compact issues and PRs; branches off main.
- **Proposed and not objected to:**
  - 3 days a week gets full body A/B instead of Push, Pull, Legs.
  - Workouts run in order, not by date.

## Goals

**The Workouts tab (board 1):**
- The next workout's card with Start.
- "+ Empty workout" and "Edit plan".
- The plan's name and days as a header.
- A card per workout listing its exercises, "Last done" and Start.
- Rows for All plans and Exercises.

**Editing (boards 2–3):**
- **The plan:** name, training days, workouts in order (drag to re-order), add a workout, switch
  plan, and "Reset to the plan Rex built".
- **A workout:** name, exercises in order with sets, rep range and rest each, remove, add from the
  library, delete the workout.

**Picking a plan:**
- Onboarding shows the recommended plan and two reasons from the user's answers (board 4).
- All plans can be browsed. Each shows its days, time and kit, any missing kit ("Needs: barbell"),
  and "Your plan" or "Best fit" (board 5).
- A plan's page lists its workouts and exercises, with "Try the Push workout once" and "Switch to
  this plan" (board 6).
- Switching confirms with "Switching keeps your history" (board 7).

**Exercises (boards 8–10):**
- A library with search and body-area filters, and tags ("In your plan", "Go easy: knees").
- Each exercise has a page with its drawing, steps, muscles and kit.
- A swap sheet with the best matches first.

**Today and logging (boards 11–13):**
- Today's workout card, week tile and Form check's "In today's workout" all read the real plan.
- Start opens the live logger. Save records every set, and the next workout moves on.
- The greeting uses the account's name.

## Non-goals and anti-goals

**Later steps:**
- Badges, per-exercise charts and records pages, and points for meals and stretches (step 2).
  Until then badges stay sample, and points count only workouts (§8).
- Weights and reps that move by rules, a calibration session, deloads (step 3).
- Sync (step 4).
- AI (step 5).

**Later, not planned yet:**
- Supersets.
- Plate and warm-up calculators.
- RPE or reps-in-reserve input.
- A Live Activity for the rest timer.
- Apple Watch.
- Custom exercises.
- Fetching new content from a server.
- Gym profiles with dumbbell increments.
- Exercise videos: the next step, once there's a source of clips. Either the owner films them, or
  openly licensed clips are used. A one-exercise pose-tracking test will show whether clips can be
  turned into an animated figure.

**Anti-goals:**
- A wrong picture. No exact match means no drawing.
- Silently changing a plan the user owns.
- Sentences that can become false: anything about "your plan" as a whole that an edit can break.
- Blocking a choice.
- Losing a set: a crash mid-workout must lose nothing.
- Screens that disagree about today's workout.
- Promising medical safety.

## Approaches

| Approach | Used by | Verdict |
|---|---|---|
| Generate each session fresh | Fitbod, Gravl, Freeletics | No: "feels random", hard to test |
| **Plan from the answers, then the user owns it** | Alpha Progression, MacroFactor, Hevy Trainer, Strong templates | **Picked:** predictable, editable, testable |
| AI writes the plan | WHOOP, Google | No: invents things, costs per user, Google's terms bar 14+ apps |

Plans are **slot templates** in the content files. When a plan is chosen, the engine fills each
slot once, for this user's kit, level, limits and time, and writes the result as the user's own
rows. From then on it's plain data the user edits, like a Strong template.

## How it works

### 1. Content as data: `src/features/workouts/content/`, bundled

**`exercises.json`** is the catalogue. Per exercise:
- `id`: a permanent kebab slug, per implement. The 8 Form check ids are reused exactly.
- `name`, plus `aliases` for search.
- `pattern`: `squat | hinge | lunge | push-horizontal | push-vertical | pull-horizontal |
  pull-vertical | core | arms | calves | shoulders-isolation | glutes`.
- `muscles`: `{ primary, secondary }`.
- `equipment`: a set from a fixed vocabulary.
- `loadType`: `weight-reps | bodyweight-reps | duration`. It decides the logger's columns.
- `level`: 1–3.
- `unilateral`.
- `easier` and `harder`.
- `avoidFor`: onboarding body areas.
- `steps` (2–4) and `feel`, written fresh in the app's voice.
- `drawing`: an Everkinetic id, or none.
- `formCheck`.

**`programs.json`** holds the plans. Per plan:
- `id`, `name` and a one-line `summary`.
- `fit`: `days.ideal`, `place` and `level`.
- `days`: `{ id, name, slots }`. Each slot has `id`, `pattern`, `choices` (ranked exercise ids),
  `sets`, `reps: [min, max]`, `restSeconds` and `priority`.

**`config.json`** holds:
- The workout time for each onboarding time: Morning 07:00, Lunch 12:30, Evening 18:00. This
  feeds Today's `plannedAt`.
- `setMinutes`: 2.5, rest included.
- `warmupMinutes`: 5.
- `defaultRestSeconds`.
- `firstSession`: every slot capped at 2 sets.
- The teen prescription: 2 sets of 10–15.
- Weight steps for the logger's −/+, by equipment.
- The vocabulary that maps onboarding's kit names to equipment.

**`content.ts`** loads, validates and indexes these once:
- It carries `contentVersion` and a `redirects` map from old id to new id. Slugs are never
  reused.
- Unknown enum values fall back to `other`.
- Remote refresh is deferred, but the loader takes a document, so a fetched copy can replace the
  bundled one later.

What stays code: the rules, the enums, and UI copy.

**The 8 first plans** (board 5):

| Plan | Place | Ideal days |
|---|---|---|
| Full Body Starter | Gym | 2–3 |
| Machine Starter | Gym machines | 2–3 |
| Full Body at Home | Dumbbells | 2–3 |
| Bodyweight Basics | None | 2–3 |
| Push, Pull, Legs | Gym | 3 |
| Upper and Lower | Gym | 4 |
| Upper and Lower at Home | Dumbbells | 4 |
| Five Day Builder | Gym | 5 |

Full Body Starter:
- **A:** box squat, dumbbell bench, cable row, dumbbell deadlift, lateral raise. 3 sets each.
- **B:** a lunge slot (dumbbell lunge, then reverse lunge, step-up, leg press), close-grip
  pulldown, incline dumbbell press, glute bridge, curl (2 sets), pushdown (2 sets).

That's about 43 and 45 minutes. The canvas user said "go easy on knees", so B's lunge slot was
filled with the leg press when the plan was made.

### 2. Exercise pictures

- **Source:** Everkinetic's open data. 293 exercises, each drawn twice (start and finish), as
  SVG, under CC BY-SA 4.0 (https://github.com/everkinetic/data). The licence covers the whole
  repo, drawings included.
- **Build step:** `scripts/exercises/build.ts`, run by `npm run exercises:build`, mirroring
  `foods:build`. It:
  1. pins a commit;
  2. downloads only the drawings that `exercises.json` names;
  3. recolours the strokes to `colors.text`;
  4. strips the white background group;
  5. minifies;
  6. writes them to `assets/exercises/`, with a manifest and a `CREDITS.md`.

  The recoloured files stay CC BY-SA. This repo is public, so they stay openly available.
- **Where drawings show:**
  - list rows and the logger use one frame as a thumbnail;
  - the exercise page shows both frames, fading back and forth, or side by side with Reduce
    Motion on.
- **Credit:** "Adapted from Everkinetic (Greg Priday), CC BY-SA 4.0" under the drawing on each
  exercise page. The licence link is in Account › Credits.
- **Exact match only.** Match by looking at each drawing, never by the dataset's name: 0024 is
  filed as a rear-delt row but shows a standard one-arm row, and 0107 is a dumbbell deadlift, not
  a Romanian deadlift.
  - Roughly 45 of the first moves should match. That's an estimate until the list is final.
  - Missing drawings include a wide-grip pulldown, a dumbbell shoulder press, a dumbbell calf raise
    and a barbell row. The catalogue picks the drawn variant, or the move ships without a drawing.
- **Fallback:**
  - Form check moves with no drawing use Form check's figure. That covers bodyweight squat,
    incline push-up, forearm plank and the seated shoulder press.
  - Others get a plain tile.
- **Form check:** its live outline stays. Its library and How to do it sheet read the shared
  catalogue. Changes to Form check's code are kept small.

### 3. The engine: pure functions in `src/features/workouts/domain/`

No clock, no database, no React. Inputs include `now` and `config`; outputs are data. Jest tests
are table-driven.

- **`profileOf(answers)`**:
  - Converts training days to Monday-first indexes, once, in `weekdays.ts`, with tests.
    `Answers.days` counts Sunday as 0; Today's `thisWeek` counts Monday as 0.
  - Resolves kit:
    - Gym: the gym kit.
    - Home: what was ticked, or bodyweight only.
    - Both: the two together.
  - Flags under-18, and unknown age (see Safety).
- **`recommend(profile, content)`** returns `{ program, reasons[2] }`. Place and kit win over
  days; ties go to file order.

  | Kit \ Days | 2–3 | 4 | 5 |
  |---|---|---|---|
  | Gym, or both places | Full Body Starter (Machine Starter if "Never lifted" + "Feel confident at the gym") | Upper and Lower | Five Day Builder ("Never lifted": Upper and Lower, taking turns) |
  | Home with dumbbells | Full Body at Home | Upper and Lower at Home | Upper and Lower at Home, taking turns |
  | Home with nothing, or kit without dumbbells | Bodyweight Basics | Bodyweight Basics, taking turns | Bodyweight Basics, taking turns |

  **Experience** steers each slot's choice:
  - "Never lifted" prefers level-1 moves, and allows level 2 with a "New move" tag.
  - The other answers prefer level 2 or below.

  **Goal** only changes the reason copy in this step. Rep schemes by goal come with progression in
  step 3.

  The two reasons are the two answers that decided most, such as days and kit, or days and a
  limit. They're stored on `user_program` as codes when the plan is made and shown only on
  onboarding's plan step (board 4).
- **`buildPlan(program, profile, content)`** runs **once**, when a plan is chosen or reset. For
  each slot it takes:
  1. the first choice the user has the kit for that avoids their limits and suits their level;
  2. otherwise the first they have the kit for, tagged "go easy";
  3. otherwise any exercise with that pattern that fits;
  4. otherwise it leaves the slot empty for the user to fill.

  Then it fits the time budget: sets × `setMinutes` + warm-up ≤ the user's minutes, with
  low-priority slots dropping to 2 sets first, then dropping out. It applies the teen prescription
  when needed. The result is written as rows (§4).
- **`fitFacts(program, profile)`** returns facts, not prose: days per week, minutes, place, kit
  the user lacks ("Needs: barbell"), and "Each muscle once a week" for plans with that frequency.
  These are the chips on boards 5–6.
- **`schedule(plan, sessions, profile, now)`** returns:
  - **Next workout:** the workout after the last one finished from the active plan, in the plan's
    current order. It wraps round at the end.
    - A new plan starts at its first workout.
    - Any workout can be started; after B, next is whatever follows B.
    - If the last-finished workout has since been deleted, next is the plan's first workout.
    - Re-ordering just changes what "after" means.
  - **When:** the user's next chosen day.
  - **The week view:** chosen days and their done state.
  - **The weekly streak:** weeks in a row that hit the number of chosen days. This replaces
    `STREAK = 4`.
  - **"Last done":** per workout.

  Sessions from a tried workout or an empty workout count toward the week and the streak, never
  toward the order.
- **`swapOptions(exercise, profile, content)`**: the same pattern first, where the user has the
  kit and there's no limit conflict, then the same primary muscle. It's used by Swap and by
  Replace in the logger.
- **`previousSets(exerciseId, sessions)`**: the last finished session's sets for that exercise,
  matched by set index, for the Previous column and the placeholders.
- **`bests(session, history)`**: new heaviest weight, and new most reps at a weight, per
  exercise. Kept small and derived, never stored.
- **`volume(sets)`**: weight × reps over done working sets. Warm-ups are excluded.

### 4. Storage: local migration 5 in `src/lib/db/migrate.ts`

The tables are shaped like the synced ones (text ids, `created_at`, `updated_at`, `deleted_at`),
with parents and children like `saved_meal` and `saved_meal_item`, so step 4 can sync them as
they are.

- **`user_program`** (parent): `id`, `program_id` (its source; null for a plan built from
  scratch), `name`, `content_version`, `reason_codes` (JSON), `started_at`, `ended_at`, and the
  timestamps.
  - The active plan is the one with `ended_at` null.
  - Switching ends it and starts another.
  - Reset rebuilds its workouts from the source plan and the current answers, after asking.
- **`user_workout`** (parent): `id`, `user_program_id`, `position`, `name`, and the timestamps.
- **`user_workout_exercise`** (child of `user_workout`): `id`, `position`, `exercise_id`,
  `sets`, `reps_min`, `reps_max`, `rest_seconds`.
- **`workout_session`** (parent): `id`, `name`, `user_program_id` and `user_workout_id` (both
  null for an empty or tried workout), `program_id`, `started_at`, `finished_at` (null while in
  progress), `notes`, and the timestamps. At most one session is in progress.
- **`workout_set`** (child of `workout_session`): `id`, `exercise_position`, `exercise_id`,
  `set_index`, `kind` (`normal | warmup | drop | failure`), `weight_kg`, `entered_unit`, `reps`,
  `duration_seconds`, `done_at`, and a snapshot of the targets (`reps_min`, `reps_max`,
  `rest_seconds`).
- **Units:** weights are stored in kg and shown in `answers.weightUnits`. `entered_unit` stops
  45 lb coming back as 44.99.
- **Saving as you go:** every edit in the logger writes through at once, in a serialized
  transaction. The in-progress session is a real row, so a crash or app kill loses nothing; the
  app reopens into it.
- **Rest timer:** `{ endsAt, exerciseId }` under the local-only kv key `workouts.rest`. The
  countdown is worked out from `endsAt`, and a local notification is scheduled for that moment
  with expo-notifications, which is already installed.
- **Sync note for step 4:** in-progress sessions stay off the outbox until finished.
  - In the sync spec, a child change queues its parent. So the insert, update and delete triggers
    on both `workout_session` and `workout_set` check the session's `finished_at`.
  - Saving queues the session once, with all its sets.
  - Cancelled sessions are hard-deleted, so they leave no tombstone.
- **When the first plan is written:**
  - New members: at onboarding's "Looks good".
  - Existing installs with saved answers: on the first launch after this update.

### 5. The live logger (boards 12–13)

- **Header:**
  - minimise;
  - the workout's name, with the elapsed time worked out from `started_at`;
  - a rest-timer button;
  - Finish.

  Under it: volume, sets done of planned, and which exercise of how many.
- **Exercise blocks:**
  - The thumbnail and name. Tapping the name opens the exercise page.
  - The rest time.
  - A ⋯ menu: replace (the swap options, then any exercise), move up or down, remove, rest time.
    Per-exercise notes come later; the session has one notes field.
- **Set table:** the columns follow `loadType`:
  - weight and reps: SET · PREVIOUS · LB/KG · REPS · DONE;
  - bodyweight: no weight column;
  - duration: TIME.

  Rows start from the workout's targets:
  - Weight placeholders show the previous weight, and reps placeholders show the target range
    ("8–12").
  - Tapping a set number cycles its kind, and a warm-up shows "W".
  - "+ Add set" copies the last row.
  - Swipe deletes a set.
- **Ticking a set:** it saves, and an empty weight or reps takes the placeholder. Then the rest
  timer starts with that exercise's rest. The timer sheet shows the countdown, the next set, −15,
  +15 and Skip, and a notification fires if the app is in the background. If notifications are
  off, as with reminders set to "Off", there's no prompt and only the in-app timer runs.
- **Starting another workout while one is in progress** offers Resume or Discard first. Only one
  can be in progress.
- **Below the blocks:** "+ Add exercise" (the library in pick mode) and "Cancel workout", which
  asks first and deletes the session.
- **Minimised:**
  - A slim bar above the tab bar shows the name, elapsed time and any rest countdown. Tapping it
    returns to the logger.
  - Today's workout card shows "Resume".
- **Save (board 13):**
  - time, volume and sets;
  - "New bests", only when there are any;
  - "Update <workout>", when the exercises or sets differ from the plan. It writes the changes back
    to `user_workout`;
  - notes;
  - Save, and Discard, which asks first.

  Saving sets `finished_at`.
- **Empty workout:** the same logger with no blocks, named "Workout" and editable. "Save as a
  workout" on the save screen adds it to the plan.

### 6. Editing (boards 2–3)

- **Edit plan:**
  - Rename the plan.
  - Training days: this writes `answers.days` through the settings store, so there's one source.
    It also moves Food's calorie target slightly, because the activity factor counts training
    days (`1.35 + days × 0.04`), as onboarding already does. That's intended, and covered by a
    test.
  - Re-order workouts by dragging, and add, rename, duplicate or delete them.
  - "Switch to another plan".
  - "Reset to the plan Rex built", which asks first.
- **Edit workout:**
  - Rename it.
  - Re-order exercises by dragging.
  - Set each exercise's sets, rep range and rest from a sheet with steppers.
  - Remove exercises, and add them from the library.
  - Delete the workout.
- Changes save to the rows and apply from the next workout. A workout in progress keeps its own
  copy.

### 7. When answers change later

Form check's Something hurts, Food's Goal screen and Details can change the answers. The plan is
never rewritten:
- Exercises that now conflict get the "Go easy: knees" tag wherever they show: the library, the
  workout cards and the logger header.
- Swap and Replace list the safe options first.
- "Best fit" on All plans follows the current answers. Nothing switches on its own.

### 8. One "today", and one change signal

- **`src/lib/db/changes.ts`:**
  - `notifyChanged(tables)` runs after each commit.
  - `useDbVersion(tables)` re-reads when one of those tables changes.
  - The workouts store uses it. Food keeps its counter for now.
- **The workouts store** gives every screen the active plan, its workouts, sessions, the
  in-progress session and `schedule`.
- **Today:**
  - **Workout step:** built from `schedule`, with the workout's name, exercise count and minutes.
    `plannedAt` comes from the onboarding time, and done comes from today's finished session.
  - **Start or Resume:** opens the logger.
  - **The card:** keeps its look (board 11). The chip shows "6 exercises · Full Body Starter".
  - **Week tile and streak:** from sessions.
  - **Rest card:** static copy on days the user didn't choose.
  - **Missed, back and paused cards:** dropped for real users. They stay as development fixtures
    in Try a day.
  - **A new member's first day:**
    - "Plan built, +50" stays.
    - The first workout is the first in the plan, capped at 2 sets, and labelled "Your first
      workout".
    - If the day isn't one the user chose, it shows on their next chosen day, with "Do it today"
      offered.
- **Form check's `todaysMoves`:** reads today's workout, matched by id.
- **Onboarding's plan step:** shows `recommend`'s plan, its week and the two reasons. Food's
  calorie and protein maths moves to a shared helper, unchanged. Reminders read the first workout's
  name.
- **Points:** `MOCK_POINTS` is replaced by `WORKOUT_POINTS` × finished sessions, plus the plan's
  +50. Meal and stretch points join in step 2, when Today's other steps are saved.
- **Progress** reads sessions through the seam its code already marks ("once workouts are
  logged… replaced"):
  - The heatmap, weeks and workout list come from `workout_session`.
  - PRs come from `bests` over history.
  - Each session's kind is worked out from its exercises' patterns: push, pull, legs, upper (push
    and pull), or full (upper and lower). That adds `full` and `upper` to `Kind`, with colours
    from the theme.
  - Badges stay sample until step 2.

### 9. Screens and routes

- **Routes:** `src/app/(tabs)/workouts.tsx` becomes a stack folder, like `food/`:
  - `index` (board 1)
  - `edit` (board 2)
  - `edit/[workoutId]` (board 3)
  - `plans` (board 5)
  - `plan/[id]` (board 6)
  - `exercises` (board 8; also its pick mode)
  - `exercise/[id]` (board 9)
- **Modal routes:** the logger (`workout`, board 12) and Save (`workout/save`, board 13) are
  full-screen modals at the root, so they open from Today too. (`log` is already Food's.)
- **Sheets:** Switch (7), Swap (10), the rest timer and the set or exercise steppers use
  `components/ui/sheet`.
- **Look:** the app's tokens and patterns, with Bricolage for numbers and titles. The logger is
  denser than other screens, but still has 44 pt targets and the 1.4× text-growth cap. Done rows
  are tinted green. Finish is green, matching the done ticks.
- **Copy:** labels, not sentences. Coaches appear only in the onboarding reasons and Form check.
- **Accessibility:**
  - Set rows are tables with header labels, and inputs have labels.
  - The timers announce politely, and only at the end.
  - Drawings carry labels.
  - Reduce Motion stops the drawing fade.

## Safety

- Limits order exercises and tag them. They never block a pick, and they never claim to treat
  anything.
- **Under 18:** the teen prescription (2 sets of 10–15, stopping well short of failure) is used
  when the plan is built. It limits load, not choice (AAP 2020).
- **Unknown age (About you skipped):** this design uses the teen prescription until an age is
  given. Confirmed with the design's approval on 2026-12-14. Food treats an unknown age as an
  adult.
- The limit rules (`avoidFor`) need a clinician's read before store release.

## Testing

- **Content:**
  - ids are unique, permanent slugs;
  - every slot resolves;
  - every listed drawing exists;
  - redirects don't collide;
  - the 8 Form check ids are present.
- **Every onboarding answer combination,** run exhaustively:
  - **Inputs:** goals × experiences × 2–5 days × four kit setups × 20, 30, 45 and 60 minutes × no
    limits, each single limit, and knees plus lower back × ages 16, 30 and unknown.
  - **Checks:**
    - a plan is recommended;
    - every slot is filled or left empty only when nothing fits;
    - no exercise needs kit the user lacks;
    - no avoided area is loaded without a tag;
    - the time estimate is at or under the user's minutes;
    - full-body plans hit each major group twice a week;
    - teens get 2 sets or fewer.
- **Schedule:**
  - next follows the last finished;
  - tried and empty workouts don't move the order;
  - the streak is right across week boundaries;
  - the weekday conversion is right for every day.
- **Logger logic (pure reducer):**
  - add, tick, untick and delete a set;
  - set kinds;
  - placeholders fill on tick;
  - volume excludes warm-ups;
  - rest timer maths after a relaunch;
  - "Update workout" detects differences;
  - bests.
- **Progress:**
  - the kind worked out from patterns (push, pull, legs, upper, full);
  - the heatmap and weeks from sessions;
  - PRs from `bests`;
  - points equal `WORKOUT_POINTS` × finished sessions plus 50.
- **Storage:**
  - the in-progress session survives a relaunch;
  - only one is in progress at a time;
  - Save and Discard;
  - "Update workout" writes back;
  - edit plan and edit workout round-trip;
  - Reset.
- **Screens:** React Native Testing Library flows for:
  - start → log three sets → rest → minimise → resume → save;
  - an empty workout saved as a workout;
  - edit a workout;
  - switch plans;
  - library pick mode;
  - Today's derived card.

  Today's existing tests keep passing on the fixtures.
- `npm run lint`, `npm run typecheck`, `npm test` and CI green on every PR.

## Delivery

A branch off main per PR, stacked, each with a compact issue and PR and conventional commits. The
owner's uncommitted `app.config.ts` and `app.json` stay out. Nothing is pushed without asking.

1. **Content:** the catalogue, programs, config, loader and validator, the `exercises:build`
   script, the drawings and the credits.
2. **Engine:** profile, recommend, buildPlan, fitFacts, schedule, swapOptions, previousSets,
   bests, volume, with the exhaustive tests.
3. **Storage:** migration 5, repos, store, change signal, the rest-timer kv and notification.
4. **The logger:** start, set table, rest timer, minimise bar, Save and bests, empty workout.
5. **The Workouts tab and editing:** board 1, edit plan, edit workout, all plans, a plan, switch,
   try once.
6. **Exercises:** library and pick mode, exercise page, swap. Form check reads the catalogue.
7. **Today and onboarding:** the derived workout card and week tile, Resume, the first day, Form
   check's `todaysMoves`, onboarding's plan step and reasons, the name, points from sessions.
8. **Progress from sessions:** heatmap, weeks, workout list and PRs, plus the `full` and `upper`
   kinds.

## Calls made without asking (check these)

1. Everkinetic drawings, credited, exact match only, with the fallbacks above.
2. The 8 first plans; Machine Starter for gym beginners who want confidence.
3. Place and kit win over days; a beginner on 5 days gets Upper and Lower, taking turns.
4. The plan is built once and then owned. Answers that change later only tag exercises.
5. Any workout can be started; next follows the last finished.
6. The first workout is capped at 2 sets.
7. Set kinds are normal, warm-up, drop and failure. No RPE input yet.
8. Volume excludes warm-ups; bests are heaviest weight, and most reps at a weight.
9. "Update <workout>" on Save writes logger changes back to the plan, Strong-style.
10. Today's workout card keeps its look; missed, back and paused cards aren't shown to real users.
11. Progress reads real sessions now. Points count workouts only until step 2; badges stay
    sample.
12. Exercise steps are written fresh, not copied.
13. Changing training days in Edit plan also nudges Food's calorie target, as onboarding does.
14. Starting a workout while another is in progress offers Resume or Discard.

## Left to the builder

- Each plan's exact slots and choices, within the rules and tests above.
- The final catalogue, aiming for 50–70 moves, with an exact drawing wherever one exists.
- Copy for the two onboarding reasons.
- Confirm that expo-image renders the SVG assets on iOS and Android in SDK 57. If it doesn't,
  pre-render WebP at build time with a dev-only rasteriser.
- svgo settings and thumbnail sizes.
- Drag-to-reorder: a gesture-handler and reanimated list, both already installed. No new
  dependency unless one proves necessary.

## Open before store release

- A final licence check of Everkinetic, the Credits screen, and keeping the recoloured set openly
  available (CC BY-SA's ban on technical restrictions, given App Store DRM).
- A clinician's read of `avoidFor`.
- A copy review of the exercise steps.
