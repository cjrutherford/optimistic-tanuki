import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { appendFileSync } from 'node:fs';

function imagetools(...args) {
  return execFileSync('docker', ['buildx', 'imagetools', ...args], {
    timeout: 120000,
  });
}

export function promote(
  { app, reuse, digest },
  { REGISTRY = 'ghcr.io', IMAGE_NAME, IMAGE_TAG, GITHUB_REF_NAME },
  run = imagetools
) {
  if (
    !/^[a-z0-9_-]+$/.test(app) ||
    !/^sha-[a-f0-9]{7}$/.test(IMAGE_TAG) ||
    !/^[\w][\w.-]{0,127}$/.test(GITHUB_REF_NAME)
  )
    throw new Error('Invalid image reference');
  const repo = REGISTRY + '/' + IMAGE_NAME + '/optimistic_tanuki_' + app;
  const release = repo + ':' + IMAGE_TAG;
  const inspect = () =>
    'sha256:' +
    createHash('sha256').update(run('inspect', '--raw', release)).digest('hex');
  const expected = reuse ? digest : inspect();
  if (!/^sha256:[a-f0-9]{64}$/.test(expected))
    throw new Error('Invalid source digest for ' + app);
  const tags = [GITHUB_REF_NAME];
  if (reuse) tags.push(IMAGE_TAG);
  if (GITHUB_REF_NAME === 'main') tags.push('latest');
  run(
    'create',
    '--prefer-index=false',
    ...tags.flatMap((tag) => ['--tag', repo + ':' + tag]),
    repo + '@' + expected
  );
  if (reuse && inspect() !== expected)
    throw new Error('Retag digest mismatch for ' + app);
  return app + ' ' + (reuse ? 'reused' : 'built') + ' ' + expected;
}

if (import.meta.main) {
  for (const image of JSON.parse(process.env.IMAGES)) {
    const evidence = promote(image, process.env);
    console.log(evidence);
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, '- ' + evidence + '\n');
  }
}
