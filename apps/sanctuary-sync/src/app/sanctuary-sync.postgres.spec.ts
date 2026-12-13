import { randomUUID } from 'node:crypto';
import { DataSource } from 'typeorm';
import { SanctuarySyncAccount } from '../entities';
import { SanctuarySyncService } from './sanctuary-sync.service';

const url = process.env['SANCTUARY_SYNC_TEST_DATABASE_URL'];
(url ? it : it.skip)(
  'isolates accounts and compare-and-swaps sanctuary revisions in PostgreSQL',
  async () => {
    const db = await new DataSource({
      type: 'postgres',
      url,
      entities: [SanctuarySyncAccount],
    }).initialize();
    const repo = db.getRepository(SanctuarySyncAccount);
    const service = new SanctuarySyncService(repo);
    const actor = { userId: randomUUID() };
    const other = { userId: randomUUID() };
    const baseSnapshot = {
      schema: 1 as const,
      savedAt: 100,
      activeSlot: 0,
      sanctuary: [
        {
          speciesId: 'sproutling',
          name: 'Moss',
          birthTimestamp: 10,
          inventory: { meat: 2 },
        },
      ],
      codex: {},
      settings: {},
      driftfall: {},
      sitterVisits: [],
      boutique: null,
    };
    try {
      expect(await service.snapshot(actor)).toMatchObject({
        revision: 0,
        snapshot: null,
        recovery: null,
      });
      const first = await service.snapshot(actor, {
        baseRevision: 0,
        snapshot: baseSnapshot,
      });
      expect(first).toMatchObject({ revision: 1, snapshot: baseSnapshot });
      const secondSnapshot = { ...baseSnapshot, savedAt: 200 };
      const second = await service.snapshot(actor, {
        baseRevision: 1,
        snapshot: secondSnapshot,
        preserveCurrent: true,
      });
      expect(second).toMatchObject({
        revision: 2,
        snapshot: secondSnapshot,
        recovery: baseSnapshot,
      });
      const chosenLocal = { ...baseSnapshot, savedAt: 150 };
      const third = await service.snapshot(actor, {
        baseRevision: 2,
        snapshot: baseSnapshot,
        recovery: chosenLocal,
      });
      expect(third).toMatchObject({ revision: 3, recovery: chosenLocal });
      const races = await Promise.all([
        service.snapshot(actor, {
          baseRevision: 3,
          snapshot: { ...baseSnapshot, savedAt: 301 },
        }),
        service.snapshot(actor, {
          baseRevision: 3,
          snapshot: { ...baseSnapshot, savedAt: 302 },
        }),
      ]);
      expect(
        races.filter((result) => 'conflict' in result && result.conflict)
      ).toHaveLength(1);
      expect(races.filter((result) => 'revision' in result)).toHaveLength(1);
      expect(await service.snapshot(other)).toMatchObject({
        revision: 0,
        snapshot: null,
        recovery: null,
      });
    } finally {
      await repo.delete([
        { accountId: actor.userId },
        { accountId: other.userId },
      ]);
      await db.destroy();
    }
  }
);
