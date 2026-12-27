import test from 'node:test';
import assert from 'node:assert/strict';
import { verifyReleaseReport } from '../verify-release-report.mjs';

function report(...statuses) {
  const results = statuses.map((status) => ({ status }));
  const tests = [{ status: 'expected', results }];
  const specs = [
    { file: 'src/example.spec.ts', title: 'journey', line: 1, tests },
  ];
  return { suites: [{ suites: [{ specs }] }] };
}

test('required journeys must be present and pass on their first attempt', () => {
  const required = { example: 1 };
  assert.deepEqual(verifyReleaseReport(report('passed'), required), required);
  for (const missing of [
    { suites: [] },
    report(),
    report('skipped'),
    report('failed'),
    report('failed', 'passed'),
    { ...report('passed'), errors: [{}] },
  ])
    assert.throws(() => verifyReleaseReport(missing, required));
  assert.throws(() => verifyReleaseReport(report('passed'), { example: 2 }));
});
