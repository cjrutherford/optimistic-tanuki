import { execFileSync } from 'node:child_process';
import { readFileSync, appendFileSync } from 'node:fs';
import { matchesGlob } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import yaml from 'js-yaml';
import { resolveDockerBuildMatrix } from './lib/docker-build-matrix.mjs';
import { parseDockerfileCopySources } from './lib/docker-service-planner.mjs';

const workflow = '.github/workflows/ci-cd.yml';
const git = (...args) =>
  execFileSync('git', args, { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 });
const under = (file, root) => file === root || file.startsWith(root + '/');

export function diffInputs(baseRef, head) {
  if (!baseRef) return {};
  try {
    const base = git(
      'rev-parse',
      '--verify',
      '--end-of-options',
      baseRef + '^{commit}'
    ).trim();
    git('merge-base', '--is-ancestor', base, head);
    const files = git(
      'diff',
      '--no-renames',
      '--name-only',
      '-z',
      base,
      head,
      '--'
    )
      .split('\0')
      .filter(Boolean);
    if (files.includes(workflow)) {
      const recipe = (ref) =>
        yaml.load(git('show', ref + ':' + workflow)).jobs.image_check.steps;
      if (!isDeepStrictEqual(recipe(base), recipe(head))) return {};
    }
    return { base, files };
  } catch {
    console.warn(
      'No reliable ancestor or build recipe. Rebuilding all images.'
    );
    return {};
  }
}

// Most builders COPY all libs before Nx bundles just the consuming projects.
export function consumers(graph, files) {
  const changed = files.filter((file) => under(file, 'libs'));
  if (!changed.length) return new Set();
  if (!graph) return null;
  const nodes = Object.entries(graph.nodes);
  const affected = new Set();
  for (const file of changed) {
    const owners = nodes.filter(([, node]) => under(file, node.data.root));
    if (!owners.length) return null;
    for (const [name] of owners) affected.add(name);
    if (/\.[cm]?tsx?$/.test(file)) continue;

    // Angular component styles travel with their owning library. Also follow
    // global entry points declared by path in build or Storybook targets.
    // Partials and unregistered styles may be loaded by Sass outside Nx.
    if (!/\.(?:css|scss|sass|less)$/.test(file) || /\/_/.test(file))
      return null;
    let registered = false;
    for (const [name, node] of nodes) {
      if (
        JSON.stringify(node.data.targets ?? {}).includes(JSON.stringify(file))
      ) {
        registered = true;
        affected.add(name);
      }
    }
    if (!registered && !/\.component\.[^.]+$/.test(file)) return null;
  }
  const reverse = new Map();
  for (const edges of Object.values(graph.dependencies)) {
    for (const { source, target } of edges) {
      if (!reverse.has(target)) reverse.set(target, []);
      reverse.get(target).push(source);
    }
  }
  for (const project of affected) {
    for (const parent of reverse.get(project) ?? []) affected.add(parent);
  }
  return affected;
}

