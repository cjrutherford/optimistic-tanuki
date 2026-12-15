import { test, expect, type Page } from '@playwright/test';
import { registerCreator, fixture, upload, play } from '../journey/creator';
const headers = {
  'x-ot-appscope': 'video-client',
  'x-ot-app-id': 'video-platform',
  'x-ot-session-mode': 'cookie',
};
test('Signal House checks current visibility for every file and restricts mutations to its creator', async ({
  page,
  browser,
  baseURL,
}, info) => {
  const { channel, key } = await registerCreator(page, baseURL);
  const other = await browser.newPage({ baseURL });
  const anon = await browser.newPage({ baseURL });
  try {
    const second = await registerCreator(other, baseURL);
    const { id, assetId } = await upload(
      page,
      channel.id,
      fixture(info, 16),
      key,
      'private'
    );
    const path = '/api/videos/' + id;
    const asset = '/api/asset/';
    await expect(page).toHaveURL(baseURL + '/watch/' + id, { timeout: 60000 });
    await play(page, id);
    const schedule = '/api/videos/channels/' + channel.id + '/schedule';
    const scheduleVideo = () =>
      page.request.post(schedule, {
        headers,
        data: {
          videoId: id,
          channelId: channel.id,
          communityId: channel.communityId,
          blockType: 'prerecorded',
          title: 'Schedule ' + key,
          startsAt: new Date(Date.now() + 60000).toISOString(),
          endsAt: new Date(Date.now() + 120000).toISOString(),
        },
      });
    const ownerRead = async () => (await page.request.get(path)).json();
    const video = await ownerRead();
    expect(video.visibility).toBe('private');
    expect(video.sourceAssetId).toBeUndefined();
    expect(video.playbackAssetId).not.toBe(assetId);
    const manifest = asset + video.hlsManifestAssetId;
    const segments = (await (await page.request.get(manifest)).text())
      .trim()
      .split('\n')
      .filter((s) => s && !s.startsWith('#'));
    expect(segments.length).toBeGreaterThan(1);
    for (const line of segments)
      expect(line).toMatch(/^\/api\/asset\/[a-f0-9-]{36}$/);
    const files = [asset + video.thumbnailAssetId, manifest, ...segments];
    const clip = {
      id,
      channelId: channel.id,
      assetId,
      playbackAssetId: video.playbackAssetId,
      files,
      schedule,
    };
    async function checkAll(visibility: string) {
      await checkAccess(page, 'creator', visibility, clip);
      await checkAccess(other, 'other', visibility, clip);
      await checkAccess(anon, 'guest', visibility, clip);
    }
    await checkAll('private');
    expect((await scheduleVideo()).status()).toBe(404);
    const stolen = await other.request.post('/api/videos', {
      headers,
      data: {
        channelId: second.channel.id,
        assetId,
        title: 'Unauthorized',
        visibility: 'public',
      },
    });
    expect(stolen.status()).toBe(404);
    for (const [viewer, denied] of [
      [other, [404]],
      [anon, [401, 403]],
    ] as const) {
      expect(
        (await viewer.request.post(path + '/view', { headers })).status()
      ).toBe(404);

      expect(denied).toContain(
        (
          await viewer.request.put(path, {
            headers,
            data: { visibility: 'public' },
          })
        ).status()
      );
      expect(denied).toContain(
        (await viewer.request.delete(path, { headers })).status()
      );
      expect((await ownerRead()).visibility).toBe('private');
    }
    async function edit(visibility: string) {
      const result = await page.request.put(path, {
        headers,
        data: { visibility, title: 'Edited ' + key },
      });
      expect(result.status()).toBe(200);
      expect((await ownerRead()).title).toBe('Edited ' + key);
    }
    await edit('unlisted');
    await checkAll('unlisted');
    await anon.goto('/watch/' + id);
    await play(anon, id);
    await edit('public');
    expect((await scheduleVideo()).status()).toBe(201);
    await checkAll('public');
    await edit('private');
    await checkAll('private');
    expect((await page.request.delete(path, { headers })).status()).toBe(200);
    await checkAll('deleted');
  } finally {
    await other.close();
    await anon.close();
  }
});

async function checkAccess(
  viewer: Page,
  role: 'creator' | 'other' | 'guest',
  visibility: string,
  clip: {
    id: string;
    channelId: string;
    assetId: string;
    playbackAssetId: string;
    files: string[];
    schedule: string;
  }
) {
  const { id, channelId, assetId, playbackAssetId, files, schedule } = clip;
  const asset = '/api/asset/';
  const path = '/api/videos/' + id;
  const owner = role === 'creator';
  const visible =
    visibility !== 'deleted' && (owner || visibility !== 'private');
  const status = visible ? 200 : 404;
  const label = [role, visibility].join(' ');
  const read = async (url: string, expected: number, range = false) => {
    const res = await viewer.request.get(url, {
      headers: range ? { Range: 'bytes=0-99' } : {},
    });
    expect(res.status(), label + ' ' + url).toBe(expected);
    if (expected === 206) expect((await res.body()).length).toBe(100);
    return res;
  };
  const metadata = await read(path, status);
  if (visible) expect((await metadata.json()).visibility).toBe(visibility);
  await read(asset + assetId, owner && visible ? 200 : 404);
  await read(asset + playbackAssetId, visible ? 206 : 404, true);
  for (const file of files) await read(file, status);
  const blocks = await read(schedule, 200);
  expect((await blocks.text()).includes(id), label + ' schedule').toBe(
    visibility === 'public'
  );
  for (const url of [
    '/api/videos',
    '/api/videos/channel/' + channelId,
    '/api/videos/channels',
    '/api/videos/channels/' + channelId,
  ]) {
    const listing = await read(url, 200);
    const listed = url.includes('/channels')
      ? false
      : visibility === 'public' ||
        (owner && visible && url.includes('/channel/'));
    expect((await listing.text()).includes(id), label + ' ' + url).toBe(listed);
  }
}
