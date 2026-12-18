# Web installation and mobile distribution

## 1. Browser installation

Cover every Nx Angular application with its own HTML entry point, including private consoles and whitebox demos. Storybook is a component workbench. The production sample registry lists 15 public clients, a subset of the 24 Angular applications. Keep each deployment on its own origin with a root base URL. A configurable client installs as the host application, with no tenant identity or credentials in the manifest.

Use a linked standalone manifest, a stable root launch URL, theme metadata, an Apple touch icon and square 192 and 512 pixel PNGs. Reuse existing artwork and use initials where launcher artwork is missing. Let users choose installation through browser controls. Preserve Learning's existing service worker. Assess offline support per product separately, including account switching, logout and stale data.

Run `pnpm run validate:pwa` after adding a client. For deployment acceptance, check the HTTPS origin serves the manifest and PNGs without auth redirects or HTML fallbacks. Install from Chrome on desktop and Android and Add to Home Screen in iOS Safari. Check the name and artwork, launch from the icon in standalone mode, sign in, reload a deep link, sign out and relaunch. Record browser, OS, origin and result per client.

## 2. One Capacitor pilot

Use `net.christopherrutherford.optimistictanuki` as the shared native package root. Append a unique client suffix for the Android namespace, application ID and iOS bundle ID. Forge of Will uses `net.christopherrutherford.optimistictanuki.forgeofwill`.

Start with Forge of Will, a registered client with existing icons. All 24 builds include server configuration. Before adding native projects, produce a browser-only Angular build with a real index.html and test it without the Node server. Check hydration, direct route loads and asset paths. Forge's risk service uses /api/project-planning/risk. A packaged WebView needs a trusted HTTPS gateway for relative API calls, sockets and uploads. Verify origin allowlists, cookie and CSRF behavior, system-browser OAuth callbacks and logout with the auth service.

Once that works, pin Capacitor core, CLI and platforms together. Use one shared config factory with per-app display name, approved bundle ID and browser output directory. Bundle local assets and keep development server URLs out of release builds. Use Android Studio with its SDK and JDK for Android and macOS with Xcode for iOS. From the pilot shell, add each platform once with `pnpm exec cap add android` or `pnpm exec cap add ios`, then run `pnpm exec cap sync` after each web build and `pnpm exec cap open android` or `pnpm exec cap open ios`.

## 3. Distribution decision

On a device, cold launch with the dev server stopped, verify the packaged version, then test login, project edits, resume, back navigation, external links, keyboard, safe areas and network loss. Before a store submission, confirm product-specific mobile value, publisher accounts, signing keys and provisioning, privacy disclosures, permissions, deletion flows, billing rules, screenshots and review credentials. Keep secrets outside source control. Decide per product whether store distribution is worthwhile. Keep internal consoles and demos out of public store submissions by default.

## Initial verification

The Nx asset and metadata check passed for 24 clients. Local Chrome reported no manifest or installability errors with requests fulfilled from files. Forge of Will used the production index.html and Platform Setup used the production index.csr.html. The other 22 used source HTML and assets. Platform Setup's route extraction timed out during the parallel build and passed when built separately with NG_BUILD_MAX_WORKERS=2. Neither deployed HTTPS installation nor device launch has been verified.

Forge of Will emits both a prerendered index.html and index.csr.html. Platform Setup emits only index.csr.html in its browser directory. For the pilot, stage the client-rendered entry as index.html in a separate packaging directory and verify Angular boots there before deciding whether a separate build configuration is necessary.

## Forge pilot result

The [mobile pilot](../../mobile/forgeofwill/README.md) now stages the client-rendered entry and generates or syncs Capacitor projects through Nx. The Android debug APK built and launched on the ci34 Android 14 emulator without a dev server. The packaged entry matched the production client entry byte for byte. The landing page displayed both headline lines and wrapped its introductory text after the mobile layout fix. Seven interceptor tests passed. No authenticated session, live socket, OAuth callback, iOS build or store submission was verified.

## Android rollout

Forge of Will, Optimistic Tanuki, Towne Square, Daily 6 and Digital Grange share the [mobile packaging and Android sign-in flow](../../mobile/README.md). All five production web builds, Android sync targets and debug APK builds passed. Two Android 16 emulator checks per app covered provider discovery, signed-out session and login routing, and simulated provider cancellation with state validation. Towne Square also showed the approximate-location prompt on request.

The operator confirmed Forge of Will account linking and Optimistic Tanuki sign-in through the automatic age check on a phone. Real account sign-in for Towne Square, Daily 6 and Digital Grange remains unverified. Guardian approval, account switching, authenticated relaunch, iOS and store distribution still need validation.
