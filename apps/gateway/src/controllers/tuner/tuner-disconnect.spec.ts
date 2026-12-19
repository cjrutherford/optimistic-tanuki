import { ForbiddenException } from '@nestjs/common';

const proof = jest.fn();
const revokeInstallation = jest.fn();
jest.mock('@optimistic-tanuki/tuner-server', () => ({
  ...jest.requireActual('@optimistic-tanuki/tuner-server'),
  proof: (...args: unknown[]) => proof(...args),
  revokeInstallation: (...args: unknown[]) => revokeInstallation(...args),
}));
import { TunerController } from './tuner.controller';

describe('POST /tuner/v1/disconnect', () => {
  const controller = new TunerController(null as any, null as any, null as any);
  const request = (authorization?: string) =>
    ({ get: () => authorization } as any);
  beforeEach(() => jest.clearAllMocks());

  it('revokes the installation named by a valid tuner-admin proof', async () => {
    proof.mockResolvedValue({ installation: { serverId: 'srv-1' } });
    await expect(
      controller.disconnect(request('Bearer a.b.c'))
    ).resolves.toEqual({
      ok: true,
    });
    expect(proof).toHaveBeenCalledWith('a.b.c', 'tuner-admin');
    expect(revokeInstallation).toHaveBeenCalledWith('srv-1');
  });

  it('refuses a missing, wrong-audience or replayed proof without revoking', async () => {
    proof.mockResolvedValue(null);
    await expect(controller.disconnect(request())).rejects.toBeInstanceOf(
      ForbiddenException
    );
    await expect(
      controller.disconnect(request('Bearer a.b.c'))
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(revokeInstallation).not.toHaveBeenCalled();
  });
});
