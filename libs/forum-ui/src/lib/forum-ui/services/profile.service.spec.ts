import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { OptomisitcTanukiAPIService } from '@optimistic-tanuki/profile-ui-data-access';
import { AuthStateService } from './auth-state.service';
import { ProfileService } from './profile.service';

interface ProfilesApiDouble {
  profileControllerGetProfilesByIds: jest.Mock;
}

describe('ProfileService.resolveAuthors', () => {
  function setup(api: ProfilesApiDouble): ProfileService {
    TestBed.configureTestingModule({
      providers: [
        { provide: OptomisitcTanukiAPIService, useValue: api },
        { provide: AuthStateService, useValue: {} },
      ],
    });
    return TestBed.inject(ProfileService);
  }

  it('batches unknown ids and caches each id', async () => {
    const api: ProfilesApiDouble = {
      profileControllerGetProfilesByIds: jest
        .fn()
        .mockReturnValue(
          of([{ id: 'a', profileName: 'Ann', profilePic: '/a.png' }])
        ),
    };
    const service = setup(api);
    const first = await service.resolveAuthors(['a', 'a', 'b', '']);
    expect(api.profileControllerGetProfilesByIds).toHaveBeenCalledTimes(1);
    expect(api.profileControllerGetProfilesByIds).toHaveBeenCalledWith({
      ids: ['a', 'b'],
    });
    expect(first['a']).toEqual({
      id: 'a',
      displayName: 'Ann',
      avatarUrl: '/a.png',
    });
    expect(first['b']).toBeNull();

    await service.resolveAuthors(['a', 'b']);
    expect(api.profileControllerGetProfilesByIds).toHaveBeenCalledTimes(1);
  });

  it('does not cache a failed lookup', async () => {
    const api: ProfilesApiDouble = {
      profileControllerGetProfilesByIds: jest
        .fn()
        .mockReturnValueOnce(throwError(() => new Error('down')))
        .mockReturnValueOnce(of([{ id: 'a', profileName: 'Ann' }])),
    };
    const service = setup(api);
    expect((await service.resolveAuthors(['a']))['a']).toBeNull();
    expect((await service.resolveAuthors(['a']))['a']?.displayName).toBe('Ann');
  });
});
