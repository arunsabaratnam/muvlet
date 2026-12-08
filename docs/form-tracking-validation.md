# Form-tracking first-version verification

Validation performed November 9, 2026, on branch `codex/camera-form-tracking`, starting from main commit `111d78f733c7a73218b30e2b95786099f1114087`.

## Repository and baseline

- Origin verified as `https://github.com/arunsabaratnam/muvlet.git`.
- Initial branch was `main`; working tree was clean. Fetched `origin/main` and created the feature branch from that current revision.
- Compared the older non-Git `muvlet-main` folder against this checkout before editing. The file inventories matched and text contents matched after normalizing CRLF/LF. No meaningful source/configuration differences were found. The older folder was not modified.
- Read AGENTS.md, README, issue/PR templates, CI workflows, September/October meeting notes and the development-build decision.
- Issue: [#47](https://github.com/arunsabaratnam/muvlet/issues/47). PR title should be `feat: add on-device iPhone form tracking`, linked with `Closes #47`. No push or PR was performed during implementation.

## Automated checks: passed

| Check | Result |
| --- | --- |
| `npm run typecheck` | Passed |
| `npm run lint` | Passed |
| `npm test -- --runInBand` | 9 suites, 86 tests passed |
| New exercise-rule tests | 16 passed; full vs partial reps, calibration, stable endpoints, gaps, occlusion, mirroring/side selection, invalid coordinates/confidence, multiple people, plank timing |
| New screen integration tests | 8 passed; denied permission, delayed permission/background behavior, inactive permission dialog, Stop, tab blur, native error, missing integration |
| `npx expo-doctor` | 21/21 passed after SDK 57 compatible patch updates |
| `expo-modules-autolinking resolve --platform apple --json` | Found local `MuvletPose` pod and `MuvletPoseModule` |
| `npx expo export --platform ios --output-dir .expo/form-tracking-export` | iOS bundle exported successfully with React Compiler enabled |
| Default app config inspection | Shared owner, EAS project ID and bundle identifier preserved |
| Personal config inspection | Separate project resolved under the signed-in user's own Expo account |
| Git ignore inspection | Actual personal JSON is ignored; tracked example contains placeholders only |
| `git diff --check` | Passed |

The rule test fixtures and native-view stand-in exist only in test files. They do not exercise a real camera and are not used in the application.

## Cloud native compile: passed

An EAS **iOS simulator** development build completed successfully in the isolated personal project. Its build log installed and compiled the `MuvletPose` pod and packaged the application. The source archive included the uncommitted feature work; EAS metadata reports the base commit hash because no feature commit existed at upload time. Native source did not change after that successful compile. Later UI/test/documentation edits were checked locally.

Personal account/project identifiers and cloud build links are deliberately kept out of tracked documentation and the proposed PR. The user has the build link in the implementation chat and in their Expo dashboard.

A simulator build does **not** prove that real camera frames are oriented correctly, that landmark quality is adequate, or that the app can be installed on a physical iPhone.

## Physical iPhone: not tested; signing blocked

The user confirmed that their Apple ID has no active paid Apple Developer Program membership. Their own Expo CLI login was verified, and a separate personal Expo project was created, but neither provides Apple signing. No signed device build was produced or installed. No claim of physical camera verification is made.

Next: obtain signing access or a signed build from the team's authorized Apple account holder, register this iPhone, build `development-personal`, install it and follow [the device checklist](form-tracking-iphone.md#physical-test-checklist-and-feedback-to-return).

Still requiring device evidence:

- Portrait rotation, mirrored preview, anatomical left/right and confidence behavior on the actual iPhone.
- Manual vs detected squat/curl counts and plank time across normal lighting, clothing and body proportions.
- Recovery from occlusion, extra people, low light, backgrounding and camera interruptions.
- Camera privacy indicator switching off after Stop, tab changes and app backgrounding.
- Runtime performance, heat, responsiveness and stability during sustained sessions.

## Remaining scope limits

The detector is iOS-only; Android and web now use a simulated preview without live detection. See [device setup](form-check-device-setup.md). Counts and timing use initial 2D heuristics. Squats measure visible pelvis displacement, not sagittal depth; curls assess only the selected visible arm; planks measure approximate visible alignment, not core engagement. Results are temporary, do not persist to workout history, and do not establish overall safety or medical correctness.

Before pushing, review all files, confirm no real personal identifiers or credentials are staged, obtain the user's approval, and decide whether to complete the physical test before opening the PR. Remote `ci` and `pr-title` checks are not run until a PR exists; passing local checks does not claim remote CI passed. Merge only by squash after the required checks pass.
