import { of } from 'rxjs';
import { ClientProxy } from '@nestjs/microservices';
import { UserDetails } from '../../../decorators/user.decorator';
import { SearchController } from './search.controller';

it.each(['client-interface', 'local-hub'])(
  'passes the authenticated %s app through every Explore request',
  async (appId) => {
    const send = jest.fn().mockReturnValue(of([]));
    const controller = new SearchController({ send } as unknown as ClientProxy);
    const actor = { profileId: 'viewer', appId } as UserDetails;
    await controller.search('shared name', 'all', 10, 0, actor);
    await controller.getTrending(10, actor);
    await controller.getSuggestedUsers(10, actor);
    await controller.getSuggestedCommunities(10, actor);
    expect(send).toHaveBeenCalledTimes(4);
    for (const [, payload] of send.mock.calls)
      expect(payload.appId).toBe(appId);
  }
);
