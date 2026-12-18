import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join, matchesGlob, relative } from 'node:path';
import { createProjectGraphAsync } from '@nx/devkit';
import { load } from 'cheerio';

// Check the paths the Angular builder actually copies, including Learning's
// separate src/assets and manifest rules.
function readAsset(assets, url) {
  assert(url && !url.includes(':'), 'Expected a local asset URL');
  for (const { input, output = '.', glob, ignore = [] } of assets) {
    const path = relative(output, url.replace(/^\//, ''));
    if (path.startsWith('..') || !matchesGlob(path, glob)) continue;
    if (ignore.some((pattern) => matchesGlob(path, pattern))) continue;
    const file = join(input, path);
    if (existsSync(file)) return readFileSync(file);
  }
  throw new Error(`Missing build asset ${url}`);
}

function checkClient({ root, targets }) {
  const { options, configurations } = targets.build;
  const { assets, index } = { ...options, ...configurations?.production };
  const $ = load(readFileSync(index ?? join(root, 'src/index.html')));
  assert.equal($('base').attr('href'), '/');
  assert.equal($('link[rel="manifest"]').length, 1);
  const manifest = JSON.parse(
    readAsset(assets, $('link[rel="manifest"]').attr('href'))
  );
  assert(
    manifest.name?.trim() && manifest.short_name?.trim(),
    'Missing install name'
  );
  assert.equal(manifest.start_url, '/');
  assert.equal(manifest.scope ?? '/', '/');
  assert.equal(manifest.display, 'standalone');
  assert($('meta[name="theme-color"]').length, 'Missing theme color');
  readAsset(assets, $('link[rel="apple-touch-icon"]').attr('href'));
  for (const size of [192, 512]) {
    const icon = manifest.icons.find(
      (item) =>
        item.sizes === `${size}x${size}` &&
        (item.purpose ?? 'any').split(' ').includes('any')
    );
    assert.equal(icon?.type, 'image/png', `Missing ${size}px launcher icon`);
    const png = readAsset(assets, icon.src);
    assert.equal(png.toString('hex', 0, 8), '89504e470d0a1a0a', icon.src);
    assert.equal(png.readUInt32BE(16), size, icon.src);
    assert.equal(png.readUInt32BE(20), size, icon.src);
  }
}

const { nodes } = await createProjectGraphAsync();
const clients = Object.values(nodes).filter(({ data }) =>
  [
    '@angular/build:application',
    '@angular-devkit/build-angular:application',
  ].includes(data.targets?.build?.executor)
);
assert(clients.length, 'No Angular applications found');
for (const { name, data } of clients) {
  try {
    checkClient(data);
  } catch (error) {
    console.error(name, error.message);
    process.exitCode = 1;
  }
}
console.log(`Checked PWA metadata for ${clients.length} Angular clients.`);
