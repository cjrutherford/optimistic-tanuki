# Packaged Angular clients

Each app has its own Capacitor config, private workspace package, cookie jar and launcher icon. All Android IDs start with `net.christopherrutherford.optimistictanuki`.

| Nx project        | Android suffix  | WebView origin                                      | Provider return |
| ----------------- | --------------- | --------------------------------------------------- | --------------- |
| forgeofwill       | forgeofwill     | https://forgeofwill.com                             | /projects       |
| client-interface  | clientinterface | https://optimistic-tanuki.com                       | /feed           |
| local-hub         | townesquare     | https://towne-square.com                            | /               |
| d6                | d6              | https://d6.christopherrutherford.net                | /dashboard      |
| digital-homestead | digitalgrange   | https://digital-homestead.christopherrutherford.net | /blog           |

## Build a debug APK

From the repository root, install dependencies with `pnpm install --frozen-lockfile`. Set JAVA_HOME to JDK 21 and ANDROID_HOME to an Android SDK with API 36. Substitute any project from the table.

```sh
app=client-interface
NX_DAEMON=false NX_ISOLATE_PLUGINS=false pnpm nx run "$app:mobile:android"
(cd "mobile/$app/android" && ./gradlew :app:assembleDebug)
```

The APK is in `mobile/$app/android/app/build/outputs/apk/debug/app-debug.apk`. Use Android Studio to install on a test device. Run the Nx mobile target again after web or template edits. Each target builds the Angular client, stages the CSR entry without prerendered pages or source maps, then adds or syncs the native platform. Generated directories are ignored. Keep changes to Android behavior in the shared templates and sync script. A change of bundle ID requires a fresh native project.

Android sync uses the client’s 512 px web icon for the legacy launcher, adaptive launcher and system splash screen. Update the client artwork in its public directory and rerun the mobile target to refresh all three.

## Check Android sign-in

Android serves the packaged site under its own HTTPS origin and delegates its API and Socket.IO requests to the network. These pilots use live services. Use approved test accounts. Provider sign-in opens the system browser and returns to the app using the provider callback path. On Android 12 or later, enable **Open supported links** and select the corresponding domain under **Add link** if prompted. Return to the app and retry. Never associate a production domain with a debug signing certificate.

To run the gateway and simulated cancellation checks on one dedicated signed-out emulator, set ANDROID_SERIAL to that emulator. Gradle installs and removes test packages.

```sh
cd "mobile/$app/android"
id=$(node -p "require('../capacitor.config.json').appId")
./gradlew :app:connectedDebugAndroidTest "-Pandroid.testInstrumentationRunnerArguments.class=$id.MobileSessionTest"
```

Check actual password sign-in, account linking, provider success, guardian approval where applicable, relaunch, logout and account switching separately. Review signing, store disclosures, verified links, native artwork and permissions before distribution. The iOS sync target requires macOS and Xcode. Native networking and provider handoff are Android-specific and require separate iOS work.
