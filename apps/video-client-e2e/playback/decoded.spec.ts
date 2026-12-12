import { test, expect, type BrowserContext, type Page } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { resolve, sep } from 'node:path';

const root = resolve(__dirname, '../../../dist/apps/video-client/browser');
const origin = 'https://video.test';
const watch = origin + '/watch/sample';

async function serve(
  context: BrowserContext,
  media: Buffer,
  status = 'ready',
  guard?: () => Promise<boolean>
) {
  const calls = { views: 0, originals: 0 };
  await context.route('**/*', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin !== origin) return route.abort();
    const path = url.pathname;
    if (path === '/api/videos/sample')
      return route.fulfill({
        json: {
          id: 'sample',
          title: 'Playback fixture',
          viewCount: 0,
          likeCount: 0,
          createdAt: '2026-01-01',
          processingStatus: status,
          assetId: 'original',
          playbackAssetId: status === 'ready' ? 'processed' : undefined,
        },
      });
    if (path === '/api/videos/sample/view' && request.method() === 'POST') {
      calls.views++;
      return route.fulfill({ status: 204 });
    }
    if (path === '/api/asset/original') calls.originals++;
    if (path === '/api/asset/processed') {
      if (guard && !(await guard())) return route.fulfill({ status: 503 });
      const range = /^bytes=(\d+)-(\d*)$/.exec(
        request.headers()['range'] || ''
      );
      const start = Number(range?.[1] || 0);
      const end = Math.min(
        Number(range?.[2] || media.length - 1),
        media.length - 1
      );
      return route.fulfill({
        status: range ? 206 : 200,
        contentType: 'video/mp4',
        headers: {
          'Accept-Ranges': 'bytes',
          ...(range
            ? {
                'Content-Range':
                  'bytes ' + start + '-' + end + '/' + media.length,
              }
            : {}),
        },
        body: media.subarray(start, end + 1),
      });
    }
    const file = resolve(
      root,
      path === '/watch/sample' ? 'index.csr.html' : path.slice(1)
    );
    if (file.startsWith(root + sep) && existsSync(file))
      return route.fulfill({ path: file });
    return route.fulfill({ status: 404 });
  });
  return calls;
}

async function play(page: Page) {
  const video = page.locator('video-player video');
  await expect(video).toBeVisible();
  await video.evaluate(async (v: HTMLVideoElement) => {
    v.muted = true;
    await v.play();
  });
  await expect
    .poll(() =>
      video.evaluate(
        (v: HTMLVideoElement) =>
          v.videoWidth === 320 &&
          v.currentTime > 0.25 &&
          v.getVideoPlaybackQuality().totalVideoFrames > 1
      )
    )
    .toBe(true);
  await video.evaluate(async (v: HTMLVideoElement) => {
    v.pause();
    v.currentTime = 3;
    await v.play();
  });
  await expect
    .poll(() =>
      video.evaluate((v: HTMLVideoElement) => !v.seeking && v.currentTime > 3.2)
    )
    .toBe(true);
}

test('processed MP4 decodes and seeks across reload and a fresh mobile-sized session', async ({
  page,
  browser,
}, info) => {
  const file = info.outputPath('fixture.mp4');
  execFileSync('ffmpeg', [
    '-y',
    '-loglevel',
    'error',
    '-f',
    'lavfi',
    '-i',
    'testsrc2=size=320x180:rate=24',
    '-t',
    '5',
    '-an',
    '-c:v',
    'libx264',
    '-pix_fmt',
    'yuv420p',
    '-movflags',
    '+faststart',
    file,
  ]);
  const media = readFileSync(file);
  const calls = await serve(page.context(), media);
  await page.goto(watch);
  await play(page);
  await page.reload();
  await play(page);
  expect(calls).toEqual({ views: 2, originals: 0 });
  const context = await browser.newContext({
    viewport: { width: 375, height: 812 },
  });
  try {
    const mobile = await serve(context, media);
    const second = await context.newPage();
    await second.goto(watch);
    await play(second);
    expect(mobile).toEqual({ views: 1, originals: 0 });
  } finally {
    await context.close();
  }
});

for (const status of ['processing', 'failed']) {
  test(
    status + ' cannot fall back to the original upload',
    async ({ page }) => {
      const calls = await serve(page.context(), Buffer.alloc(0), status);
      await page.goto(watch);
      await expect(
        page.getByText('Video unavailable for playback')
      ).toBeVisible();
      await expect(page.locator('video')).toHaveCount(0);
      expect(calls).toEqual({ views: 0, originals: 0 });
    }
  );
}

test('keyboard playback recovers after a failed file and a delayed retry', async ({
  page,
}, info) => {
  const file = info.outputPath('keyboard.mp4');
  execFileSync('ffmpeg', [
    '-y',
    '-loglevel',
    'error',
    '-f',
    'lavfi',
    '-i',
    'testsrc2=size=320x180:rate=24',
    '-t',
    '12',
    '-an',
    '-c:v',
    'libx264',
    '-pix_fmt',
    'yuv420p',
    '-movflags',
    '+faststart',
    file,
  ]);
  let retry = false;
  let permit!: () => void;
  const waiting = new Promise<void>((resolve) => (permit = resolve));
  const calls = await serve(
    page.context(),
    readFileSync(file),
    'ready',
    async () => {
      if (!retry) return false;
      await waiting;
      return true;
    }
  );
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto(watch);
  await expect(page.getByText('Playback interrupted')).toBeVisible();
  const video = page.getByLabel('Playback fixture', { exact: true });
  await expect(video).toBeVisible();
  retry = true;
  await video.evaluate((v: HTMLVideoElement) => {
    v.muted = true;
  });
  await page.getByRole('button', { name: 'Retry playback' }).press('Enter');
  await expect(page.getByText('Buffering video…')).toBeVisible();
  permit();
  await expect
    .poll(() => video.evaluate((v: HTMLVideoElement) => v.currentTime))
    .toBeGreaterThan(0.1);
  await expect(page.getByText('Buffering video…')).toHaveCount(0);
  await video.focus();
  await page.keyboard.press('k');
  await expect(video).toHaveJSProperty('paused', true);
  await page.keyboard.press('l');
  await expect
    .poll(() => video.evaluate((v: HTMLVideoElement) => v.currentTime))
    .toBeGreaterThan(5);
  await page.keyboard.press('j');
  await expect
    .poll(() => video.evaluate((v: HTMLVideoElement) => v.currentTime))
    .toBeLessThan(5);
  await page.keyboard.press('m');
  await expect(video).toHaveJSProperty('muted', false);
  await page.keyboard.press('k');
  await expect(video).toHaveJSProperty('paused', false);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth)
  ).toBeLessThanOrEqual(375);
  expect(calls.originals).toBe(0);
});
