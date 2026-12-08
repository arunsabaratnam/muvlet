# Try on-device form tracking on an iPhone

The Form check tab now has a first iPhone implementation. It uses real front-camera frames with Apple's Vision body-pose detector. Video is processed in memory on the phone; this feature has no recording, photo capture, media upload, or backend calls. Landmarks and session totals are temporary. Android and web use a simulated Form Check flow. See [device setup](form-check-device-setup.md).

## Implementation and limits

- `modules/muvlet-pose/`: local Expo native view, AVFoundation capture, Apple Vision inference, permission request and interruption handling. Expo autolinks the module during cloud prebuild; do not edit generated root `ios/` or `android/` folders.
- `src/features/form-check/pose-camera.tsx`: native integration boundary. Missing native code is an explicit build-required state.
- `src/features/form-check/tracking.ts`: pure exercise rules, confidence and framing checks, stable endpoints, repetition state and hold accumulation.
- `src/features/form-check/form-check-screen.tsx`: exercise selection, placement instructions, preview, session controls, visibility feedback and lifecycle handling.

Capture uses VGA frames, discards late frames and runs inference serially at no more than eight frames per second off the main thread. Only small landmark events cross to JavaScript. Preview preserves aspect ratio and is mirrored. Inference uses unmirrored, physically rotated portrait buffers; Vision's bottom-left coordinates are converted to top-left coordinates. Angles account for the image aspect ratio. The app is locked to portrait; keep the phone upright. Anatomical left/right refers to the user's body, not the mirrored preview.

The first version requires confidence >= 0.5 and a 3% margin from the image boundary for every required joint. Multiple detected people, missing joints and tracking gaps reset partial repetitions and squat calibration. Endpoints must remain stable for at least 250 ms. Frame gaps over 500 ms never complete a repetition or add hold time; a 750 ms UI watchdog reports stalled tracking. Leaving the tab, backgrounding, an interruption or Stop unmounts the camera and requires an explicit restart.

Exercise thresholds are initial heuristics, not validated clinical or coaching assessments:

| Exercise | View and measurement | Limits |
| --- | --- | --- |
| Bodyweight squat | Front only. Stand tall for about 1.25 seconds to calibrate pelvis-to-ankle vertical span. A span below 72% of standing followed by a return above 91% counts once. Narrow shoulder projection rejects obvious side views. A knee/ankle spacing ratio below 0.65 triggers a descriptive cue. | Pelvis drop is a movement proxy, **not squat depth**. Cannot assess sagittal back position, foot pressure or 3D knee alignment. Moving the phone invalidates calibration; restart. |
| Bicep curl | Selected side toward camera. Shoulder/elbow/wrist angle >150 degrees arms-down, <65 curled, then arms-down counts once. Horizontal elbow drift relative to torso length triggers a cue. | One arm at a time; requires a usable side view. Cannot verify wrist rotation, load or hidden motion. |
| Forearm plank | Selected side toward camera. Approximately horizontal shoulder-to-ankle span, shoulder above elbow, hip angle >155 and knee angle >150 degrees. Only consecutive qualifying frames add time. | Time pauses for unaligned or hidden poses. 2D alignment cannot establish core engagement, spinal position or overall safety. |

Use one person, bright even light, fitted clothing and a stationary phone. Occluded joints, loose clothing, uncommon proportions, mobility differences and low light can reduce accuracy. No detector or rule result is a medical or overall safety assessment. Do not treat a counted rep as proof of correct form.

## Why this detector

The starting checkout uses Expo `~57.0.28`, React Native `0.86.3`, React `19.2.3`, npm/package-lock and an existing development client. Expo-compatible SDK 57 patch updates are included after `expo-doctor` identified mismatches; no React Native major/minor upgrade is needed.

The September 30 meeting chose on-device pose tracking plus exercise rules; October 15 records the desktop squat prototype; the October 19 decision requires development builds.

Alternatives researched:

