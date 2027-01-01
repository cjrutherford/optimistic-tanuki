import { of } from 'rxjs';
import { PlaylistController } from './playlist.controller';

it('requires an OAuth actor, ignores supplied identities and reports stale revisions', async () => {
  const actor = { userId: 'a', email: 'a@example.com' };
  const auth = {
    send: jest.fn().mockReturnValueOnce(of(null)).mockReturnValue(of(actor)),
  };
  const service = {
    send: jest
      .fn()
      .mockReturnValueOnce(of({ revision: 0, playlists: [] }))
      .mockReturnValue(of({ conflict: true })),
  };
  const controller = new PlaylistController(auth as any, service as any);
  await expect(controller.read('')).rejects.toMatchObject({ status: 401 });
  await expect(controller.read('Bearer invalid')).rejects.toMatchObject({
    status: 401,
  });
  expect(service.send).not.toHaveBeenCalled();
  expect(await controller.read('Bearer valid')).toEqual({
    revision: 0,
    playlists: [],
  });
  await expect(
    controller.write('Bearer valid', {
      actor: { userId: 'b' },
      revision: 0,
      playlists: [],
    } as any)
  ).rejects.toMatchObject({ status: 409 });
  expect(service.send.mock.calls[1][1].actor).toEqual(actor);
});

it('scopes optional music channels to the bearer actor', async () => {
  const actor = { userId: 'a', email: 'a@example.test' };
  const auth = { send: jest.fn().mockReturnValue(of(actor)) };
  const service = { send: jest.fn().mockReturnValue(of({ history: [] })) };
  const controller = new PlaylistController(auth as any, service as any);
  await expect(controller.syncMusic('', {})).rejects.toMatchObject({
    status: 401,
  });
  await controller.syncMusic('Bearer valid', { history: [] });
  expect(service.send.mock.calls[0][1]).toEqual({
    actor,
    changes: { history: [] },
  });
});
