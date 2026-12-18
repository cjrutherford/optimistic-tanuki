import { tunerCors, TunerController } from './tuner.controller';
import { enabled } from '@optimistic-tanuki/tuner-server';

describe('Tuner v1 boundary', () => {
  it('requires explicit enablement and rejects unsupported clients before routing', async () => {
    const saved = process.env;
    try {
      process.env = {
        ...saved,
        TUNER_REDIS_URL: 'redis://127.0.0.1:1',
        TUNER_ENABLED: 'false',
      };
      const res: any = { set: jest.fn(), sendStatus: jest.fn() };
      const req: any = { path: '/api/tuner/v1/feed', get: () => '2' };
      const next = jest.fn();
      expect(enabled()).toBe(false);
      await tunerCors(req, res, next);
      expect(res.sendStatus).toHaveBeenCalledWith(503);
      process.env.TUNER_ENABLED = 'true';
      await tunerCors(req, res, next);
      expect(res.sendStatus).toHaveBeenCalledWith(426);
      expect(next).not.toHaveBeenCalled();
    } finally {
      process.env = saved;
    }
  });
  it('never passes a normal OAuth bearer or an unsigned payload to sync', async () => {
    const profile = { send: jest.fn() };
    const gateway = new TunerController(
      null as any,
      profile as any,
      null as any
    );
    const req = {
      is: () => true,
      get: () => 'Bearer account.jwt.token',
      rawBody: Buffer.from('{}'),
    };
    await expect(gateway.sync(req as any)).rejects.toMatchObject({
      status: 403,
    });
    expect(profile.send).not.toHaveBeenCalled();
  });
});
