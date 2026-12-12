import { test, expect, type Page } from '@playwright/test';
import { registerCreator, fixture, upload } from './creator';

async function fits(page: Page) {
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
    .toBeLessThanOrEqual(375);
}

test('a viewer subscribes and controls tab history at 375px', async ({
  page,
  browser,
  baseURL,
}, info) => {
  const { channel, key } = await registerCreator(page, baseURL);
  await page.goto('/upload');
  await expect(
    page.getByText(/include captions in the video itself/)
  ).toBeVisible();
  const { id } = await upload(page, channel.id, fixture(info, 12), key);
  await expect(
    page.getByRole('status').filter({ hasText: 'Preparing your video' })
  ).toBeVisible();
  await expect(page).toHaveURL(baseURL + '/watch/' + id, { timeout: 60000 });
  const viewer = await browser.newPage({ baseURL });
  try {
    const second = await registerCreator(viewer, baseURL);
    await viewer.setViewportSize({ width: 375, height: 812 });
    await viewer.goto('/');
    await expect(viewer.locator('video-card').first()).toBeVisible();
    await fits(viewer);
    await viewer.goto('/history');
    await viewer.getByRole('button', { name: 'Turn on watch history' }).click();
    await expect(viewer.getByText('No recent videos')).toBeVisible();
    await fits(viewer);
    await viewer.goto('/watch/' + id);
    const subscribe = viewer.getByRole('button', {
      name: 'Subscribe',
      exact: true,
    });
    await expect(subscribe).toBeVisible();
    await fits(viewer);
    const box = await viewer.locator('video-player video').boundingBox();
    expect(box!.width).toBeGreaterThan(275);
    expect(box!.x + box!.width).toBeLessThanOrEqual(375);
    await subscribe.click();
    const unsubscribe = viewer.getByRole('button', {
      name: 'Unsubscribe',
      exact: true,
    });
    await expect(unsubscribe).toBeVisible();
    await viewer.reload();
    await expect(unsubscribe).toBeVisible();
    await expect(
      page.getByRole('button', { name: 'Subscribe', exact: true })
    ).toHaveCount(0);
    await page.goto('/my-channel');
    await page.getByRole('button', { name: 'Analytics' }).click();
    await expect(
      page
        .locator('.stat-card')
        .filter({ hasText: 'Subscribers' })
        .locator('.stat-value')
    ).toHaveText('1');
    const video = viewer.locator('video-player video');
    await video.focus();
    await viewer.keyboard.press('k');
    await expect
      .poll(() => video.evaluate((v: HTMLVideoElement) => v.currentTime))
      .toBeGreaterThan(0.2);
    await viewer.keyboard.press('k');
    await expect(video).toHaveJSProperty('paused', true);
    await viewer.goto('/history');
    const saved = viewer.getByRole('link', { name: 'Journey ' + key });
    await expect(saved).toBeVisible();
    await fits(viewer);
    await saved.press('Enter');
    await expect(viewer).toHaveURL(baseURL + '/watch/' + id);
    await viewer.goto('/channel/' + channel.id);
    await expect(unsubscribe).toBeVisible();
    await fits(viewer);
    await unsubscribe.click();
    await expect(subscribe).toBeVisible();
    await viewer.reload();
    await expect(subscribe).toBeVisible();
    await viewer.goto('/history');
    await viewer
      .getByRole('button', { name: 'Turn off and clear history' })
      .click();
    await viewer.reload();
    await expect(
      viewer.getByRole('button', { name: 'Turn on watch history' })
    ).toBeVisible();
    await expect(saved).toHaveCount(0);
    const headers = {
      'x-ot-appscope': 'video-client',
      'x-ot-app-id': 'video-platform',
      'x-ot-session-mode': 'cookie',
    };
    const path = '/api/videos/subscriptions';
    expect(
      (
        await viewer.request.get(path + '/user/' + channel.userId, { headers })
      ).status()
    ).toBe(403);
    expect(
      (
        await viewer.request.get(path + '/channel/' + channel.id, { headers })
      ).status()
    ).toBe(404);
    expect(
      (
        await viewer.request.post(path, {
          headers,
          data: {
            channelId: second.channel.id,
            userId: channel.userId,
            profileId: channel.profileId,
          },
        })
      ).status()
    ).toBe(403);
  } finally {
    await viewer.close();
  }
});
