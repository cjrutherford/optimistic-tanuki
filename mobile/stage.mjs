import { copyFileSync, cpSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';

export function stage(app, cwd) {
  const browser = join(cwd, '../../dist/apps', app, 'browser');
  const www = join(cwd, 'www');
  const entry = join(browser, 'index.csr.html');
  const root = app === 'digital-homestead' ? 'dh-root' : 'app-root';
  if (!readFileSync(entry, 'utf8').includes('<' + root)) {
    throw new Error(`Missing ${app} client bootstrap`);
  }

  // Keep Angular SSR pages and source maps out of the native bundle.
  rmSync(www, { recursive: true, force: true });
  cpSync(browser, www, {
    recursive: true,
    filter: (path) => !path.endsWith('.html') && !path.endsWith('.map'),
  });
  copyFileSync(entry, join(www, 'index.html'));
  console.log(`Staged ${app} client assets in ${www}`);
}
