import { randomUUID } from 'node:crypto';
import { DataSource } from 'typeorm';
import {
  StatocystAccount,
  StatocystLibrary,
  StatocystDevice,
} from '../entities';
import { AccountService } from './services/account.service';
import { LibraryService } from './services/library.service';
import { DeviceService } from './services/device.service';
import { AppController } from './app.controller';

const url = process.env['STATOCYST_PLAYLIST_TEST_DATABASE_URL'];
(url ? it : it.skip)(
  'orders cross-library deltas and enforces device revocation in PostgreSQL',
  async () => {
    const db = await new DataSource({
      type: 'postgres',
      url,
      entities: [StatocystAccount, StatocystLibrary, StatocystDevice],
    }).initialize();
    const accounts = db.getRepository(StatocystAccount);
    const devices = db.getRepository(StatocystDevice);
    const libraries = db.getRepository(StatocystLibrary);
    const app = new AppController(
      new AccountService(accounts),
      new DeviceService(devices),
      new LibraryService(libraries),
      null as never
    );
    const actor = { userId: randomUUID(), email: 'trial@example.test' };
    const a = { actor, deviceKey: 'phone' },
      b = { actor, deviceKey: 'desktop' };
    try {
      const { account } = await app.session(a);
      const register = ({ deviceKey }: typeof a) =>
        app.registerDevice({
          actor,
          device: {
            deviceKey,
            name: deviceKey,
            platform: 'android',
            appVersion: 'trial',
          },
        });
      const phone = await register(a);
      await register(b);
      expect(await app.listDevices({ actor })).toHaveLength(2);
      const put = (device: typeof a, serverId: string, baseVersion = 0) =>
        app.upsertLibrary({
          ...device,
          serverId,
          library: {
            name: serverId,
            kind: 'jellyfin',
            urls: [{ url: 'https://media.example.test', type: 'public' }],
            baseVersion,
          },
        });
      await put(a, 'home');
      // Simulate clock rollback. The next write must advance even on another server.
      await libraries.update(
        { accountId: account.id, serverId: 'home' },
        { updatedAt: new Date('2099-01-01T00:00:00.000Z') }
      );
      const initial = await app.listLibraries(b);
      await Promise.all([put(b, 'work'), put(a, 'travel')]);
      const delta = await app.listLibraries({ ...a, since: initial.cursor! });
      expect(delta.items.map((x) => x.serverId).sort()).toEqual([
        'travel',
        'work',
      ]);
      expect(new Set(delta.items.map((x) => x.updatedAt)).size).toBe(2);
      const race = await Promise.allSettled([
        put(a, 'home', 1),
        put(b, 'home', 1),
      ]);
      expect(race.filter((x) => x.status === 'fulfilled')).toHaveLength(1);
      const deleted = await app.deleteLibrary({
        ...a,
        serverId: 'home',
        baseVersion: 2,
      });
      const changes = await app.listLibraries({ ...b, since: delta.cursor! });
      expect(changes.items).toEqual([deleted]);
      expect(deleted.deletedAt).toBeTruthy();
      await expect(put(b, 'home', 1)).rejects.toThrow();
      await app.revokeDevice({ actor, deviceId: phone.id });
      await expect(app.listLibraries(a)).rejects.toThrow(/revoked/i);
      await expect(put(a, 'other')).rejects.toThrow(/revoked/i);
      await expect(register(a)).rejects.toThrow(/revoked/i);
      expect((await app.listLibraries(b)).items).toHaveLength(3);
      await accounts.delete({ userId: actor.userId });
      expect(await devices.countBy({ accountId: account.id })).toBe(0);
      expect(await libraries.countBy({ accountId: account.id })).toBe(0);
    } finally {
      await accounts.delete({ userId: actor.userId });
      await db.destroy();
    }
  }
);
