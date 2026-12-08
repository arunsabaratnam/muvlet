# Try Form Check on Android

Form Check offers an interactive demo with simulated reps and coaching. It does not use the camera or analyze photos. This demo was exercised on an Android emulator. A physical Android phone can also run the development build, but that setup has not been verified for this branch.

1. With Node.js 22 or newer, run `npm ci` from the repository root.
2. Start an Android emulator or connect a phone with USB debugging enabled. Run `npx expo run:android` to build and install Muvlet. If you already have a compatible Muvlet development build, run `npx expo start --dev-client --android` instead.
3. Open the center Form Check tab. Choose a movement, tap **Done**, and tap **Start form check**.
4. Tap **Play next moment** to advance the sample count and cue, or **End session** to view the recap. Reaching the goal opens the recap automatically. **Try another set** keeps the exercise and goal and resets the count.

If a connected Android phone cannot reach Metro, try `adb reverse tcp:8081 tcp:8081` for the default port, then reopen the development client. Use the same port on both sides if you started Metro on a different port.
