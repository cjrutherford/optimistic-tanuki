import { test, expect } from '@playwright/test';
import { registerCreator, fixture, upload, play } from './creator';
test('a new creator publishes a playable video for another viewer', async ({
  page,
  browser,
  baseURL,
}, info) => {
  const { channel, key } = await registerCreator(page, baseURL);
  await expect(page).toHaveTitle('Signal House');
  const uploaded = await upload(page, channel.id, fixture(info), key);
  const path = '/api/videos/' + uploaded.id;
  await expect
    .poll(
      async () => {
        const response = await page.request.get(path);
        if (response.status() === 404) return 'pending';
        expect(response.ok()).toBeTruthy();
        const video = await response.json();
        expect(video.playbackAssetId).toBeTruthy();
        expect(video.playbackAssetId).not.toEqual(uploaded.assetId);
        return video.processingStatus;
      },
      { timeout: 60000, intervals: [500, 1000, 2000] }
    )
    .toBe('ready');
  const ready = await (await page.request.get(path)).json();
  expect(ready.thumbnailAssetId).toBeTruthy();
  const thumbnail = await page.request.get(
    '/api/asset/' + ready.thumbnailAssetId
  );
  expect(thumbnail.status()).toBe(200);
  expect((await thumbnail.body()).subarray(0, 2).toString('hex')).toBe('ffd8');
  const manifest = await page.request.get(
    '/api/asset/' + ready.hlsManifestAssetId
  );
  expect(manifest.status()).toBe(200);
  const lines = (await manifest.text())
    .split('\n')
    .filter((line) => line && !line.startsWith('#'));
  expect(lines.length).toBeGreaterThan(0);
  for (const segment of lines) {
    expect(segment).toMatch(/^\/api\/asset\/[a-f0-9-]{36}$/);
    const response = await page.request.get(segment);
    expect(response.status()).toBe(200);
    expect((await response.body()).length).toBeGreaterThan(0);
  }
  const watch = '/watch/' + uploaded.id;
  await expect(page).toHaveURL(baseURL + watch, { timeout: 12000 });
  await play(page, uploaded.id);
  await page.reload();
  await play(page, uploaded.id);
  const viewer = await browser.newContext({ baseURL });
  try {
    const second = await viewer.newPage();
    await second.goto(watch);
    await play(second, uploaded.id);
  } finally {
    await viewer.close();
  }
  const readback = await page.request.get(path);
  expect((await readback.json()).viewCount).toBe(3);
});
