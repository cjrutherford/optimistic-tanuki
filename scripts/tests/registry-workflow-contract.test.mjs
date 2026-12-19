import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import yaml from 'js-yaml';

const workflow = yaml.load(
  readFileSync(
    new URL('../../.github/workflows/ci-cd.yml', import.meta.url),
    'utf8'
  )
);

test('registry jobs limit fanout while preserving failure and downstream gates', () => {
  const {
    image_check: check,
    publish_images: publish,
    microservices_e2e: e2e,
  } = workflow.jobs;
  for (const job of [check, publish]) {
    assert.equal(job.strategy['max-parallel'], 2);
    assert.equal(job.strategy['fail-fast'], false);
    assert.ok(job.strategy.matrix);
    assert.ok(!job['continue-on-error']);
  }
  const build = check.steps.find((step) =>
    step.uses?.startsWith('docker/build-push-action@')
  );
  assert.ok(build && !build['continue-on-error']);
  assert.match(
    check.steps.find((step) =>
      step.uses?.startsWith('docker/setup-buildx-action@')
    ).with['buildkitd-config-inline'],
    /max-parallelism\s*=\s*2/
  );
  assert.match(publish.if, /needs\.image_check\.result == 'success'/);
  assert.match(e2e.if, /needs\.image_check\.result == 'success'/);
});

test('BuildKit bootstrap and bounded login cover every registry job', () => {
  for (const job of Object.values(workflow.jobs)) {
    for (const step of job.steps ?? []) {
      if (step.uses?.startsWith('docker/setup-buildx-action@')) {
        assert.equal(
          step.with['driver-opts'],
          'image=mirror.gcr.io/moby/buildkit:buildx-stable-1'
        );
      }
      assert.ok(!step.uses?.startsWith('docker/login-action@'));
      if (step.run === 'bash scripts/ci-docker-login.sh') {
        assert.equal(step['timeout-minutes'], 6);
        assert.equal(step.env.REGISTRY_HOST, '${{ env.REGISTRY }}');
        assert.equal(step.env.REGISTRY_USERNAME, '${{ github.actor }}');
        assert.equal(step.env.REGISTRY_TOKEN, '${{ secrets.GITHUB_TOKEN }}');
        assert.ok(!step['continue-on-error']);
        assert.ok(
          job.steps.some(
            (cleanup) =>
              cleanup.if === 'always()' &&
              cleanup.run === 'docker logout ghcr.io'
          )
        );
      }
    }
  }
});

test('images are published to GHCR with the repository link and no Docker Hub credentials', () => {
  assert.equal(workflow.env.REGISTRY, 'ghcr.io');
  assert.equal(workflow.env.IMAGE_NAME, 'cjrutherford');
  assert.equal(workflow.permissions.packages, 'write');
  const build = workflow.jobs.image_check.steps.find((step) =>
    step.uses?.startsWith('docker/build-push-action@')
  );
  assert.equal(
    build.with.tags,
    '${{ env.REGISTRY }}/${{ env.IMAGE_NAME }}/optimistic_tanuki_${{ matrix.app }}:${{ needs.plan.outputs.image_tag }}'
  );
  assert.match(
    build.with.labels,
    /org\.opencontainers\.image\.source=https:\/\/github\.com\/cjrutherford\/optimistic-tanuki/
  );
  assert.match(build.with['cache-from'], /^type=gha,scope=/);
  const text = readFileSync(
    new URL('../../.github/workflows/ci-cd.yml', import.meta.url),
    'utf8'
  );
  assert.ok(!/DOCKERHUB_/.test(text));
  assert.ok(!/docker logout docker\.io/.test(text));
});

test('forks and Dependabot never get push flags', () => {
  const flags = workflow.jobs.plan.steps.find((step) => step.id === 'flags');
  assert.equal(
    flags.env.PR_HEAD_REPO,
    '${{ github.event.pull_request.head.repo.full_name }}'
  );
  assert.match(flags.run, /"\$PR_HEAD_REPO" != "\$THIS_REPO"/);
  assert.match(flags.run, /dependabot\[bot\]/);
  assert.match(
    flags.run,
    /\[ "\$PUBLISH_IMAGES" != "true" \] && \[ "\$RUN_E2E" = "true" \] && \[ "\$CAN_PUSH" = "true" \]/
  );
  const build = workflow.jobs.image_check.steps.find((step) =>
    step.uses?.startsWith('docker/build-push-action@')
  );
  assert.match(
    build.with.push,
    /publish_images == 'true' \|\| .*push_e2e_images == 'true'/
  );
});
