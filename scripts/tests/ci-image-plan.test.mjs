import { validateDockerWorkflowMatrix } from '../lib/deployment-inventory-validation.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import yaml from 'js-yaml';
import { planImages } from '../ci-image-plan.mjs';
import { promote } from '../ci-promote-images.mjs';

const digest =
  'sha256:' + createHash('sha256').update('manifest').digest('hex');
const graph = {
  nodes: Object.fromEntries(
    ['one', 'two', 'shared', 'widget'].map((name) => [
      name,
      {
        data: {
          root: (['one', 'two'].includes(name) ? 'apps/' : 'libs/') + name,
        },
      },
    ])
  ),
  dependencies: {
    one: [{ source: 'one', target: 'widget' }],
    widget: [{ source: 'widget', target: 'shared' }],
    two: [],
  },
};
const plan = (files, options = {}) =>
  planImages({
    apps: ['two', 'one', 'two'],
    graph,
    base: '123456789',
    files,
    publish: true,
    readDockerfile: (app) =>
      'COPY apps/' +
      app +
      ' ./\nCOPY libs/ ./libs\nCOPY package.json pnpm-lock.yaml tsconfig*.json ./\nCOPY --from=builder /dist ./',
    lookup: async () => digest,
    ...options,
  });
const built = (result) =>
  result.changed_matrix.include.map((image) => image.app);
const published = (result) =>
  result.publish_matrix.include.flatMap((group) => JSON.parse(group.images));

test('direct and transitive changes select only their consumers', async () => {
  for (const file of [
    'libs/shared/index.ts',
    'libs/widget/test.ts',
    'apps/one/Dockerfile',
    'apps/one/file',
    'apps/one/Dockerfile.dockerignore',
  ]) {
    const result = await plan([file]);
    assert.deepEqual(built(result), ['one']);
    assert.deepEqual(published(result), [
      { app: 'one' },
      { app: 'two', reuse: true, digest },
    ]);
  }
});
test('component styles follow Nx consumers and explicit configuration references', async () => {
  const file = 'libs/shared/src/card.component.scss';
  const withStyles = structuredClone(graph);
  withStyles.nodes.two.data.targets = {
    build: { options: { styles: [file] } },
  };
  assert.deepEqual(built(await plan([file])), ['one']);
  assert.deepEqual(built(await plan([file], { graph: withStyles })), [
    'one',
    'two',
  ]);
  assert.deepEqual(built(await plan([file, 'libs/widget/_colors.scss'])), [
    'one',
    'two',
  ]);
  assert.deepEqual(built(await plan([file], { graph: null })), ['one', 'two']);
});

test('registered global styles select their targets and transitive consumers', async () => {
  const file = 'libs/shared/base.scss';
  const configured = structuredClone(graph);
  configured.dependencies.widget = [];
  configured.nodes.widget.data.targets = {
    build: { options: { styles: [{ input: file }] } },
  };
  assert.deepEqual(built(await plan([file], { graph: configured })), ['one']);
  assert.deepEqual(
    built(await plan(['libs/shared/_mixins.scss'], { graph: configured })),
    ['one', 'two']
  );
});
test('workspace manifest globs do not turn source edits into full rebuilds', async () => {
  const options = {
    readDockerfile: () =>
      'COPY --parents libs/*/package.json libs/*/*/package.json ./\nCOPY libs ./libs',
  };
  for (const file of [
    'libs/shared/package.json',
    'libs/domain/sub/package.json',
  ]) {
    assert.deepEqual(built(await plan([file], options)), ['one', 'two']);
  }
  assert.deepEqual(
    built(await plan(['libs/shared/card.component.css'], options)),
    ['one']
  );
  assert.deepEqual(built(await plan(['docs/notes.md'], options)), []);
});

test('workspace builders install from manifests before source and revision inputs', () => {
  for (const app of readdirSync('apps')) {
    const file = 'apps/' + app + '/Dockerfile';
    if (!existsSync(file)) continue;
    const text = readFileSync(file, 'utf8');
    // Revision metadata must not interrupt a continued install command.
    assert.doesNotMatch(text, /\\\s*\n\s*(?:ARG|ENV) GIT_SHA=/, app);
    const install = text.indexOf('pnpm install --frozen-lockfile');
    if (install < 0) continue;
    // Older Docker engines reject COPY --parents with their built-in parser.
    assert.match(
      text,
      /^# syntax=mirror\.gcr\.io\/docker\/dockerfile:1\.20@sha256:[a-f0-9]{64}\n/,
      app
    );
    const inputs = text.slice(text.lastIndexOf('FROM ', install), install);
    assert.match(
      inputs,
      /^COPY package.json pnpm-lock.yaml pnpm-workspace.yaml \.\/$/m,
      app
    );
    assert.match(
      inputs,
      /^COPY --parents libs\/\*\/package.json libs\/\*\/\*\/package.json /m,
      app
    );
    assert.doesNotMatch(inputs, /^(ARG |COPY (?:libs|apps|\. ))/m, app);
    if (text.includes('COPY . .'))
      assert.match(
        inputs,
        /apps\/\*\/package.json mobile\/\*\/package.json/,
        app
      );
  }
});

