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
        { id: 'peer', profileName: 'Jamie Test' },
        { id: 'other', profileName: 'Taylor' },
      ])
    );
  const create = jest.fn().mockReturnValue(of({ id: 'room' }));
  const navigate = jest.fn();
  TestBed.configureTestingModule({
    providers: [
      {
        provide: AuthStateService,
        useValue: { getUserData: () => ({ profileId: 'me' }) },
      },
      { provide: Router, useValue: { navigate } },
      {
        provide: ProfileAPIService,
        useValue: { profileControllerGetDiscoverableProfiles: discover },
      },
      {
        provide: OptomisitcTanukiAPIService,
        useValue: { chatControllerGetOrCreateDirectChat: create },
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
  expect(component.searchResults().map((p) => p.id)).toEqual(['peer']);
  component.startChat(component.searchResults()[0]);
  tick();
  expect(create).toHaveBeenCalledWith({ recipientProfileId: 'peer' });
  expect(navigate).toHaveBeenCalledWith(['/messages'], {
    queryParams: { conversation: 'room' },
  });
  component.ngOnDestroy();
}));
