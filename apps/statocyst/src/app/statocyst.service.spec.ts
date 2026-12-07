import { RpcException } from '@nestjs/microservices';
import {
  StatocystActor,
  UpsertLibraryDto,
} from '@optimistic-tanuki/statocyst-contracts';
import {
  StatocystAccount,
  StatocystDevice,
  StatocystLibrary,
} from '../entities';
import { AccountService } from './services/account.service';
import { DeviceService } from './services/device.service';
import { LibraryService } from './services/library.service';
import { FakeRepository } from './testing/fake-repository';

interface RpcBody {
  statusCode: number;
  message: string;
  current?: { version: number; serverId: string } | null;
}

const rpcBody = async (promise: Promise<unknown>): Promise<RpcBody> => {
  try {
    await promise;
  } catch (error) {
    expect(error).toBeInstanceOf(RpcException);
    return (error as RpcException).getError() as RpcBody;
  }
  throw new Error('expected the call to be refused');
};

const actorFor = (userId: string): StatocystActor => ({
  userId,
  email: `${userId}@example.com`,
  name: userId,
  profileId: `profile-${userId}`,
});

const lib = (overrides: Partial<UpsertLibraryDto> = {}): UpsertLibraryDto => ({
  kind: 'jellyfin',
  name: 'Home',
  urls: [{ url: 'https://jf.example.com', type: 'public' }],
  settings: { theme: 'dark' },
  baseVersion: 0,
  ...overrides,
});

