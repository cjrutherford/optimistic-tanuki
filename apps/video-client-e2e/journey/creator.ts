import { expect, type Page, type TestInfo } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';

export async function post(
  page: Page,
  path: string,
  action: () => Promise<void>
) {
  const [response] = await Promise.all([
    page.waitForResponse(
      (r) =>
        new URL(r.url()).pathname === path && r.request().method() === 'POST',
      { timeout: 12000 }
    ),
    action(),
  ]);
  expect(response.ok(), path + ' HTTP ' + response.status()).toBeTruthy();
  return response;
}
export async function play(page: Page, id: string) {
  const video = page.locator('video-player video');
  await expect(video).toBeVisible();
  await post(page, '/api/videos/' + id + '/view', () =>
    video.evaluate(async (v: HTMLVideoElement) => {
      v.muted = true;
      await v.play();
    })
  );
  await expect
    .poll(() =>
      video.evaluate(
        (v: HTMLVideoElement) =>
          v.videoWidth > 0 &&
          v.currentTime > 0.2 &&
          v.getVideoPlaybackQuality().totalVideoFrames > 1
      )
    )
    .toBe(true);
  await video.evaluate((v: HTMLVideoElement) => {
    v.currentTime = 3;
  });
  await expect
    .poll(() =>
      video.evaluate((v: HTMLVideoElement) => !v.seeking && v.currentTime > 3.2)
    )
    .toBe(true);
}
export async function registerCreator(page: Page, baseURL: string | undefined) {
  const key = randomUUID().replace(/-/g, '').slice(0, 12);
  const email = 'creator-' + key + '@example.test';
  const password = 'Creator!9' + randomUUID();
  await page.goto('/register');
  await page.getByLabel('First Name').fill('Creator' + key);
  await page.getByLabel('Last Name').fill('Journey');
  await page.getByLabel('Email', { exact: true }).fill(email);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByLabel('Confirm Password').fill(password);
  await post(page, '/api/authentication/register', () =>
    page.locator('.register-container form button[type=submit]').click()
  );
  await page.waitForURL('**/login', { timeout: 10000 });
  await page.getByLabel('Email', { exact: true }).fill(email);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await post(page, '/api/authentication/login', () =>
    page.locator('.login-container form button[type=submit]').click()
  );
  await expect(page).toHaveURL(baseURL + '/');
  await page.goto('/my-channel');
  const channel = await (
    await post(page, '/api/videos/channels', () =>
      page.getByRole('button', { name: 'Create Channel' }).click()
    )
  ).json();
  expect(channel.id).toBeTruthy();
  return { channel, key };
}
export function fixture(info: TestInfo, seconds = 6) {
  const file = info.outputPath('sample.mp4');
  execFileSync('ffmpeg', [
    '-loglevel',
    'error',
    '-f',
    'lavfi',
    '-i',
    'testsrc2=size=320x180:rate=24',
    '-t',
    String(seconds),
    '-an',
    '-c:v',
    'libx264',
    '-pix_fmt',
    'yuv420p',
    file,
  ]);
  return file;
}
export async function upload(
  page: Page,
  channelId: string,
  file: string,
  key: string,
  visibility: 'public' | 'unlisted' | 'private' = 'public'
) {
  await page.goto('/upload');
  await page.locator('#videoFile').setInputFiles(file);
  await page.locator('[name=title]').fill('Journey ' + key);
  await page.locator('[name=channelId]').selectOption(channelId);
  await page.locator('[name=visibility]').selectOption(visibility);
  const uploaded = await (
    await post(page, '/api/videos', () =>
      page.getByRole('button', { name: 'Upload Video', exact: true }).click()
    )
  ).json();
  expect(uploaded.id).toBeTruthy();
  return uploaded;
}