- [Expo Camera SDK 57](https://docs.expo.dev/versions/v57.0.0/sdk/camera/) provides preview and media capture but does not document a general pose/frame inference interface suitable for this pipeline. Repeated saved photos are inappropriate for private live tracking.
- [VisionCamera](https://visioncamera.margelo.com/docs) is maintained and exposes native frame processing. Its current Nitro-based API still needs a compatible pose adapter; compatibility of a third-party MediaPipe adapter with this exact SDK 57/RN 0.86 stack was not established. This change does not install or claim to validate that combination.
- [MediaPipe Pose Landmarker](https://developers.google.com/edge/mediapipe/solutions/vision/pose_landmarker?tab=iOS) provides native pose inference, with model assets and integration work. It remains a future cross-platform option.
- [Apple Vision](https://developer.apple.com/documentation/vision/detecting-human-body-poses-in-images) exposes body landmarks and confidence directly on iOS. The [Expo Modules API](https://docs.expo.dev/modules/get-started/) supports a local native view within CNG. This gives the requested iPhone trial a small dependency surface and no external model download. Android will need its own adapter later.

## Expo account and personal configuration

Browser login and CLI login are separate:

```powershell
npx eas-cli@latest login
npx eas-cli@latest whoami
```

**Keep `app.json` linked to the shared Muvlet project.** The optional dynamic config returns it unchanged unless `MUVLET_PERSONAL_BUILD=1`. Copy `muvlet.personal.example.json` to `muvlet.personal.json` and set your Expo username, a separate project slug and a unique reverse-domain bundle identifier. The personal JSON is git-ignored. It contains identifiers only, never passwords or signing credentials.

Create a project under your own account in the [Expo dashboard](https://expo.dev/), then copy its project UUID from Project settings into `projectId` in the personal file. This avoids EAS initialization rewriting `app.json`. Do not run `eas project:init` on the shared config: CLI versions can try to write the project ID before reporting that dynamic config cannot be updated.

`.easignore` follows the normal Git exclusions but includes `muvlet.personal.json` in the build archive so the cloud worker can resolve the same optional config. EAS uploads source even before it has been pushed to GitHub. The personal build profiles select the optional config on the worker. Personal JSON identifiers must never be staged or copied into tracked config.

In PowerShell, use the opt-in flag for every personal-project EAS command and the development server:

```powershell
$env:MUVLET_PERSONAL_BUILD = '1'
npx expo config --type public
npx eas-cli@latest project:info
```

Check that the resolved owner, project ID, bundle identifier and slug all belong to the personal project. In a separate shell without the flag, `npx expo config --type public` must still show the shared owner/project/bundle identifier. After personal testing, remove the flag in that shell:

```powershell
Remove-Item Env:MUVLET_PERSONAL_BUILD -ErrorAction SilentlyContinue
```

## Apple signing: Expo login is insufficient

An installable cloud iPhone development build needs signing through an **active paid Apple Developer Program membership**, plus an ad hoc profile containing the phone's UDID. A free Apple ID alone cannot sign this EAS device build. A Windows computer can use cloud builds without Xcode.

Check [Apple Developer account](https://developer.apple.com/account/) for Membership details (active team, Team ID, expiration) and access to Certificates, Identifiers & Profiles. A team invitation may be separate from App Store Connect access. See [Expo signing roles and credentials](https://docs.expo.dev/app-signing/apple-developer-program-roles-and-permissions/).

If you have no paid membership, ask the teammate/account holder:

> Is the team's paid Apple Developer membership Individual or Organization? Can you invite my Apple ID with permission to create signing credentials, including Certificates, Identifiers & Profiles? If the membership cannot grant that access, can the authorized holder register my iPhone and provision/sign a development build for my temporary bundle identifier in my personal Expo project, or build the branch for me? I need an ad hoc profile containing my phone, plus the matching distribution signing certificate managed securely through EAS. An Expo-project invitation alone will not grant Apple signing access.

For an Individual membership only its holder can generate signing credentials. Organization permissions vary by role; ask the holder/admin to grant the needed access or prepare the credentials. Do not share Apple passwords, 2FA codes or signing private keys in chat or Git. Reusing pre-generated credentials still requires an authorized holder to include the correct bundle ID and device in the provisioning profile. Shared-project credentials are not automatically available in a personal Expo project.

## Register, build, install and connect

Once signing is available, with the personal flag set:

```powershell
npx eas-cli@latest device:create
```

Choose the intended paid Apple team, create a registration link, open it in Safari on the iPhone and finish the device-registration steps. If iOS requires the downloaded registration profile to be installed, follow Settings → General → VPN & Device Management. Confirm the device appears in `npx eas-cli@latest device:list`. Register **before** building; a later-added phone requires a rebuild or authorized re-sign.

```powershell
npx eas-cli@latest build --profile development-personal --platform ios
```

Use the intended paid Apple team when prompted. Let EAS manage the matching certificate/profile or use the credentials prepared by the authorized holder. Confirm that this phone is included. Do not revoke teammates' existing certificates to resolve a credential limit. The build archive must contain `modules/muvlet-pose`; the build log must show the `MuvletPose` pod.

Open the successful device-build install link on the registered iPhone in Safari and install. Enable **Settings → Privacy & Security → Developer Mode**, restart and confirm if iOS requests it. Expo Go and the older Muvlet development build do not contain this native module. The simulator profile below cannot be installed on an iPhone.

```powershell
$env:MUVLET_PERSONAL_BUILD = '1'
npx expo start --dev-client
```

Put phone and PC on the same Wi-Fi; allow Node/Metro through Windows Firewall on the private network if needed. Open **Muvlet Form Lab** and connect using its development-client QR code/link. If campus Wi-Fi blocks device connections:

```powershell
npx expo start --dev-client --tunnel
```

A tunnel serves the JavaScript bundle; exercise video still remains on-device. When prompted to add tunnel tooling, use the Expo CLI flow. Keep Metro running while testing. Native Swift/config changes require a new cloud binary; exercise rule and UI changes usually reload through Metro.

For a native compile without Apple signing:

```powershell
$env:MUVLET_PERSONAL_BUILD = '1'
npx eas-cli@latest build --profile simulator-personal --platform ios
```

This can check native compilation but requires a Mac simulator to run and cannot verify real camera capture. It is **not** an iPhone install path.

## Physical test checklist and feedback to return

Use a securely propped phone, space to move and light bodyweight movements you already perform comfortably. The purpose is to observe measurements, not rely on the cues as a safety assessment.

1. Open Form check. Deny camera permission; verify no preview opens and Settings recovery is clear. Enable Camera in Settings and reopen it. Allowing the system permission prompt should open preview without a second request.
2. Confirm portrait preview is upright and mirrored, with the whole needed body region visible. Test the phone upright, then turn it sideways and return: the app stays portrait; restart if the phone placement changed. Confirm left/right uses your anatomical side.
3. Squats: front camera at hip height, roughly 2–3 m away. Stand tall and still to calibrate. Do five slow squat/stand cycles; compare displayed count with your manual count. Try a shallow movement and a brief low-position flicker. They should not add a full rep. Record if calibration never completes or normal squats are missed.
4. Curls: side view at elbow height, roughly 1–2 m away. Select the side toward the camera. Begin arm down; do five complete curls. Repeat for the other side. A curl begun with the arm already bent must not count until a full down/up/down cycle occurs.
5. Plank: side view near floor height, roughly 2–3 m away. Try a visible, steady forearm plank for about ten seconds. Compare against a stopwatch, allowing initial acquisition and frame timing. The counter measures qualifying frames rather than wall-clock session length.
6. Cover a required joint, step partly outside the frame, leave entirely, or bring a second person into view. Feedback should request visibility and counting should pause. Returning should not finish a partial repetition; squats should recalibrate. No detection must never look like positive form feedback.
7. Stop: the camera privacy indicator should go off. Repeat while changing tabs, locking the phone, opening Control Center and backgrounding. Returning must require Open camera/Start session and must not count hidden time. Repeated open/stop cycles should not leak camera sessions or crash.
8. Try two minutes per exercise and report preview lag, app responsiveness, heating or battery concerns. Test offline after the development bundle has loaded if desired; this feature needs no inference network access.

Bring back: iPhone model, iOS version, device-build URL/ID, exercise and selected side, phone height/distance, lighting/clothing, manual vs displayed reps/time, exact cue when wrong, whether joints were occluded, how you reproduced a failure, and any crash/build log text. No video is necessary. Any screen recording you choose to share should be a separate, explicit action.

## PR workflow

Work is on a `codex/` feature branch, never `main`. Link issue #47 in the PR with `Closes #47`; proposed title: `feat: add on-device iPhone form tracking`. Before pushing, review the diff, confirm the shared Expo identifiers remain unchanged, and verify the ignored personal JSON is not staged. Run `npm run typecheck`, `npm run lint`, `npm test -- --runInBand`, `npx expo-doctor` and Apple module autolinking checks. Remote `ci` and `pr-title` must pass after PR creation. Squash merge only. Ask the user before pushing or creating the PR.

Record cloud build outcomes separately from automated tests and physical device outcomes. Do not mark the issue's physical-device acceptance complete until it has actually been tested on a signed iPhone build.
