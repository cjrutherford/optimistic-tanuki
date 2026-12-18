import { execFileSync } from 'node:child_process';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { stage } from './stage.mjs';

const [app, platform] = process.argv.slice(2);
const destinations = new Map([
  ['forgeofwill', '/projects'],
  ['d6', '/dashboard'],
  ['digital-homestead', '/blog'],
  ['client-interface', '/feed'],
  ['local-hub', '/'],
]);
if (!destinations.has(app) || !['android', 'ios'].includes(platform)) {
  throw new Error('Expected a supported mobile client and android or ios');
}
const cwd = fileURLToPath(new URL(`./${app}/`, import.meta.url));
const { appId, server } = JSON.parse(
  readFileSync(join(cwd, 'capacitor.config.json'), 'utf8')
);
const host = server.hostname;
stage(app, cwd);
const action = existsSync(join(cwd, platform)) ? 'sync' : 'add';
console.log(`Running Capacitor ${action} for ${app} on ${platform}`);
execFileSync('pnpm', ['exec', 'cap', action, platform], {
  cwd,
  stdio: 'inherit',
});

if (platform === 'android') {
  const src = join(cwd, 'android/app/src');
  for (const [sourceSet, file] of [
    ['main', 'MainActivity.java'],
    ['main', 'MobileOAuth.java'],
    ['androidTest', 'MobileSessionTest.java'],
  ]) {
    const destination = join(src, sourceSet, 'java', ...appId.split('.'));
    mkdirSync(destination, { recursive: true });
    const template = readFileSync(
      new URL(`android-src/${file}.template`, import.meta.url),
      'utf8'
    );
    writeFileSync(
      join(destination, file),
      template
        .replaceAll('__PACKAGE__', appId)
        .replaceAll('__HOST__', host)
        .replaceAll('__SCOPE__', app)
        .replaceAll('__RETURN_PATH__', destinations.get(app))
    );
  }

  // Replace the starter artwork in both fresh and previously synced projects.
  const res = join(src, 'main/res');
  const artwork = join(cwd, 'www/android-chrome-512x512.png');
  const writeResource = (folder, file, content) => {
    mkdirSync(join(res, folder), { recursive: true });
    writeFileSync(join(res, folder, file), content);
  };
  for (const folder of readdirSync(res)) {
    if (/^drawable(?:-(?:port|land)-\w+)?$/.test(folder)) {
      rmSync(join(res, folder, 'splash.png'), { force: true });
    }
    if (/^mipmap-\w+dpi$/.test(folder)) {
      for (const name of [
        'ic_launcher',
        'ic_launcher_round',
        'ic_launcher_foreground',
      ]) {
        rmSync(join(res, folder, name + '.png'), { force: true });
      }
    }
  }
  const drawables = join(res, 'drawable-nodpi');
  mkdirSync(drawables, { recursive: true });
  copyFileSync(artwork, join(drawables, 'app_icon.png'));
  // Android crops the adaptive foreground. Leave room for the transparent D6 mark.
  const inset = app === 'd6' ? '20%' : '10%';
  writeResource(
    'drawable',
    'app_foreground.xml',
    `<inset xmlns:android="http://schemas.android.com/apk/res/android"
      android:drawable="@drawable/app_icon" android:inset="${inset}"/>`
  );
  for (const name of ['ic_launcher', 'ic_launcher_round']) {
    writeResource(
      'mipmap-anydpi-v26',
      name + '.xml',
      `<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
        <background android:drawable="@color/ic_launcher_background"/>
        <foreground android:drawable="@drawable/app_foreground"/>
      </adaptive-icon>`
    );
  }
  writeResource(
    'values',
    'launcher.xml',
    `<resources>
      <item name="ic_launcher" type="mipmap">@drawable/app_icon</item>
      <item name="ic_launcher_round" type="mipmap">@drawable/app_icon</item>
    </resources>`
  );
  const styles = join(res, 'values/styles.xml');
  writeFileSync(
    styles,
    readFileSync(styles, 'utf8').replace(
      '<item name="android:background">@drawable/splash</item>',
      `<item name="windowSplashScreenAnimatedIcon">@mipmap/ic_launcher</item>
        <item name="windowSplashScreenBackground">@color/ic_launcher_background</item>`
    )
  );
  const manifest = join(src, 'main/AndroidManifest.xml');
  let xml = readFileSync(manifest, 'utf8')
    .replace(
      'android:icon="@drawable/app_icon"',
      'android:icon="@mipmap/ic_launcher"'
    )
    .replace(
      'android:roundIcon="@drawable/app_icon"',
      'android:roundIcon="@mipmap/ic_launcher_round"'
    );
  if (!xml.includes('android:pathPrefix="/api/oauth/callback/"')) {
    const marker = '        </activity>';
    if (!xml.includes(marker)) throw new Error('Missing Capacitor activity');
    xml = xml.replace(
      marker,
      `            <intent-filter android:autoVerify="true">
                <action android:name="android.intent.action.VIEW" />
                <category android:name="android.intent.category.DEFAULT" />
                <category android:name="android.intent.category.BROWSABLE" />
                <data android:scheme="https" android:host="${host}"
                      android:pathPrefix="/api/oauth/callback/" />
            </intent-filter>
${marker}`
    );
  }
  // Towne Square sorts towns on the device after the user opts in.
  const coarse = 'android.permission.ACCESS_COARSE_LOCATION';
  if (app === 'local-hub' && !xml.includes(coarse)) {
    xml = xml.replace(
      '</manifest>',
      `    <uses-permission android:name="${coarse}" />\n</manifest>`
    );
  }
  writeFileSync(manifest, xml);
}
