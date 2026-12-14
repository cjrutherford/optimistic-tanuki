import { of } from 'rxjs';
import { SanctuarySyncController } from './sanctuary-sync.controller';

const write = {
  baseRevision: 0,
  snapshot: {
    schema: 1 as const,
    savedAt: 1,
    activeSlot: 0,
    sanctuary: [
      { speciesId: 'sproutling', name: 'Moss', inventory: { meat: 3 } },
    ],
    codex: {},
    settings: {},
    driftfall: {},
    sitterVisits: [],
    boutique: null,
  },
};

it('authenticates SanctuaryActor and reports stale sync revisions as HTTP 409', async () => {
  const actor = { userId: 'account-id' };
  const auth = { send: jest.fn().mockReturnValue(of(actor)) };
  const sync = {
    send: jest
      .fn()
      .mockReturnValueOnce(
        of({
          accountId: actor.userId,
          revision: 0,
          updatedAt: null,
          snapshot: null,
          recovery: null,
        })
      )
      .mockReturnValueOnce(of({ conflict: true })),
  };
  const controller = new SanctuarySyncController(auth as any, sync as any);
  await expect(controller.read('')).rejects.toMatchObject({ status: 401 });
  expect(await controller.read('Bearer token')).toMatchObject({
    revision: 0,
    snapshot: null,
  });
  expect(auth.send.mock.calls[0][0]).toEqual({ cmd: 'SanctuaryActor' });
  expect(auth.send.mock.calls[0][1]).toEqual({ token: 'token' });
  await expect(controller.write('Bearer token', write)).rejects.toMatchObject({
    status: 409,
  });
  expect(sync.send.mock.calls[1][1]).toEqual({ actor, write });
});