test('unknown library, unavailable graph, shared inputs and force-all rebuild safely', async () => {
  for (const file of [
    'libs/deleted/index.ts',
    'libs/shared/reset.scss',
    'pnpm-lock.yaml',
    'tsconfig.extra.json',
    '.dockerignore',
  ]) {
    assert.deepEqual(built(await plan([file])), ['one', 'two']);
  }
  assert.deepEqual(
    built(await plan(['libs/shared/index.ts'], { graph: null })),
    ['one', 'two']
  );
  assert.deepEqual(built(await plan([], { base: undefined })), ['one', 'two']);
});
test('no changes still publishes every image exactly once from the diff base', async () => {
  const tags = [];
  const result = await plan(['docs/foo'], {
    lookup: async (app, tag) => {
      tags.push(tag);
      return digest;
    },
  });
  assert.equal(result.changed_has_changes, false);
  assert.deepEqual(tags, ['sha-1234567', 'sha-1234567']);
  assert.equal(published(result).length, 2);
  assert.ok(published(result).every((image) => image.digest === digest));
});
test('missing or invalid baseline rebuilds only the missing image, PR never needs registry access', async () => {
  for (const value of [null, 'bad']) {
    assert.deepEqual(
      built(
        await plan([], {
          lookup: async (app) => (app === 'one' ? value : digest),
        })
      ),
      ['one']
    );
  }
  let calls = 0;
  const pr = await plan([], { publish: false, lookup: async () => calls++ });
  assert.equal(calls, 0);
  assert.equal(pr.changed_has_changes, false);
});
test('promotion pins source, preserves the original digest and rejects changed manifests', () => {
  const env = {
    IMAGE_NAME: 'org',
    IMAGE_TAG: 'sha-abcdef0',
    GITHUB_REF_NAME: 'main',
  };
  const image = { app: 'one', reuse: true, digest };
  const calls = [];
  promote(image, env, (...args) => {
    calls.push(args);
    return 'manifest';
  });
  const repo = 'ghcr.io/org/optimistic_tanuki_one';
  assert.deepEqual(calls, [
    [
      'create',
      '--prefer-index=false',
      '--tag',
      repo + ':main',
      '--tag',
      repo + ':sha-abcdef0',
      '--tag',
      repo + ':latest',
      repo + '@' + digest,
    ],
    ['inspect', '--raw', repo + ':sha-abcdef0'],
  ]);
  assert.throws(
    () => promote(image, env, () => 'different'),
    /digest mismatch/
  );
  assert.throws(
    () => promote({ ...image, digest: null }, env, () => ''),
    /Invalid source/
  );
});
test('fresh builds promote the current SHA without overwriting it or publishing latest on other branches', () => {
  const calls = [];
  promote(
    { app: 'one' },
    { IMAGE_NAME: 'org', IMAGE_TAG: 'sha-abcdef0', GITHUB_REF_NAME: 'develop' },
    (...args) => {
      calls.push(args);
      return 'manifest';
    }
  );
  assert.deepEqual(calls, [
    ['inspect', '--raw', 'ghcr.io/org/optimistic_tanuki_one:sha-abcdef0'],
    [
      'create',
      '--prefer-index=false',
      '--tag',
      'ghcr.io/org/optimistic_tanuki_one:develop',
      'ghcr.io/org/optimistic_tanuki_one@' + digest,
    ],
  ]);
});
test('workflow uses the changed matrix and only permits skipped checks for an empty plan', () => {
  const { plan, publish_images: publish } = yaml.load(
    readFileSync('.github/workflows/ci-cd.yml', 'utf8')
  ).jobs;
  assert.equal(
    plan.outputs.image_check_matrix,
    '${{ steps.matrix.outputs.changed_matrix }}'
  );
  assert.match(publish.if, /needs.quality.result == 'success'/);
  assert.match(
    publish.if,
    /needs.image_check.result == 'skipped' && needs.plan.outputs.changed_has_changes == 'false'/
  );
});

test('deployment inventory verifies both CI image planner outputs and rejects swapped wiring', () => {
  const workflow = yaml.load(
    readFileSync('.github/workflows/ci-cd.yml', 'utf8')
  );
  for (const job of ['image_check', 'publish_images']) {
    const validate = () =>
      validateDockerWorkflowMatrix(job, workflow, 'plan', job, ['one', 'two']);
    assert.deepEqual(validate(), []);
    const strategy = workflow.jobs[job].strategy;
    const original = strategy.matrix;
    strategy.matrix =
      workflow.jobs[
        job === 'image_check' ? 'publish_images' : 'image_check'
      ].strategy.matrix;
    assert.equal(validate().length, 1);
    strategy.matrix = original;
  }
  delete workflow.jobs.plan.outputs.publish_matrix;
  assert.equal(
    validateDockerWorkflowMatrix(
      'publish',
      workflow,
      'plan',
      'publish_images',
      []
    ).length,
    1
  );
});
