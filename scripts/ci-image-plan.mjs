import { execFileSync } from 'node:child_process';
import { readFileSync, appendFileSync } from 'node:fs';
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
  // Styles, assets and configuration can be consumed through globs or
  // workspace paths that do not appear as TypeScript import edges.
  if (!graph || changed.some((file) => !/\.[cm]?tsx?$/.test(file))) return null;
  const nodes = Object.entries(graph.nodes);
  const affected = new Set();
  for (const file of changed) {
    const owners = nodes.filter(([, node]) => under(file, node.data.root));
    if (!owners.length) return null;
    for (const [name] of owners) affected.add(name);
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

async function priorDigest(app, tag) {
  const response = await fetch(
    'https://hub.docker.com/v2/repositories/' +
      process.env.IMAGE_NAME +
      '/optimistic_tanuki_' +
      app +
      '/tags/' +
      tag,
    { signal: AbortSignal.timeout(10000) }
  );
  if (response.status === 404) return null;
  if (!response.ok) throw new Error('Docker Hub returned ' + response.status);
  return (await response.json()).digest;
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
