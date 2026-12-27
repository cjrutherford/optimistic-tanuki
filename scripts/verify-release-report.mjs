// Playwright exits successfully for declared skips and expected failures.
// Release journeys must pass on their first attempt in the selected project.
export function verifyReleaseReport(report, requiredFiles) {
  if (report.errors?.length) throw Error('Unexpected Playwright errors');
  const counts = {};
  function visit(s) {
    for (const spec of s.specs || []) {
      for (const t of spec.tests) {
        if (
          t.status !== 'expected' ||
          t.results.length !== 1 ||
          t.results[0].status !== 'passed'
        )
          throw Error(
            'Required case did not pass: ' +
              spec.file +
              ':' +
              spec.line +
              ' ' +
              spec.title +
              ' (' +
              (t.results[0]?.status ?? 'missing') +
              ')'
          );
        const key = spec.file.split('/').pop().replace('.spec.ts', '');
        counts[key] = (counts[key] || 0) + 1;
      }
    }
    for (const child of s.suites || []) visit(child);
  }
  visit(report);
  for (const [file, min] of Object.entries(requiredFiles))
    if (!(counts[file] >= min))
      throw Error('Missing required coverage for ' + file);
  return counts;
}
