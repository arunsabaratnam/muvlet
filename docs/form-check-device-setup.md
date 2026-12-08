# Run Form Check

Check out the Form Check feature branch and run `npm ci` with Node.js 22 or newer. Use a Muvlet development build with a matching native runtime.

## Android demo

Form Check on Android uses simulated cues and counts. It does not open the camera, and it works on an emulator or Android phone.

1. Install Android Studio and configure the Android SDK. Start an emulator or connect a phone with USB debugging enabled.
2. From the repository root, run `npx expo run:android` to build, install, and start Metro. If a compatible Muvlet development build is already installed, run `npx expo start --dev-client --android` instead.
3. Open the center Form Check tab. Choose an exercise, confirm it with **Done**, and tap **Start form check**. Tap **Play next moment** to advance the simulated set, or **End session** to review the feedback. A completed set opens the recap automatically.

If Metro is running but the device cannot connect, check that the app is pointed at the current Metro server. For a USB-connected Android device with Metro on port 8081, use `adb reverse tcp:8081 tcp:8081` and relaunch the development client. If you chose another port, use that port on both sides.

## Physical iPhone

The iOS tab uses the real camera and the local `MuvletPose` Expo module for front-view squats, side-view bicep curls, and side-view planks. Install a **fresh iPhone development build** from this branch. Expo Go, an older Muvlet development build, and an iOS simulator build cannot substitute for that device build.

1. With access to the shared Expo project and Apple signing, register the iPhone with `npx eas-cli@latest device:create` if needed. Use the team's provisioning profile that includes the device.
2. Run `npx eas-cli@latest build --platform ios --profile development` from this branch. Install the completed build on the registered phone.
3. Run `npx expo start --dev-client`, launch the installed Muvlet app, and connect it to Metro. Open Form Check and grant camera access.

For personal Expo project setup, signing details, and the physical-device checklist, see [iPhone form tracking](form-tracking-iphone.md). Keep personal Expo identifiers and signing material out of Git.

Before relying on camera feedback, test on a physical iPhone. The existing validation includes a simulator compile and automated checks, but physical-iPhone tracking remains unverified.
