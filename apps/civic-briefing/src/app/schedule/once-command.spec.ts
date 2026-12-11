import { classifyOnceCommand } from './once-command';

describe('classifyOnceCommand', () => {
  const towns = ['adelphi-ga', 'adel-ga'];

  it('fails mixed one-shot work when any town action fails', () => {
    expect(
      classifyOnceCommand(towns, towns, [
        { town: 'adelphi-ga', action: 'daily succeeded' },
        { town: 'adel-ga', action: 'deferred: publication lock busy' },
      ])
    ).toStrictEqual({ unknownTowns: [], exitCode: 1 });
  });

  it('preserves successful and partial-success outcomes', () => {
    expect(
      classifyOnceCommand(towns, towns, [
        { town: 'adelphi-ga', action: 'daily succeeded' },
        { town: 'adel-ga', action: 'daily partial_success' },
      ])
    ).toStrictEqual({ unknownTowns: [], exitCode: 0 });
  });

  it('reports unknown requested towns even when no work is returned', () => {
    expect(classifyOnceCommand(['missing-town'], towns, [])).toStrictEqual({
      unknownTowns: ['missing-town'],
      exitCode: 1,
    });
  });

  it.each([
    'blocked: missing evidence',
    'skipped-overlap',
    'sourcing failed',
    'sourcing incomplete: request budget exhausted',
    'backfill stopped at 2026-01-01',
  ])('returns a failing exit code for %s', (action) => {
    expect(
      classifyOnceCommand(towns, towns, [{ town: 'adel-ga', action }]).exitCode
    ).toBe(1);
  });
});
