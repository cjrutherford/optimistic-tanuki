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
        assert.ok(step.env.DOCKERHUB_USERNAME);
        assert.ok(step.env.DOCKERHUB_TOKEN);
        assert.ok(!step['continue-on-error']);
        assert.ok(
          job.steps.some(
            (cleanup) =>
              cleanup.if === 'always()' &&
              cleanup.run === 'docker logout docker.io'
          )
        );
      }
    }
  }
});
