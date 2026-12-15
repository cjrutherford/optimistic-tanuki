import { of } from 'rxjs';
import { ClientProxy } from '@nestjs/microservices';
import { GUARDS_METADATA } from '@nestjs/common/constants';
import { WellnessCommands } from '@optimistic-tanuki/constants';
import { WellnessController } from './wellness.controller';
import { AuthGuard } from '../../auth/auth.guard';

describe('WellnessController', () => {
  let wellnessClient: jest.Mocked<ClientProxy>;
  let aiOrchestrationClient: jest.Mocked<ClientProxy>;
  let controller: WellnessController;

  beforeEach(() => {
    wellnessClient = {
      send: jest.fn().mockReturnValue(of({})),
      connect: jest.fn().mockResolvedValue(undefined),
    } as unknown as jest.Mocked<ClientProxy>;
    aiOrchestrationClient = {
      send: jest.fn().mockReturnValue(of({})),
      connect: jest.fn().mockResolvedValue(undefined),
    } as unknown as jest.Mocked<ClientProxy>;

    controller = new WellnessController(wellnessClient, aiOrchestrationClient);
  });

  const owner = { user: { userId: 'account', profileId: 'active' } };
  const dto = {
    affirmation: 'a',
    mindfulActivity: 'm',
    gratitude: 'g',
    plannedPleasurable: 'p',
    judgement: 'j',
    nonJudgement: 'n',
  };

  describe.each(['Four', 'Six'] as const)('Daily %s', (kind) => {
    const key = kind === 'Four' ? 'FOUR' : 'SIX';
    it('guards every journal route', () => {
      for (const action of ['get', 'create', 'update', 'delete'] as const) {
        expect(
          Reflect.getMetadata(
            GUARDS_METADATA,
            WellnessController.prototype[`${action}Daily${kind}`]
          )
        ).toContain(AuthGuard);
      }
    });
    it.each([{}, { user: { userId: 'account' } }])(
      'denies private operations without verified profile',
      async (req) => {
        const status = 'user' in req ? 403 : 401;
        await expect(controller[`getDaily${kind}`](req)).rejects.toMatchObject({
          status,
        });
        await expect(
          controller[`createDaily${kind}`](dto, req)
        ).rejects.toMatchObject({ status });
        await expect(
          controller[`updateDaily${kind}`]('entry', dto, req)
        ).rejects.toMatchObject({ status });
        await expect(
          controller[`deleteDaily${kind}`]('entry', req)
        ).rejects.toMatchObject({ status });
        expect(wellnessClient.send).not.toHaveBeenCalled();
      }
    );
    it('uses the verified profile for private reads and creation', async () => {
      await controller[`getDaily${kind}`](owner);
      expect(wellnessClient.send).toHaveBeenCalledWith(
        { cmd: WellnessCommands[`GET_DAILY_${key}_BY_PROFILE`] },
        { profileId: 'active' }
      );
      await controller[`createDaily${kind}`](dto, owner);
      expect(wellnessClient.send).toHaveBeenCalledWith(
        { cmd: WellnessCommands[`CREATE_DAILY_${key}`] },
        { profileId: 'active', dto }
      );
    });
    it('accepts anonymous public queries and keeps older clients on the public feed', async () => {
      await controller[`getDaily${kind}`]({}, 'true');
      await controller[`getDaily${kind}`](owner, undefined, 'true');
      for (const n of [1, 2])
        expect(wellnessClient.send).toHaveBeenNthCalledWith(
          n,
          { cmd: WellnessCommands[`GET_DAILY_${key}_ALL`] },
          { publicOnly: true }
        );
    });
  });
});
