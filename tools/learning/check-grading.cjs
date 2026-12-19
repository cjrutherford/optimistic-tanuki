// Run from the workspace root. Only trusted course fixtures enter this container.
process.env.TS_NODE_PROJECT = 'apps/learning-service/tsconfig.app.json';
require('ts-node/register/transpile-only');
require('tsconfig-paths/register');
const { tutorialExercises } = require('@optimistic-tanuki/learning-domain');
const solutions = require('./reference-solutions.json');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');

assert.deepEqual(
  Object.keys(solutions).sort(),
  tutorialExercises.map((e) => e.id).sort()
);
const selected = process.argv.slice(2);
const exercises = tutorialExercises.filter(
  (e) =>
    !selected.length ||
    selected.includes(e.id) ||
    selected.includes(e.languageId)
);
assert(exercises.length, 'No matching exercises');
// Also probe compiling mistakes. Each keeps the public example plausible
// while breaking a requirement the server checks independently.
const mutations = {
  'typescript-angular-component-class': [
    'standalone??false',
    'standalone??true',
  ],
  'cpp-testing-01': ['return a*b;', 'return a<0 && b<0 ? 0 : a*b;'],
  'rust-testing-01': ['c*1.8+32.0', 'if c == 37.5 { 0.0 } else { c*1.8+32.0 }'],
  'go-w-02': ['WriteHeader(201)', 'WriteHeader(200)'],
};
const cases = exercises.flatMap(
  ({
    id,
    languageId,
    verifier,
    expectedOutput,
    supportingFiles,
    starterCode,
  }) => {
    const request = {
      id,
      languageId,
      verifier,
      expectedOutput,
      supportingFiles,
    };
    assert.notEqual(solutions[id].trim(), starterCode.trim(), id);
    const pair = [
      { ...request, code: solutions[id], shouldPass: true },
      { ...request, code: starterCode, shouldPass: false },
    ];
    if (mutations[id]) {
      const [from, to] = mutations[id];
      const code = solutions[id].replace(from, to);
      assert.notEqual(code, solutions[id], id);
      pair.push({ ...request, code, shouldPass: false, mutation: true });
    }
    return pair;
  }
);
const runner = `
import './server.mjs';
import {createInterface} from 'node:readline';
let failures = 0;
for await(const line of createInterface({input:process.stdin})){
  const {id,shouldPass,mutation,...request}=JSON.parse(line);
  const response=await fetch('http://127.0.0.1:3025/runs',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(request)});
  const result=await response.json();
  const failedAssertion = result.testResults?.some(t=>!t.passed && !/compil|build|timeout/i.test(t.name));
  if((mutation && !failedAssertion) || !response.ok || result.timedOut || result.testsPassed!==shouldPass || (shouldPass && !result.success)){
    console.error(id,shouldPass?'reference':mutation?'mutation':'starter',JSON.stringify(result).slice(0,500));
    failures++;
  }
}
process.exit(failures?1:0);
`;
const base = process.cwd() + '/apps/learning-runner';
const result = spawnSync(
  'docker',
  [
    'run',
    '--rm',
    '-i',
    '--network',
    'none',
    '--read-only',
    '--pids-limit=32',
    '--memory=256m',
    '--cap-drop',
    'ALL',
    '--security-opt=no-new-privileges',
    '--tmpfs',
    '/tmp:size=16m,noexec,nosuid',
    '--tmpfs',
    '/scratch:size=192m,exec,nosuid,nodev,mode=1777',
    '-v',
    base + '/server.mjs:/app/server.mjs:ro',
    '-v',
    base + '/lib:/app/lib:ro',
    '--entrypoint',
    'node',
    process.env.LEARNING_RUNNER_IMAGE ||
      'ghcr.io/cjrutherford/optimistic_tanuki_learning-runner:latest',
    '--input-type=module',
    '-e',
    runner,
  ],
  {
    stdio: ['pipe', 'inherit', 'inherit'],
    input: cases.map((c) => JSON.stringify(c)).join('\n') + '\n',
  }
);
if (result.error) throw result.error;
assert.equal(result.status, 0, 'Runner failed or returned an unexpected grade');
console.log(
  exercises.length + ' reference solutions accepted and starters rejected.'
);
