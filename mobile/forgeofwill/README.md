# Forge of Will mobile pilot

Forge of Will uses the Android application ID and iOS bundle ID `net.christopherrutherford.optimistictanuki.forgeofwill`. Capacitor serves the production Angular client locally. No development server or remote WebView entry URL is required. Native HttpClient requests to /api and chat sockets target https://forgeofwill.com. Use test accounts only after checking the gateway configuration.

## Android

Install the workspace dependencies with `pnpm install --frozen-lockfile`. Use JDK 21, Android SDK 36 and an emulator or USB device. Set JAVA_HOME and ANDROID_HOME for your machine. Run from the repository root.

```sh
NX_DAEMON=false NX_ISOLATE_PLUGINS=false pnpm nx run forgeofwill:mobile:android
(cd mobile/forgeofwill/android && ./gradlew assembleDebug)
(cd mobile/forgeofwill && pnpm exec cap open android)
```

Select the device in Android Studio and run the app. The debug APK is under `android/app/build/outputs/apk/debug/app-debug.apk` relative to this directory. Verify the Forge landing page appears with the web dev server stopped. Check the appearance control, sign-in navigation and Android back behavior.

## iOS

On macOS with Xcode and an installed simulator runtime, run the following from the repository root.

```sh
NX_DAEMON=false NX_ISOLATE_PLUGINS=false pnpm nx run forgeofwill:mobile:ios
(cd mobile/forgeofwill && pnpm exec cap open ios)
```

Choose the simulator in Xcode and run. Configure a signing team before a physical-device build.

## What the target does

Both configurations build Forge, stage index.csr.html as www/index.html, exclude prerendered HTML and source maps, then add the platform on first use or sync it on later runs. Generated www, android and ios directories are ignored. Preserve any manual native changes separately before regenerating. Keep signing credentials outside the checkout.

## Before distribution

Verify credentialed requests from each WebView origin, cookie persistence, OAuth return links, chat, relative asset URLs, project edits, logout and cold relaunch. Do not add a blanket localhost exception to the gateway. Confirm the publisher, review the hammer-and-anvil launcher and splash artwork, configure signing, and complete store privacy and release reviews. This pilot has no release signing configuration.

## Android sign-in routing

The gateway rejects the default https://localhost preflight. Android now uses https://forgeofwill.com as the local WebView origin. The packaged client still supplies the UI. MainActivity delegates API and Socket.IO subrequests on that exact HTTPS host to WebView networking so the gateway can use its existing HttpOnly, SameSite=Lax cookies. The sync script copies the activity and its test into the generated Android project. Run the Nx mobile target after a platform regeneration. This Android hook does not cover iOS.

After syncing, run the live routing check on a disposable signed-out emulator. Gradle installs and removes test packages. The check reads provider configuration, expects a signed-out session response and sends malformed JSON to verify login POST routing without passing credentials to authentication.

```sh
cd mobile/forgeofwill/android
./gradlew :app:connectedDebugAndroidTest \
  -Pandroid.testInstrumentationRunnerArguments.class=net.christopherrutherford.optimistictanuki.forgeofwill.MobileSessionTest
```

A pass verifies gateway reachability only. A successful sign-in, authenticated relaunch and provider browser return still require separate device checks.

## Android provider sign-in

The Android login and registration pages start the cookie-mode flow with a POST from the WebView. The native MobileOAuth plugin opens the provider in the system browser. Only a matching state and provider on the HTTPS callback path can resume that request. The native handler sends the result to the fixed Forge endpoint with the original cookie jar and loads the packaged callback page to finish redemption.

For the pilot, Android 12 and later may open **Open by default** on the first attempt. Enable **Open supported links**, choose **Add link**, select **forgeofwill.com**, then return to Forge and tap the provider again. The manifest only claims the provider callback path. Automatic verification needs the production signing certificate fingerprint and application ID published at https://forgeofwill.com/.well-known/assetlinks.json. Do not publish a developer debug certificate as a production association.

The Android cancellation test starts a real gateway flow and simulates the provider returning access_denied. It checks rejection of mismatched state and the packaged cancellation screen. A successful external account login and browser-to-app link dispatch require a separate device check.
