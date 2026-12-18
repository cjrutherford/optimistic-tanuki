import { of } from 'rxjs';
import { TunerSocialController } from './tuner-social.controller';
import { store } from '@optimistic-tanuki/tuner-server';
jest.mock('@optimistic-tanuki/tuner-server', () => ({
  store: jest.fn(),
  ticket: () => 'post',
  server: async () => ({
    serverId: 'one',
    origin: 'https://tv.example',
    active: true,
    listed: false,
  }),
}));
describe('Tuner social audiences', () => {
  const members = [
    { userId: 'a', id: 'alice', appScope: 'global', profileName: 'Alice' },
    {
      userId: 'b',
      id: 'bob',
      appScope: 'client-interface',
      profileName: 'Bob',
    },
  ];
  function setup() {
    const profiles = {
      send: jest.fn((_, { where }) =>
        of(
          members.filter((m) =>
            where.some((w: any) => Object.keys(w).every((k) => m[k] === w[k]))
          )
        )
      ),
    };
    const db = {
      get: jest.fn().mockResolvedValue('following'),
      set: jest.fn(),
      mGet: jest.fn().mockResolvedValue([]),
      lRange: jest.fn().mockResolvedValue([]),
    };
    (store as jest.Mock).mockResolvedValue(db);
    const follows = {
      getFollowing: jest.fn().mockResolvedValue([{ followeeId: 'alice' }]),
      getFollowers: jest.fn().mockResolvedValue([]),
    };
    const privacy = {
      getBlockedUsers: jest.fn().mockResolvedValue([]),
      getBlockersOf: jest.fn().mockResolvedValue([]),
      getActiveMutedUsers: jest.fn().mockResolvedValue([]),
    };
    const service = new TunerSocialController(
      follows as any,
      privacy as any,
      profiles as any
    );
    const request = (action: string, body: any = {}) =>
      service.execute({ action, account: 'b', serverId: 'one', body });
    return { db, request, privacy, follows };
  }
  it('requires both edges and suppresses hidden authors on read', async () => {
    const { request, db, follows, privacy } = setup();
    db.mGet.mockResolvedValue([
      JSON.stringify({
        id: 'p',
        from: 'alice',
        title: 'TV',
        serverId: 'one',
        unlisted: true,
      }),
    ]);
    expect(await request('watching')).toEqual({ items: [] });
    follows.getFollowers.mockResolvedValue([{ followerId: 'alice' }]);
    expect(await request('watching')).toEqual({
      items: [{ id: 'p', title: 'TV', name: 'Alice', url: undefined }],
    });
    privacy.getActiveMutedUsers.mockResolvedValue([{ mutedId: 'alice' }]);
    expect(await request('watching')).toEqual({ items: [] });
  });
  it('checks disclosure confirmation and recipient privacy before delivery', async () => {
    const { request, db } = setup();
    const post = {
      audience: 'private',
      recipient: 'Alice',
      channel: 'tv',
      title: 'Show',
    };
    expect(await request('recommendations', post)).toEqual({ status: 409 });
    db.get.mockResolvedValue('nobody');
    expect(
      await request('recommendations', { ...post, confirmedUnlisted: true })
    ).toEqual({ status: 403 });
  });
});
