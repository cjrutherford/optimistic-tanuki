import {
  StatocystAccount,
  StatocystDevice,
  StatocystLibrary,
} from '../entities';
import { AdminService } from './services/admin.service';
import { AccountService } from './services/account.service';
import { DeviceService } from './services/device.service';
import { LibraryService } from './services/library.service';
import { FakeRepository } from './testing/fake-repository';

const actor = (id: string) => ({
  userId: id,
  email: `${id}@Example.com`,
  name: id,
  profileId: null,
});

describe('AdminService', () => {
  let accountRepo: FakeRepository<StatocystAccount>;
  let deviceRepo: FakeRepository<StatocystDevice>;
  let libraryRepo: FakeRepository<StatocystLibrary>;
  let admin: AdminService;
  let accounts: AccountService;
  let devices: DeviceService;
  let libraries: LibraryService;

  beforeEach(() => {
    accountRepo = new FakeRepository<StatocystAccount>(
      () => ({}),
      (a, b) => a.userId === b.userId
    );
    deviceRepo = new FakeRepository<StatocystDevice>(() => ({}));
    libraryRepo = new FakeRepository<StatocystLibrary>(() => ({}));
    admin = new AdminService(
      accountRepo as never,
      deviceRepo as never,
      libraryRepo as never
    );
    accounts = new AccountService(accountRepo as never);
    devices = new DeviceService(deviceRepo as never);
    libraries = new LibraryService(libraryRepo as never);
  });

  it('lists across accounts, searches by email and paginates', async () => {
    for (let i = 0; i < 30; i++) await accounts.ensure(actor(`user${i}`));
    const first = await admin.listAccounts();
    expect(first).toMatchObject({ total: 30, page: 1, pageSize: 25 });
    expect(first.items).toHaveLength(25);
    expect((await admin.listAccounts(undefined, 2)).items).toHaveLength(5);
    const hit = await admin.listAccounts('USER7@example');
    expect(hit.items.map((a) => a.email)).toEqual(['user7@Example.com']);
    expect((await admin.listAccounts('nobody')).total).toBe(0);
  });

  it('returns account detail with library summaries and no settings', async () => {
    const a = await accounts.ensure(actor('u1'));
    const other = await accounts.ensure(actor('u2'));
    await devices.register(a.id, {
      deviceKey: 'k',
      name: 'Pixel',
      platform: 'android',
      appVersion: '1',
    });
    await devices.register(other.id, {
      deviceKey: 'k2',
      name: 'Other',
      platform: 'ios',
      appVersion: '1',
    });
    await libraries.upsert(
      a.id,
      'srv',
      {
        kind: 'jellyfin',
        name: 'Home',
        urls: [{ url: 'https://jf.example.com', type: 'public' }],
        settings: { theme: 'dark' },
        baseVersion: 0,
      },
      null
    );
    const detail = await admin.getAccount(a.id);
    expect(detail.devices.map((d) => d.name)).toEqual(['Pixel']);
    expect(detail.libraries).toHaveLength(1);
    expect(detail.libraries[0]).toEqual({
      serverId: 'srv',
      name: 'Home',
      urls: expect.anything(),
      version: 1,
      deletedAt: null,
    });
    expect(JSON.stringify(detail)).not.toContain('theme');
    await expect(admin.getAccount('nope')).rejects.toBeDefined();
  });

  it('revokes any device by id, idempotently, and 404s unknown ids', async () => {
    const a = await accounts.ensure(actor('u1'));
    const d = await devices.register(a.id, {
      deviceKey: 'k',
      name: 'Pixel',
      platform: 'android',
      appVersion: '1',
    });
    const first = await admin.revokeDevice(d.id);
    expect(first.revokedAt).not.toBeNull();
    expect((await admin.revokeDevice(d.id)).revokedAt).toBe(first.revokedAt);
    await expect(
      admin.revokeDevice('00000000-0000-4000-8000-0000000000ff')
    ).rejects.toBeDefined();
  });
});
