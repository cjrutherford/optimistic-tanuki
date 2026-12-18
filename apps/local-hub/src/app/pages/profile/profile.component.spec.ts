import { PickerContext } from '../new-message/picker-context';
import { OptomisitcTanukiAPIService as ChatAPIService } from '@optimistic-tanuki/chat-ui-data-access';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { RouterTestingModule } from '@angular/router/testing';
import { ActivatedRoute, Router, convertToParamMap } from '@angular/router';
import { BehaviorSubject, of, Subject, throwError } from 'rxjs';
import { ProfileComponent } from './profile.component';
import { OptomisitcTanukiAPIService as ProfileAPIService } from '@optimistic-tanuki/profile-ui-data-access';
import { AuthStateService } from '../../services/auth-state.service';

describe('ProfileComponent', () => {
  let component: ProfileComponent;
  let fixture: ComponentFixture<ProfileComponent>;
  let paramMap$: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
  let profiles: {
    profileControllerGetProfileById: jest.Mock;
    profileControllerGetCurrentProfile: jest.Mock;
  };

  const profile = {
    id: 'profile-1',
    userId: 'user-1',
    profileName: 'Ada Seller',
    profilePic: '',
    coverPic: '',
    bio: 'Sells vintage lamps',
    location: 'Savannah, GA',
    occupation: 'Vendor',
    interests: 'lamps',
    skills: 'haggling',
    created_at: new Date(),
  };

  const create = jest.fn();
  const actor = { profileId: 'profile-9', userId: 'user-9' };
  beforeEach(async () => {
    create.mockReset().mockReturnValue(of({ id: 'room' }));
    paramMap$ = new BehaviorSubject(convertToParamMap({ id: 'profile-1' }));
    profiles = {
      profileControllerGetProfileById: jest.fn().mockReturnValue(of(profile)),
      profileControllerGetCurrentProfile: jest
        .fn()
        .mockReturnValue(of(profile)),
    };

    await TestBed.configureTestingModule({
      imports: [ProfileComponent, RouterTestingModule],
      providers: [
        {
          provide: ActivatedRoute,
          useValue: { paramMap: paramMap$.asObservable() },
        },
        {
          provide: ChatAPIService,
          useValue: { chatControllerGetOrCreateDirectChat: create },
        },
        { provide: ProfileAPIService, useValue: profiles },
        {
          provide: AuthStateService,
          useValue: {
            getUserData: () => actor,
            getActingProfileId: () => 'profile-9',
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(ProfileComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  });

  it('opens only the displayed recipient on explicit Message', async () => {
    const navigate = jest
      .spyOn(component.router, 'navigate')
      .mockResolvedValue(true);
    expect(create).not.toHaveBeenCalled();
    fixture.nativeElement.querySelector('otui-button button').click();
    await fixture.whenStable();
    expect(create).toHaveBeenCalledWith({ recipientProfileId: 'profile-1' });
    expect(navigate).toHaveBeenCalledWith(['/messages'], {
      queryParams: { conversation: 'room' },
    });
  });

  it('returns the search only to the originating picker', () => {
    const router = TestBed.inject(Router);
    const info = new PickerContext('profile-9', 'profile-1', 'Ada');
    jest
      .spyOn(router, 'getCurrentNavigation')
      .mockReturnValue({ extras: { info } } as ReturnType<
        Router['getCurrentNavigation']
      >);
    const fromPicker = TestBed.createComponent(ProfileComponent);
    fromPicker.detectChanges();
    const navigate = jest.spyOn(router, 'navigate').mockResolvedValue(true);
    fromPicker.componentInstance.goBack();
    expect(navigate).toHaveBeenCalledWith(['/messages/new'], { info });
    component.goBack();
    expect(navigate).toHaveBeenLastCalledWith(['/']);
  });

  it('rejects self, respects a block and ignores a late response after navigation', async () => {
    const navigate = jest
      .spyOn(component.router, 'navigate')
      .mockResolvedValue(true);
    const peer = component.profile()!;
    component.profile.set({ ...peer, userId: actor.userId });
    await component.contactSeller();
    expect(create).not.toHaveBeenCalled();
    component.profile.set(peer);
    create.mockReturnValueOnce(throwError(() => new Error('Forbidden')));
    await component.contactSeller();
    expect(component.chatError()).toBe(true);
    const late = new Subject<{ id: string }>();
    create.mockReturnValueOnce(late);
    const pending = component.contactSeller();
    paramMap$.next(convertToParamMap({ id: 'another' }));
    late.next({ id: 'old' });
    await pending;
    expect(navigate).not.toHaveBeenCalled();
  });

  it('loads the profile from the route id', () => {
    expect(profiles.profileControllerGetProfileById).toHaveBeenCalledWith(
      'profile-1'
    );
    expect(component.profile()).toEqual(profile);
    expect(component.loading()).toBe(false);
    expect(
      fixture.nativeElement.querySelector('.profile-info h1')?.textContent
    ).toContain('Ada Seller');
  });

  it('marks the profile as your own when ids match', async () => {
    paramMap$.next(convertToParamMap({ id: 'profile-9' }));
    await fixture.whenStable();
    profiles.profileControllerGetProfileById.mockReturnValue(
      of({ ...profile, id: 'profile-9' })
    );
    await component.loadProfile('profile-9');
    fixture.detectChanges();
    expect(component.isOwnProfile()).toBe(true);
    expect(
      fixture.nativeElement.querySelector('.own-badge')?.textContent
    ).toContain('This is you');
  });

  it('shows an error when the profile cannot load', async () => {
    profiles.profileControllerGetProfileById.mockImplementationOnce(() => {
      throw new Error('nope');
    });
    await component.loadProfile('missing');
    fixture.detectChanges();
    expect(component.error()).toMatch(/could not load/i);
    expect(fixture.nativeElement.querySelector('.error-state')).not.toBeNull();
  });
});
