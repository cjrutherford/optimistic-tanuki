import { randomUUID } from 'node:crypto';
import { DataSource } from 'typeorm';
import {
  StatocystAccount,
  StatocystDevice,
  StatocystLibrary,
} from '../entities';
import { InitStatocyst1796578922125 } from '../migrations/1796578922125-InitStatocyst';
import { AccountPlaylists1797090677634 } from '../migrations/1797090677634-AccountPlaylists';
import { MusicState1798750000000 } from '../migrations/1798750000000-MusicState';
import { AccountService } from './services/account.service';
import { mergeMusic } from './services/music-sync';

const song = { ref: '.i0123456789abcdef.', at: 5, value: 1 };
it('retains removals, hides unrequested channels and rejects arbitrary metadata', () => {
  const removed = { ...song, at: 6, value: 0 };
  expect(
    mergeMusic({ favorites: [removed], resume: [song] }, { favorites: [song] })
      .response
  ).toEqual({ favorites: [removed] });
  expect(() =>
    mergeMusic({}, { history: [{ ...song, ref: '/file.mp3' }] })
  ).toThrow();
});

const url = process.env['STATOCYST_MUSIC_TEST_DATABASE_URL'];
(url ? it : it.skip)(
  'migrates and merges concurrent updates only for the authenticated account',
  async () => {
    const db = await new DataSource({
      type: 'postgres',
      url,
      entities: [StatocystAccount, StatocystDevice, StatocystLibrary],
      migrations: [
        InitStatocyst1796578922125,
        AccountPlaylists1797090677634,
        MusicState1798750000000,
      ],
      migrationsRun: true,
    }).initialize();
    const repo = db.getRepository(StatocystAccount);
    const service = new AccountService(repo);
    const a = { userId: randomUUID(), email: 'a@example.test' };
    const b = { userId: randomUUID(), email: 'b@example.test' };
    try {
      await service.ensure(a);
      await Promise.all([
        service.syncMusic(a, { favorites: [song] }),
        service.syncMusic(a, { stations: [song] }),
      ]);
      expect(
        await service.syncMusic(a, { favorites: [], stations: [] })
      ).toEqual({ favorites: [song], stations: [song] });
      expect(await service.syncMusic(b, { stations: [] })).toEqual({
        stations: [],
      });
    } finally {
      await repo.delete([{ userId: a.userId }, { userId: b.userId }]);
      await db.destroy();
    }
  }
);
