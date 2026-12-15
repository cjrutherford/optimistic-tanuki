import { test, expect } from '@playwright/test';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { registerCreator, fixture, upload, play } from '../journey/creator';
import { container } from '../recovery/stack';
const headers = {
  'x-ot-appscope': 'video-client',
  'x-ot-app-id': 'video-platform',
  'x-ot-session-mode': 'cookie',
};
function ops(...args: string[]) {
  const script = readFileSync(
    resolve(__dirname, '../../../scripts/signal-house-ops.cjs')
  );
  const result = spawnSync(
    'docker',
    [
      'exec',
      '-i',
      container('videos'),
      'sh',
      '-ec',
      'export PGHOST="$POSTGRES_HOST" PGUSER="$POSTGRES_USER" PGPASSWORD="$POSTGRES_PASSWORD"; exec node - "$@"',
      'ops',
      ...args,
    ],
    { input: script, encoding: 'utf8', timeout: 20000 }
  );
  expect(args[0] === 'health' ? [0, 2] : [0], result.stderr).toContain(
    result.status
  );
  return JSON.parse(result.stdout);
}
test('a human can review, hold and privately restore a reported video', async ({
  page,
  browser,
  baseURL,
}, info) => {
  const { channel, key } = await registerCreator(page, baseURL);
  const { id, assetId } = await upload(page, channel.id, fixture(info), key);
  await expect(page).toHaveURL(baseURL + '/watch/' + id, { timeout: 60000 });
  const path = '/api/videos/' + id;
  const metadata = await (await page.request.get(path)).json();
  const media = '/api/asset/';
  const playlist = media + metadata.hlsManifestAssetId;
  const segments = (await (await page.request.get(playlist)).text())
    .split('\n')
    .filter((line) => line.startsWith(media));
  expect(segments.length).toBeGreaterThan(0);
  const viewer = await browser.newPage({ baseURL });
  try {
    await registerCreator(viewer, baseURL);
    await viewer.goto('/watch/' + id);
    await viewer.getByRole('button', { name: 'Report video' }).click();
    await viewer.getByText('Spam', { exact: true }).click();
    const [reported] = await Promise.all([
      viewer.waitForResponse((r) => r.url().endsWith('/api/privacy/report')),
      viewer.getByRole('button', { name: 'Submit Report' }).click(),
    ]);
    expect(reported.status()).toBe(201);
    await expect(viewer.getByText(/Report submitted/)).toBeVisible();
    const report = (await reported.json()).id;
    expect(ops('queue')).toContainEqual(
      expect.objectContaining({
        id: report,
        contentId: id,
        status: 'pending',
        reason: 'spam',
      })
    );
    expect(ops('health').pending).toBeGreaterThan(0);
    expect(
      (
        await viewer.request.get('/api/privacy/operator/reports', { headers })
      ).status()
    ).toBe(403);
    expect((await viewer.request.get(path)).status()).toBe(200);
    expect(ops('hold', report, 'test-review').decision).toBe('hold');
    for (const session of [page, viewer]) {
      for (const url of [
        path,
        media + assetId,
        media + metadata.playbackAssetId,
        media + metadata.thumbnailAssetId,
        playlist,
        ...segments,
      ]) {
        expect((await session.request.get(url)).status(), url).toBe(404);
      }
      expect(
        (
          await (
            await session.request.get('/api/videos/channel/' + channel.id)
          ).text()
        ).includes(id)
      ).toBe(false);
    }
    expect(
      (
        await page.request.put(path, {
          headers,
          data: { visibility: 'public' },
        })
      ).status()
    ).toBe(404);
    expect(
      (
        await page.request.post('/api/videos', {
          headers,
          data: {
            channelId: channel.id,
            assetId,
            title: 'Duplicate held upload',
            visibility: 'public',
          },
        })
      ).status()
    ).toBe(403);
    expect(ops('health').held).toBeGreaterThan(0);
    expect(ops('release', report, 'test-appeal').decision).toBe('release');
    expect((await (await page.request.get(path)).json()).visibility).toBe(
      'private'
    );
    expect((await viewer.request.get(path)).status()).toBe(404);
    expect(
      (
        await viewer.request.post('/api/privacy/report', {
          headers,
          data: { contentType: 'video', contentId: id, reason: 'spam' },
        })
      ).status()
    ).toBe(404);
    await page.reload();
    await play(page, id);
    expect((await page.request.delete(path, { headers })).status()).toBe(200);
    expect((await page.request.get(media + assetId)).status()).toBe(404);
  } finally {
    await viewer.close();
  }
});
