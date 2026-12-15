import { test, expect } from '@playwright/test';
import { container, docker } from './stack';
import { registerCreator, fixture, upload, play } from '../journey/creator';

test('two Videos processes serialize recovery and enforce durable admission', async ({
  page,
  baseURL,
}, info) => {
  const worker = container('video-transcoder-worker');
  const videos = container('videos');
  const db = container('db');
  const project = process.env['SIGNAL_HOUSE_RECOVERY_PROJECT']!;
  expect(project).toMatch(/^video-journey-[0-9]+$/);
  const sql = (name: string, query: string) =>
    docker('exec', db, 'psql', '-U', 'postgres', '-d', name, '-Atc', query);
  const files = docker(
    'inspect',
    '--format',
    '{{index .Config.Labels "com.docker.compose.project.config_files"}}',
    videos
  ).split(',');
  const { channel, key } = await registerCreator(page, baseURL);
  const file = fixture(info);
  const headers = {
    'x-ot-appscope': 'video-client',
    'x-ot-app-id': 'video-platform',
    'x-ot-session-mode': 'cookie',
  };
  let replica: string | undefined;
  docker('pause', worker);
  try {
    const { id, assetId } = await upload(page, channel.id, file, key);
    expect(id).toMatch(/^[a-f0-9-]{36}$/);
    await expect
      .poll(() =>
        sql(
          'ot_videos',
          `select "processingStatus" from video where id='${id}'`
        )
      )
      .toBe('processing');
    const submit = () =>
      page.request.post('/api/videos', {
        headers,
        data: {
          assetId,
          channelId: channel.id,
          title: 'Capacity ' + key,
          visibility: 'public',
        },
      });
    const results = await Promise.all([submit(), submit(), submit()]);
    expect(results.map((r) => r.status()).sort()).toEqual([201, 503, 503]);
    expect(
      sql(
        'ot_videos',
        "select count(*) from video where \"processingStatus\" in ('pending','processing')"
      )
    ).toBe('2');
    replica = docker(
      'compose',
      '-p',
      project,
      ...files.flatMap((f) => ['-f', f]),
      'run',
      '--rm',
      '--no-deps',
      '-d',
      'videos'
    );
    expect(replica).toMatch(/^[a-f0-9]{64}$/);
    const blocked = () =>
      Number(
        sql(
          'ot_videos',
          `select count(*) from pg_locks where locktype='advisory' and not granted and mode='ExclusiveLock' and database=(select oid from pg_database where datname=current_database())`
        )
      );
    await expect.poll(blocked, { timeout: 20000 }).toBe(2);
    docker('unpause', worker);
    await expect
      .poll(
        () =>
          sql(
            'ot_videos',
            `select count(*) from video where "channelId"='${channel.id}' and "processingStatus"='ready'`
          ),
        { timeout: 40000 }
      )
      .toBe('2');
    await expect.poll(blocked).toBe(0);
    await expect(page).toHaveURL(baseURL + '/watch/' + id, { timeout: 15000 });
    await play(page, id);
    const video = await (await page.request.get('/api/videos/' + id)).json();
    const manifest = await (
      await page.request.get('/api/asset/' + video.hlsManifestAssetId)
    ).text();
    const segments = manifest
      .split('\n')
      .filter((line) => line.startsWith('/api/asset/'));
    expect(segments.length).toBeGreaterThan(0);
    expect(
      sql(
        'ot_assets',
        `select count(*) from asset_entity where "audienceRestrictions"->0->>'videoId'='${id}'`
      )
    ).toBe(String(3 + segments.length));
    expect((await submit()).status()).toBe(201);
    await expect
      .poll(
        () =>
          sql(
            'ot_videos',
            `select count(*) from video where "channelId"='${channel.id}' and "processingStatus"='ready'`
          ),
        { timeout: 30000 }
      )
      .toBe('3');
  } finally {
    restoreStack(worker, replica);
  }
});

function restoreStack(worker: string, replica?: string) {
  try {
    if (docker('inspect', '--format', '{{.State.Paused}}', worker) === 'true')
      docker('unpause', worker);
  } finally {
    if (replica && /^[a-f0-9]{64}$/.test(replica))
      docker('stop', '-t', '3', replica);
  }
}
