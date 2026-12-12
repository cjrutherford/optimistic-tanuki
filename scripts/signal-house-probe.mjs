#!/usr/bin/env node
// Supply a public synthetic canary UUID. Compare stdout with a known-good baseline.
import { createHash } from 'node:crypto';
const [origin, id] = process.argv.slice(2);
const uuid =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
if (!uuid.test(id) || !/^https?:$/.test(new URL(origin).protocol))
  throw new Error('Expected HTTP origin and public video UUID');
const base = new URL(origin).origin;
const read = async (path, headers = {}) => {
  const response = await fetch(base + path, {
    headers,
    redirect: 'error',
    signal: AbortSignal.timeout(15000),
  });
  if (response.status !== (headers.Range ? 206 : 200))
    throw new Error('Unexpected HTTP ' + response.status);
  return response;
};
const asset = (id) => {
  if (!uuid.test(id)) throw new Error('Missing media ID');
  return '/api/asset/' + id;
};
const proof = [];
async function hash(path) {
  const response = await read(path);
  const digest = createHash('sha256');
  let bytes = 0;
  for await (const chunk of response.body) {
    bytes += chunk.length;
    if (bytes > 25 * 1024 * 1024) throw new Error('Media over limit');
    digest.update(chunk);
  }
  if (!bytes) throw new Error('Empty media');
  proof.push({ bytes, sha256: digest.digest('hex') });
}
try {
  await (await read('/watch/' + id)).body.cancel();
  const video = await (await read('/api/videos/' + id)).json();
  if (
    video.id !== id ||
    video.visibility !== 'public' ||
    video.processingStatus !== 'ready'
  )
    throw new Error('Canary unavailable');
  const mp4 = asset(video.playbackAssetId);
  const range = await read(mp4, { Range: 'bytes=0-99' });
  if ((await range.arrayBuffer()).byteLength !== 100)
    throw new Error('Range read failed');
  await hash(mp4);
  await hash(asset(video.thumbnailAssetId));
  const manifest = await (await read(asset(video.hlsManifestAssetId))).text();
  if (!manifest.startsWith('#EXTM3U')) throw new Error('Invalid playlist');
  proof.push({
    bytes: Buffer.byteLength(manifest),
    sha256: createHash('sha256').update(manifest).digest('hex'),
  });
  const segments = manifest
    .trim()
    .split(/\r?\n/)
    .filter((line) => line && !line.startsWith('#'));
  if (!segments.length || segments.length > 128)
    throw new Error('Unexpected segment count');
  for (const path of segments) {
    if (!path.startsWith('/api/asset/') || !uuid.test(path.slice(11)))
      throw new Error('Invalid segment URL');
    await hash(path);
  }
  console.log(JSON.stringify({ segments: segments.length, proof }));
} catch (error) {
  console.error('Signal House probe failed', error.message);
  process.exitCode = 1;
}
