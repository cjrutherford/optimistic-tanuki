import { PickerContext } from './picker-context';
import { TestBed, fakeAsync, tick } from '@angular/core/testing';
import { Router } from '@angular/router';
import { of, Subject } from 'rxjs';
import { OptomisitcTanukiAPIService } from '@optimistic-tanuki/chat-ui-data-access';
import { OptomisitcTanukiAPIService as ProfileAPIService } from '@optimistic-tanuki/profile-ui-data-access';
import { AuthStateService } from '../../services/auth-state.service';
import { NewMessageComponent } from './new-message.component';

it('searches eligible peers, ignores outdated results and opens the selected thread', fakeAsync(() => {
  const late = new Subject<unknown[]>();
  const discover = jest
    .fn()
    .mockReturnValueOnce(late)
    .mockReturnValue(
      of([
        { id: 'me', profileName: 'Jamie' },
        {
          id: 'peer',
          userId: 'a',
          appScope: 'global',
          profileName: 'Jamie Test',
        },
        {
          id: 'local',
          userId: 'a',
          appScope: 'local-hub',
          profileName: 'Jamie Test',
        },
        {
          id: 'second',
          userId: 'b',
          appScope: 'global',
          profileName: 'Jamie Test',
        },
        {
          id: 'second-local',
          userId: 'b',
          appScope: 'local-hub',
          profileName: 'Jamie Test',
        },
        {
          id: 'second-local',
          userId: 'b',
          appScope: 'local-hub',
          profileName: 'Jamie Test',
        },
        {
          id: 'cross',
          userId: 'c',
          appScope: 'client-interface',
          profileName: 'Jamie Test',
        },
        { id: 'own', userId: 'self', profileName: 'Jamie Test' },
        { id: 'other', profileName: 'Taylor' },
      ])
    );
  const create = jest.fn().mockReturnValue(of({ id: 'room' }));
  const navigate = jest.fn();
  const getCurrentNavigation = jest.fn();
  TestBed.configureTestingModule({
    providers: [
      {
        provide: AuthStateService,
        useValue: { getUserData: () => ({ profileId: 'me', userId: 'self' }) },
      },
      { provide: Router, useValue: { navigate, getCurrentNavigation } },
      {
        provide: ProfileAPIService,
        useValue: { profileControllerGetDiscoverableProfiles: discover },
      },
      {
        provide: OptomisitcTanukiAPIService,
        useValue: {
          chatControllerGetOrCreateDirectChat: create,
          chatControllerGetConversations: () =>
            of([
              { type: 'direct', participants: ['me', 'peer'] },
              { type: 'community', participants: ['me', 'second'] },
              { type: 'direct', participants: ['unrelated', 'second'] },
            ]),
        },
      },
    ],
  });
  const component = TestBed.runInInjectionContext(
    () => new NewMessageComponent()
  );
  component.onSearchChange('Taylor');
  tick(300);
  component.onSearchChange(' JAMIE ');
  tick(300);
  late.next([{ id: 'other', profileName: 'Taylor' }]);
  tick();
  expect(component.searchResults().map((p) => p.id)).toEqual([
    'peer',
    'second-local',
  ]);
  expect([...component.existingPeers()]).toEqual(['peer']);
  component.viewProfile(component.searchResults()[0]);
  const info = new PickerContext('me', 'peer', ' JAMIE ');
  expect(navigate).toHaveBeenCalledWith(['/profile', 'peer'], { info });
  getCurrentNavigation.mockReturnValue({ extras: { info } });
  const restored = TestBed.createComponent(NewMessageComponent);
  tick(300);
  restored.detectChanges();
  expect(restored.componentInstance.searchQuery).toBe(' JAMIE ');
  const images = restored.nativeElement.querySelectorAll(
    'lib-profile-photo img'
  );
  expect(images).toHaveLength(2);
  for (const image of images) expect(image.src).toMatch(/^data:image\/svg/);
  expect(create).not.toHaveBeenCalled();
  component.startChat(component.searchResults()[0]);
  tick();
  expect(create).toHaveBeenCalledWith({ recipientProfileId: 'peer' });
  expect(navigate).toHaveBeenCalledWith(['/messages'], {
    queryParams: { conversation: 'room' },
  });
  component.ngOnDestroy();
}));

it('consumes a private search only on the expected return for the same actor', () => {
  function returning(id: number, actor: string, elapsed = 0) {
    const info = new PickerContext('me', 'peer', 'Jamie');
    info.allowReturn(42);
    const router = {
      getCurrentNavigation: () => ({
        id,
        trigger: 'popstate',
        previousNavigation: { extras: { info } },
        extras: {},
      }),
    } as unknown as Router;
    jest.advanceTimersByTime(elapsed);
    const query = PickerContext.consume(router, actor);
    expect(PickerContext.consume(router, 'me')).toBeFalsy();
    return query;
  }
  jest.useFakeTimers();
  try {
    expect(returning(42, 'me')).toBe('Jamie');
    expect(returning(42, 'other')).toBeUndefined();
    expect(returning(43, 'me')).toBeUndefined();
    expect(returning(42, 'me', 300001)).toBeUndefined();
  } finally {
    jest.useRealTimers();
  }
});
