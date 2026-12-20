import { BadRequestException, ForbiddenException } from '@nestjs/common';

const proof = jest.fn();
const records = new Map<string, any>();
jest.mock('@optimistic-tanuki/tuner-server', () => ({
  ...jest.requireActual('@optimistic-tanuki/tuner-server'),
  proof: (...args: unknown[]) => proof(...args),
  change: async (key: string, _i: unknown, mutate: (v: any) => any) =>
    mutate(records.get(key)),
}));
import { TunerController } from './tuner.controller';

describe('POST /tuner/v1/installation', () => {
  const controller = new TunerController(null as any, null as any, null as any);
  const request = (body: unknown, authorization = 'Bearer a.b.c') =>
    ({
      get: () => authorization,
      body,
      is: () => 'json',
    } as any);
  beforeEach(() => {
    jest.clearAllMocks();
    records.set('server:srv-1', {
      serverId: 'srv-1',
      name: 'Old',
      version: 'v1',
    });
    proof.mockResolvedValue({ installation: { serverId: 'srv-1' } });
  });

  it('requires a valid tuner-admin proof', async () => {
    proof.mockResolvedValue(null);
    await expect(
      controller.installation(request({ access: 'public' }, ''))
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(proof).toHaveBeenCalledWith('', 'tuner-admin');
    expect(records.get('server:srv-1').access).toBeUndefined();
  });

  it.each([
    [{}],
    [{ access: 'everyone' }],
    [{ name: '   ' }],
    [{ name: 'x'.repeat(61) }],
    [{ name: 'bad\u0007name' }],
    [{ name: 5 }],
    [null],
  ])('rejects %j', async (body) => {
    await expect(controller.installation(request(body))).rejects.toBeInstanceOf(
      BadRequestException
    );
    expect(records.get('server:srv-1').name).toBe('Old');
  });

  it('updates access and a trimmed name without touching the version', async () => {
    await expect(
      controller.installation(request({ access: 'public', name: '  Den TV ' }))
    ).resolves.toEqual({ ok: true, access: 'public', name: 'Den TV' });
    expect(records.get('server:srv-1')).toMatchObject({
      access: 'public',
      name: 'Den TV',
      version: 'v1',
    });
    await expect(
      controller.installation(request({ access: 'private' }))
    ).resolves.toEqual({ ok: true, access: 'private', name: 'Den TV' });
  });

  it('keeps existing grants valid because the version is unchanged', async () => {
    await controller.installation(request({ access: 'public' }));
    expect(records.get('server:srv-1').version).toBe('v1');
  });

  it('refuses a revoked installation', async () => {
    records.get('server:srv-1').revoked = true;
    await expect(
      controller.installation(request({ access: 'public' }))
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('advertises the installation capability', () => {
    expect(controller.capabilities().capabilities).toContain('installation');
  });
});
