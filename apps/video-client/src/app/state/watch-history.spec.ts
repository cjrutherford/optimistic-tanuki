import { TestBed } from '@angular/core/testing';
import { WatchHistory } from './watch-history';
import { AuthStateService } from './auth-state.service';

describe('Watch history', () => {
  afterEach(() => sessionStorage.clear());
  it('requires opt-in and keeps the last 20 unique video IDs per profile', () => {
    let profileId = 'owner';
    TestBed.configureTestingModule({
      providers: [
        {
          provide: AuthStateService,
          useValue: { getDecodedTokenValue: () => ({ profileId }) },
        },
      ],
    });
    const history = TestBed.inject(WatchHistory);
    const id = (n: number) => String(n).padStart(36, '0');
    history.record(id(0));
    expect(history.read()).toBeNull();
    expect(history.set([])).toBe(true);
    for (let n = 0; n < 22; n++) history.record(id(n));
    history.record(id(10));
    expect(history.read()).toHaveLength(20);
    expect(history.read()?.[0].id).toBe(id(10));
    expect(history.read()?.some((entry) => entry.id === id(1))).toBe(false);
    profileId = 'other';
    expect(history.read()).toBeNull();
    profileId = 'owner';
    expect(history.set(null)).toBe(true);
    expect(history.read()).toBeNull();
  });
});