export function needsBuild(app, dockerfile, files, graph, affected) {
  const path = 'apps/' + app + '/Dockerfile';
  if (
    files.some((file) =>
      [path, path + '.dockerignore', '.dockerignore'].includes(file)
    )
  )
    return true;
  if (/^\s*ADD\s|--mount=type=bind/im.test(dockerfile)) return true;
  return parseDockerfileCopySources(dockerfile).some((source) => {
    const root = source.replace(/^\.\//, '').replace(/\/$/, '');
    if (root === 'tsconfig*.json')
      return files.some((file) => /^tsconfig[^/]*\.json$/.test(file));
    if (
      [
        'libs/*/package.json',
        'libs/*/*/package.json',
        'apps/*/package.json',
        'mobile/*/package.json',
      ].includes(root)
    )
      return files.some((file) => matchesGlob(file, root));
    if (!root || root === '.' || /[?*$\[]/.test(root)) return files.length > 0;
    if (!files.some((file) => under(file, root))) return false;
    if (
      root !== 'libs' ||
      !affected ||
      graph?.nodes[app]?.data.root !== 'apps/' + app
    )
      return true;
    // Storybook also discovers stories by glob outside the import graph.
    return app === 'ui-playground' || affected.has(app);
  });
}

// Looks up the digest a previous SHA tag points at on GHCR so unchanged images
// can be reused. A missing, private-and-unauthorised or unreachable tag throws
// or returns null, and the caller rebuilds that image instead, so the first run
// after the migration (nothing on GHCR yet) simply builds everything.
async function priorDigest(app, tag) {
  const host = process.env.REGISTRY || 'ghcr.io';
  const repository = process.env.IMAGE_NAME + '/optimistic_tanuki_' + app;
  const signal = AbortSignal.timeout(10000);
  const credentials =
    process.env.GITHUB_TOKEN &&
    Buffer.from(
      (process.env.GITHUB_ACTOR || 'github-actions') +
        ':' +
        process.env.GITHUB_TOKEN
    ).toString('base64');
  const tokenResponse = await fetch(
    'https://' +
      host +
      '/token?service=' +
      host +
      '&scope=repository:' +
      repository +
      ':pull',
    {
      headers: credentials ? { Authorization: 'Basic ' + credentials } : {},
      signal,
    }
  );
  if (!tokenResponse.ok)
    throw new Error(host + ' token request returned ' + tokenResponse.status);
  const { token } = await tokenResponse.json();
  const response = await fetch(
    'https://' + host + '/v2/' + repository + '/manifests/' + tag,
    {
      method: 'HEAD',
      headers: {
        Authorization: 'Bearer ' + token,
        Accept: [
          'application/vnd.oci.image.index.v1+json',
          'application/vnd.oci.image.manifest.v1+json',
          'application/vnd.docker.distribution.manifest.list.v2+json',
          'application/vnd.docker.distribution.manifest.v2+json',
        ].join(', '),
      },
      signal,
    }
  );
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(host + ' returned ' + response.status);
  return response.headers.get('docker-content-digest');
}

export async function planImages({
  apps,
  base,
  files,
  graph,
  publish,
  readDockerfile,
  lookup = priorDigest,
}) {
  const affected = files && consumers(graph, files);
  const previous = base && 'sha-' + base.slice(0, 7);
  const images = resolveDockerBuildMatrix({ buildApps: apps }).include;
  if (!images.length) throw new Error('Empty Docker inventory');
  const queue = images.values();
  async function planNext() {
    for (const image of queue) {
      const { app } = image;
      if (
        !base ||
        !files ||
        needsBuild(app, readDockerfile(app), files, graph, affected)
      )
        continue;
      if (publish) {
        try {
          const digest = await lookup(app, previous);
          if (!/^sha256:[a-f0-9]{64}$/.test(digest)) continue;
          image.digest = digest;
        } catch (error) {
          console.warn('Rebuilding ' + app + ': ' + error.message);
          continue;
        }
      }
      image.reuse = true;
    }
  }
  await Promise.all([planNext(), planNext(), planNext()]);
  const changed = images.filter((image) => !image.reuse);
  const include = [0, 1]
    .map((batch) => ({
      batch: batch + 1,
      images: JSON.stringify(images.filter((_, i) => i % 2 === batch)),
    }))
    .filter((group) => group.images !== '[]');
  return {
    changed_matrix: { include: changed },
    changed_has_changes: changed.length > 0,
    publish_matrix: { include },
  };
}

if (import.meta.main) {
  const env = process.env;
  const { buildApps } = JSON.parse(
    readFileSync('tmp/docker-workflow/full.plan.json', 'utf8')
  );
  const ref =
    env.GITHUB_EVENT_NAME === 'workflow_dispatch'
      ? env.BASE_REF || 'HEAD^'
      : env.NX_BASE;
  const diff = env.FORCE_ALL === 'true' ? {} : diffInputs(ref, env.GITHUB_SHA);
  let graph;
  if (diff.files?.some((file) => under(file, 'libs'))) {
    try {
      const { createProjectGraphAsync } = await import('@nx/devkit');
      graph = await createProjectGraphAsync();
    } catch {
      console.warn(
        'Nx graph unavailable. Rebuilding every image copying libraries.'
      );
    }
  }
  const result = await planImages({
    apps: buildApps,
    ...diff,
    graph,
    publish: env.PUBLISH === 'true',
    readDockerfile: (app) =>
      readFileSync('apps/' + app + '/Dockerfile', 'utf8'),
  });
  for (const [key, value] of Object.entries(result))
    appendFileSync(env.GITHUB_OUTPUT, key + '=' + JSON.stringify(value) + '\n');
  const built = result.changed_matrix.include.map(({ app }) => app);
  const summary =
    'Docker base ' +
    (diff.base || 'full rebuild') +
    '. Building ' +
    built.length +
    ' of ' +
    new Set(buildApps).size +
    ' images. ' +
    built.join(', ');
  console.log(summary);
  appendFileSync(env.GITHUB_STEP_SUMMARY, summary + '\n');
}
