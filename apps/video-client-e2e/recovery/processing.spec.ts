import { test, expect, type Page } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import {
  registerCreator,
  fixture,
  upload,
  play,
  post,
} from '../journey/creator';

function container(service: 'videos' | 'video-transcoder-worker') {
  const project = process.env['SIGNAL_HOUSE_RECOVERY_PROJECT'];
  if (
    !project ||
    !/^(video-journey-[0-9]+|signal-v2-test|signal-v3-test)$/.test(project)
  )
    throw new Error('Use an isolated video journey project');
  const name = project + '-' + service + '-1';
  const labels = JSON.parse(
    execFileSync(
      'docker',
      ['inspect', '--format', '{{json .Config.Labels}}', name],
      { encoding: 'utf8' }
    )
  );
  if (
    labels['com.docker.compose.project'] !== project ||
    labels['com.docker.compose.service'] !== service ||
    !labels['com.docker.compose.project.config_files']
      .split(',')
      .some((file: string) => file.endsWith('/e2e/video-journey.yaml'))
  )
    throw new Error('Unexpected Docker project');
  return name;
}
function docker(...args: string[]) {
  return execFileSync('docker', args, {
    encoding: 'utf8',
    timeout: 20000,
  }).trim();
}
function restoreWorker(worker: string) {
  if (docker('inspect', '--format', '{{.State.Paused}}', worker) === 'true')
    docker('unpause', worker);
  docker('start', worker);
}
async function state(page: Page, id: string) {
  const r = await page.request.get('/api/videos/processing/overview', {
    headers: {
      'x-ot-appscope': 'video-client',
      'x-ot-app-id': 'video-platform',
      'x-ot-session-mode': 'cookie',
    },
  });
  if (!r.ok()) return r.status();
  return (await r.json()).jobs.find((job: { id: string }) => job.id === id)
    ?.processingStatus;
}
test('worker interruption is visible, retry reuses the original and ready jobs cannot be requeued', async ({
  page,
  baseURL,
}, info) => {
  const worker = container('video-transcoder-worker');
  const { channel, key } = await registerCreator(page, baseURL);
  const file = fixture(info);
  docker('pause', worker);
  let id: string;
  try {
    id = (await upload(page, channel.id, file, key)).id;
    await expect.poll(() => state(page, id)).toBe('processing');
    await expect
      .poll(() =>
        docker(
          'exec',
          container('videos'),
          'find',
          '/usr/src/app/storage/.video-processing-imports/' + id,
          '-name',
          'input'
        )
      )
      .toContain('/input');
    docker('kill', worker);
  } finally {
    restoreWorker(worker);
  }
  await expect.poll(() => state(page, id), { timeout: 15000 }).toBe('failed');
  await expect(
    page.getByText('Check processing or retry on My Channel')
  ).toBeVisible({ timeout: 10000 });
  await page.getByText('Check processing or retry on My Channel').click();
  const path = '/api/videos/' + id + '/retry-processing';
  const retry = await post(page, path, () =>
    page.getByRole('button', { name: 'Retry processing' }).click()
  );
  expect(await retry.json()).toEqual({ queued: true });
  await expect.poll(() => state(page, id), { timeout: 30000 }).toBe('ready');
  const duplicate = await page.request.post(path, {
    headers: {
      'x-ot-appscope': 'video-client',
      'x-ot-app-id': 'video-platform',
      'x-ot-session-mode': 'cookie',
    },
    data: {},
  });
  expect(await duplicate.json()).toEqual({ queued: false });
  await page.goto('/watch/' + id);
  await play(page, id);
});
test('service restart recovers the interrupted job and removes staging files', async ({
  page,
  baseURL,
}, info) => {
  const worker = container('video-transcoder-worker');
  const videos = container('videos');
  const { channel, key } = await registerCreator(page, baseURL);
  const file = fixture(info);
  docker('pause', worker);
  let id: string;
  try {
    id = (await upload(page, channel.id, file, key)).id;
    await expect.poll(() => state(page, id)).toBe('processing');
    await expect
      .poll(() =>
        docker(
          'exec',
          videos,
          'find',
          '/usr/src/app/storage/.video-processing-imports/' + id,
          '-name',
          'input'
        )
      )
      .toContain('/input');
    docker('kill', videos);
    docker('kill', worker);
  } finally {
    restoreWorker(worker);
    docker('start', videos);
  }
  await expect.poll(() => state(page, id), { timeout: 30000 }).toBe('ready');
  await expect
    .poll(() =>
      docker(
        'exec',
        videos,
        'find',
        '/usr/src/app/storage/.video-processing-imports/' + id,
        '-type',
        'f'
      )
    )
    .toBe('');
  expect(docker('exec', videos, 'ls', '/tmp/video-processing')).not.toContain(
    id
  );
  await page.goto('/watch/' + id);
  await play(page, id);
});
test('oversized files are blocked and malformed media never plays', async ({
  page,
  baseURL,
}, info) => {
  const { channel, key } = await registerCreator(page, baseURL);
  await page.goto('/upload');
  await page.locator('#videoFile').setInputFiles({
    name: 'large.mp4',
    mimeType: 'video/mp4',
    buffer: Buffer.alloc(25 * 1024 * 1024 + 1),
  });
  await expect(page.getByText(/Video file is too large/)).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Upload Video', exact: true })
  ).toBeDisabled();
  const headers = {
    'x-ot-appscope': 'video-client',
    'x-ot-app-id': 'video-platform',
    'x-ot-session-mode': 'cookie',
  };
  const oversize = await page.request.post('/api/asset', {
    headers,
    data: {
      type: 'video',
      fileExtension: 'mp4',
      name: 'large.mp4',
      profileId: channel.profileId,
      content: Buffer.alloc(25 * 1024 * 1024 + 1).toString('base64'),
    },
  });
  expect(oversize.status()).toBe(413);
  const file = info.outputPath('invalid.mp4');
  writeFileSync(file, 'not a movie');
  const { id } = await upload(page, channel.id, file, key);
  await expect.poll(() => state(page, id), { timeout: 15000 }).toBe('failed');
  expect((await page.request.get('/api/videos/' + id)).status()).toBe(404);
  const retryPath = '/api/videos/' + id + '/retry-processing';
  const worker = container('video-transcoder-worker');
  docker('pause', worker);
  try {
    const attempts = await Promise.all(
      [1, 2].map(async () => {
        const response = await page.request.post(retryPath, {
          headers,
          data: {},
        });
        expect(response.ok()).toBeTruthy();
        return (await response.json()).queued;
      })
    );
    expect(attempts.sort()).toEqual([false, true]);
  } finally {
    docker('unpause', worker);
  }
  await expect.poll(() => state(page, id), { timeout: 15000 }).toBe('failed');
  const other = await page.context().browser()!.newPage({ baseURL });
  try {
    await registerCreator(other, baseURL);
    expect(await state(other, id)).toBeUndefined();
    const denied = await other.request.post(retryPath, { headers, data: {} });
    expect(await denied.json()).toEqual({ queued: false });
  } finally {
    await other.close();
  }
});

test('a dropped transfer keeps the selected file available for a full retry', async ({
  page,
  baseURL,
}, info) => {
  const { channel, key } = await registerCreator(page, baseURL);
  await page.goto('/upload');
  await page.locator('#videoFile').setInputFiles(fixture(info));
  await page.locator('[name=title]').fill('Transfer ' + key);
  await page.locator('[name=channelId]').selectOption(channel.id);
  const submit = page.getByRole('button', {
    name: 'Upload Video',
    exact: true,
  });
  await page.route('**/api/asset', (route) => route.abort('connectionreset'), {
    times: 1,
  });
  await submit.click();
  await expect(page.getByText('Failed to upload file')).toBeVisible();
  await expect(submit).toBeEnabled();
  const uploaded = await (
    await post(page, '/api/videos', () => submit.click())
  ).json();
  await expect(page).toHaveURL(baseURL + '/watch/' + uploaded.id, {
    timeout: 30000,
  });
  await play(page, uploaded.id);
});