describe('statocyst services', () => {
  let accountRepo: FakeRepository<StatocystAccount>;
  let deviceRepo: FakeRepository<StatocystDevice>;
  let libraryRepo: FakeRepository<StatocystLibrary>;
  let accounts: AccountService;
  let devices: DeviceService;
  let libraries: LibraryService;

  beforeEach(() => {
    accountRepo = new FakeRepository<StatocystAccount>(
      () => ({}),
      (a, b) => a.userId === b.userId
    );
    deviceRepo = new FakeRepository<StatocystDevice>(
      () => ({}),
      (a, b) => a.accountId === b.accountId && a.deviceKey === b.deviceKey
    );
    libraryRepo = new FakeRepository<StatocystLibrary>(
      () => ({}),
      (a, b) =>
        a.accountId === b.accountId &&
        a.serverId === b.serverId &&
        !a.deletedAt &&
        !b.deletedAt
    );
    accounts = new AccountService(accountRepo as never);
    devices = new DeviceService(deviceRepo as never);
    libraries = new LibraryService(libraryRepo as never);
  });

  describe('accounts', () => {
    it('creates once and returns the same account afterwards', async () => {
      const a = await accounts.getOrCreate(actorFor('u1'));
      const b = await accounts.getOrCreate(actorFor('u1'));
      expect(b.id).toBe(a.id);
      expect(accountRepo.rows).toHaveLength(1);
    });

    it('refuses a missing actor', async () => {
      const body = await rpcBody(
        accounts.getOrCreate(undefined as unknown as StatocystActor)
      );
      expect(body.statusCode).toBe(400);
    });
  });

  describe('devices', () => {
    const device = {
      deviceKey: 'key-1',
      name: 'Pixel',
      platform: 'android' as const,
      appVersion: '2.3.5',
    };

    it('registers, upserts by key, lists and revokes', async () => {
      const acc = await accounts.ensure(actorFor('u1'));
      const first = await devices.register(acc.id, device);
      const again = await devices.register(acc.id, {
        ...device,
        name: 'Pixel 9',
      });
      expect(again.id).toBe(first.id);
      expect(again.name).toBe('Pixel 9');
      expect(await devices.list(acc.id)).toHaveLength(1);

      const revoked = await devices.revoke(acc.id, first.id);
      expect(revoked.revokedAt).toBeInstanceOf(Date);
      const body = await rpcBody(devices.register(acc.id, device));
      expect(body.statusCode).toBe(403);
    });

    it('rejects invalid registrations', async () => {
      const acc = await accounts.ensure(actorFor('u1'));
      const body = await rpcBody(
        devices.register(acc.id, { ...device, platform: 'toaster' as never })
      );
      expect(body.statusCode).toBe(400);
    });

    it('touch updates a live device and ignores unknown keys', async () => {
      const acc = await accounts.ensure(actorFor('u1'));
      await devices.register(acc.id, device);
      expect(await devices.touch(acc.id, 'key-1')).not.toBeNull();
      expect(await devices.touch(acc.id, 'nope')).toBeNull();
      expect(await devices.touch(acc.id, undefined)).toBeNull();
    });

    it('a revoked device may not write libraries', async () => {
      const acc = await accounts.ensure(actorFor('u1'));
      const d = await devices.register(acc.id, device);
      await devices.revoke(acc.id, d.id);
      const body = await rpcBody(devices.resolveForWrite(acc.id, 'key-1'));
      expect(body.statusCode).toBe(403);
    });

    it('cannot see, revoke or touch another account devices', async () => {
      const a = await accounts.ensure(actorFor('alice'));
      const b = await accounts.ensure(actorFor('bob'));
      const d = await devices.register(a.id, device);

      expect(await devices.list(b.id)).toEqual([]);
      expect((await rpcBody(devices.revoke(b.id, d.id))).statusCode).toBe(404);
      expect(await devices.touch(b.id, 'key-1')).toBeNull();
      expect(deviceRepo.rows[0].revokedAt ?? null).toBeNull();
      // The same physical key may be registered independently by another account.
      const other = await devices.register(b.id, device);
      expect(other.id).not.toBe(d.id);
    });
  });

  describe('libraries', () => {
    it('creates at version 1 and lists it', async () => {
      const acc = await accounts.ensure(actorFor('u1'));
      const created = await libraries.upsert(acc.id, 'srv-1', lib(), null);
      expect(created.version).toBe(1);
      const { items, cursor } = await libraries.list(acc.id);
      expect(items.map((i) => i.serverId)).toEqual(['srv-1']);
      expect(cursor).toBe(items[0].updatedAt.toISOString());
    });

    it('updates with the right baseVersion and 409s with the current copy otherwise', async () => {
      const acc = await accounts.ensure(actorFor('u1'));
      await libraries.upsert(acc.id, 'srv-1', lib(), null);
      const v2 = await libraries.upsert(
        acc.id,
        'srv-1',
        lib({ name: 'Renamed', baseVersion: 1 }),
        null
      );
      expect(v2.version).toBe(2);
      expect(v2.name).toBe('Renamed');

      const body = await rpcBody(
        libraries.upsert(
          acc.id,
          'srv-1',
          lib({ name: 'Stale', baseVersion: 1 }),
          null
        )
      );
      expect(body.statusCode).toBe(409);
      expect(body.current?.version).toBe(2);
    });

    it('refuses to create with a non-zero baseVersion', async () => {
      const acc = await accounts.ensure(actorFor('u1'));
      const body = await rpcBody(
        libraries.upsert(acc.id, 'srv-1', lib({ baseVersion: 3 }), null)
      );
      expect(body.statusCode).toBe(409);
      expect(body.current).toBeNull();
    });

    it('two writers with the same baseVersion: exactly one wins', async () => {
      const acc = await accounts.ensure(actorFor('u1'));
      await libraries.upsert(acc.id, 'srv-1', lib(), null);
      const results = await Promise.allSettled([
        libraries.upsert(
          acc.id,
          'srv-1',
          lib({ name: 'A', baseVersion: 1 }),
          null
        ),
        libraries.upsert(
          acc.id,
          'srv-1',
          lib({ name: 'B', baseVersion: 1 }),
          null
        ),
      ]);
      expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
      expect(libraryRepo.rows[0].version).toBe(2);
    });

    it('delete tombstones, appears in sync, is idempotent and revivable', async () => {
      const acc = await accounts.ensure(actorFor('u1'));
      const created = await libraries.upsert(acc.id, 'srv-1', lib(), null);
      const first = await libraries.list(acc.id);

      const gone = await libraries.remove(acc.id, 'srv-1', 1, null);
      expect(gone.deletedAt).toBeInstanceOf(Date);
      expect(gone.version).toBe(2);

      const delta = await libraries.list(acc.id, first.cursor ?? undefined);
      expect(delta.items).toHaveLength(1);
      expect(delta.items[0].deletedAt).not.toBeNull();
      expect(delta.items[0].updatedAt.getTime()).toBeGreaterThan(
        created.updatedAt.getTime()
      );

      const again = await libraries.remove(acc.id, 'srv-1', 99, null);
      expect(again.version).toBe(2);

      const revived = await libraries.upsert(
        acc.id,
        'srv-1',
        lib({ baseVersion: 2 }),
        null
      );
      expect(revived.deletedAt).toBeNull();
      expect(revived.version).toBe(3);
    });

    it('delete checks baseVersion and existence', async () => {
      const acc = await accounts.ensure(actorFor('u1'));
      expect(
        (await rpcBody(libraries.remove(acc.id, 'missing', 0, null))).statusCode
      ).toBe(404);
      await libraries.upsert(acc.id, 'srv-1', lib(), null);
      const body = await rpcBody(libraries.remove(acc.id, 'srv-1', 7, null));
      expect(body.statusCode).toBe(409);
      expect(body.current?.version).toBe(1);
    });

    it('an unchanged since cursor returns nothing and keeps the cursor', async () => {
      const acc = await accounts.ensure(actorFor('u1'));
      await libraries.upsert(acc.id, 'srv-1', lib(), null);
      const { cursor } = await libraries.list(acc.id);
      const next = await libraries.list(acc.id, cursor ?? undefined);
      expect(next.items).toEqual([]);
      expect(next.cursor).toBe(cursor);
      expect(
        (await rpcBody(libraries.list(acc.id, 'garbage'))).statusCode
      ).toBe(400);
    });

    it('rejects credentials, bad URLs and oversized settings', async () => {
      const acc = await accounts.ensure(actorFor('u1'));
      const secret = lib({ settings: { accessToken: 'abc' } });
      expect(
        (await rpcBody(libraries.upsert(acc.id, 's', secret, null))).statusCode
      ).toBe(400);
      const creds = lib({
        urls: [{ url: 'https://u:p@jf.example.com', type: 'lan' }],
      });
      expect(
        (await rpcBody(libraries.upsert(acc.id, 's', creds, null))).statusCode
      ).toBe(400);
      const big = lib({ settings: { blob: 'x'.repeat(20 * 1024) } });
      expect(
        (await rpcBody(libraries.upsert(acc.id, 's', big, null))).statusCode
      ).toBe(400);
      expect(
        (await rpcBody(libraries.upsert(acc.id, 'bad id!', lib(), null)))
          .statusCode
      ).toBe(400);
      expect(libraryRepo.rows).toHaveLength(0);
    });

    it('is scoped by account: no cross-account read, write or delete', async () => {
      const a = await accounts.ensure(actorFor('alice'));
      const b = await accounts.ensure(actorFor('bob'));
      await libraries.upsert(a.id, 'srv-1', lib({ name: 'Alice' }), null);

      expect((await libraries.list(b.id)).items).toEqual([]);
      // Bob has no srv-1: he cannot delete Alice's, and creating his own is independent.
      expect(
        (await rpcBody(libraries.remove(b.id, 'srv-1', 1, null))).statusCode
      ).toBe(404);
      const bobs = await libraries.upsert(
        b.id,
        'srv-1',
        lib({ name: 'Bob' }),
        null
      );
      expect(bobs.accountId).toBe(b.id);
      // Bob cannot update using Alice's version knowledge, and Alice is untouched.
      const alice = (await libraries.list(a.id)).items[0];
      expect(alice.name).toBe('Alice');
      expect(alice.version).toBe(1);
      expect((await libraries.list(b.id)).items[0].name).toBe('Bob');
    });
  });
});
