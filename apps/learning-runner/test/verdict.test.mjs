import test from 'node:test';
import assert from 'node:assert/strict';
import { verdict } from '../lib/run-plan.mjs';

test('line-oriented output has the same whitespace rules for patterns and literals', () => {
  const run = { success: true, output: '25\n' };
  assert.equal(verdict(run, '25', '^25$'), true);
  assert.equal(verdict(run, '25', '^26$'), false);
  assert.equal(verdict({ ...run, success: false }, '25', '^25$'), false);
  assert.equal(verdict({ ...run, output: '25\nextra' }, '25', '^25$'), false);
});
