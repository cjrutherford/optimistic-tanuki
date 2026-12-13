import { AppController } from './app.controller';
import {
  SanctuarySyncService,
  validateSanctuarySnapshot,
} from './sanctuary-sync.service';

const snapshot = (savedAt = 10) => ({
  schema: 1 as const,
  savedAt,
  activeSlot: 0,
  sanctuary: [
    {
      speciesId: 'sproutling',
      name: 'Moss',
      birthTimestamp: 1700000000000,
      inventory: { meat: 3, energyBerries: 8, ancientRunes: 1 },
      tamerBondLevel: 4,
      stageMilestones: { claimed: ['stage-1'] },
      seasonRecords: { summer: { score: 2 } },
    },
  ],
  codex: { discoveredSpecies: ['sproutling'] },
  settings: { reduceMotion: false },
  driftfall: { pendingRewards: [] },
  sitterVisits: [{ startedAt: 1699999999000 }],
  boutique: null,
});

describe('sanctuary snapshot contract and revision service', () => {
  it('accepts complete serialized pet progress and validates root-level save fields', () => {
    expect(validateSanctuarySnapshot(snapshot())).toEqual(snapshot());
    expect(() =>
      validateSanctuarySnapshot({ ...snapshot(), codex: undefined })
    ).toThrow();
    expect(() =>
      validateSanctuarySnapshot({ ...snapshot(), sanctuary: [] })
    ).toThrow();
  });

  it('returns an empty revision-zero record and atomically writes with recovery rules', async () => {
    const repo = {
      query: jest
        .fn()
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([
          {
            accountId: 'account-a',
            revision: 1,
            snapshot: snapshot(),
            recovery: null,
            updatedAt: '2026-12-13T12:00:00Z',
          },
        ])
        .mockResolvedValueOnce([]),
    };
    const service = new SanctuarySyncService(repo as never);
    const actor = { userId: 'account-a' };
    expect(await service.snapshot(actor)).toEqual({
      accountId: 'account-a',
      revision: 0,
      updatedAt: null,
      snapshot: null,
      recovery: null,
    });
    expect(
      await service.snapshot(actor, { baseRevision: 0, snapshot: snapshot() })
    ).toMatchObject({ accountId: 'account-a', revision: 1 });
    expect(repo.query.mock.calls[1][0]).toContain(
      'ON CONFLICT ("accountId") DO UPDATE'
    );
    expect(repo.query.mock.calls[1][1]).toEqual([
      'account-a',
      0,
      JSON.stringify(snapshot()),
      false,
      false,
      null,
    ]);
    expect(
      await service.snapshot(actor, { baseRevision: 0, snapshot: snapshot() })
    ).toEqual({ conflict: true });
  });

  it('rejects forged owners and preserves validation errors over TCP', async () => {
    const repo = { query: jest.fn() };
    const controller = new AppController(
      new SanctuarySyncService(repo as never)
    );
    const write = { accountId: 'other', baseRevision: 0, snapshot: snapshot() };
    await expect(
      controller.snapshot({ actor: { userId: 'owner' }, write })
    ).rejects.toMatchObject({ error: { statusCode: 400 } });
    expect(repo.query).not.toHaveBeenCalled();
    expect(() =>
      validateSanctuarySnapshot({
        ...snapshot(),
        sanctuary: [{ speciesId: 'egg_solar', name: 'Empty' }],
      })
    ).toThrow();
  });

  it('rejects ambiguous recovery writes', async () => {
    const service = new SanctuarySyncService({ query: jest.fn() } as never);
    await expect(
      service.snapshot(
        { userId: 'account-a' },
        {
          baseRevision: 0,
          snapshot: snapshot(),
          preserveCurrent: true,
          recovery: snapshot(9),
        }
      )
    ).rejects.toThrow('mutually exclusive');
  });
});
