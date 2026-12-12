import { randomUUID } from 'node:crypto';
import { DataSource } from 'typeorm';
import {
  StatocystAccount,
  StatocystDevice,
  StatocystLibrary,
} from '../entities';
import { AccountService } from './services/account.service';

const url = process.env['STATOCYST_PLAYLIST_TEST_DATABASE_URL'];
(url ? it : it.skip)(
  'isolates accounts and atomically rejects stale playlist revisions in PostgreSQL',
  async () => {
    const db = await new DataSource({
      type: 'postgres',
      url,
      entities: [StatocystAccount, StatocystLibrary, StatocystDevice],
    }).initialize();
    const repo = db.getRepository(StatocystAccount);
    const service = new AccountService(repo);
    const a = { userId: randomUUID(), email: 'a@example.test' };
    const b = { userId: randomUUID(), email: 'b@example.test' };
    try {
      const initial = { revision: 0, playlists: [] };
      expect(await service.playlists(a)).toEqual(initial);
      const playlist = {
        id: 'pl_a',
        name: 'Mix',
        createdAt: 123,
        trackIds: ['.i0000000000000001.', '.i0000000000000002.'],
      };
      const write = { revision: 0, playlists: [playlist] };
      await expect(
        service.playlists(a, { revision: 0, playlists: [playlist, playlist] })
      ).rejects.toThrow();
      const results = await Promise.all([
        service.playlists(a, write),
        service.playlists(a, write),
      ]);
      expect(results).toEqual(
        expect.arrayContaining([{ revision: 1 }, { conflict: true }])
      );
      expect(await service.playlists(a)).toEqual({ ...write, revision: 1 });
      expect(await service.playlists(b)).toEqual(initial);
      expect(
        await service.playlists(a, { revision: 1, playlists: [] })
      ).toEqual({ revision: 2 });
      expect(await service.playlists(a)).toEqual({
        revision: 2,
        playlists: [],
      });
    } finally {
      await repo.delete([{ userId: a.userId }, { userId: b.userId }]);
      await db.destroy();
    }
  }
);
