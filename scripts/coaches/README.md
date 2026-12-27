# Muvlet coach motion

The app loads the four checked-in Rive files directly. No build step or package change is required to run the app.

## Edit and regenerate

Run `python3 scripts/coaches/build.py` from the project root with Python 3.10 or later. Pass one lowercase coach name to regenerate only that coach. The compiler reads the existing bindings and state graph from the corresponding .riv file and replaces its artboard and clips. Restore missing files from Git before running it. It checks the trigger order and graph signature before writing.

The first section draws the vector parts. In `pose`, body motion leads the hands and accessories. Most gestures use a 0–100 time scale. The signature actions use frame keys at 60 Hz. The encoder samples those curves and removes redundant keys with a bounded error. The `slots` table matches the delays in `BuildStep`. Keep it in sync when changing plan timing.

## Runtime check

Use a clean checkout or a temporary copy of the repository. Install the web runtime locally for this check only.

```sh
npm install --no-save --package-lock=false --ignore-scripts @rive-app/canvas-advanced@2.61.0
python3 -m http.server 8000 --bind 127.0.0.1
```

Open [the motion check](http://127.0.0.1:8000/scripts/coaches/check.html). It runs the default bound state machine, fires each of the 45 triggers immediately after the previous action exits, and plays the plan builder cues at 30, 60 and 120 Hz. Allow a few seconds for all four results.

For native review use the Muvlet development build. Check the welcome relay, goal selection, rapid answer changes, plan creation and the Today greeting. Confirm that Axel returns to a tall stance and that props disappear before the next action.
