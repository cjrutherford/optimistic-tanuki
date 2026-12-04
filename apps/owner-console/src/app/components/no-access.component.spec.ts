import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import {
  ActivatedRoute,
  convertToParamMap,
  provideRouter,
} from '@angular/router';
import { AuthService } from '../services/auth.service';
import { OwnerAccessService } from '../services/owner-access.service';
import { NoAccessComponent } from './no-access.component';

interface AuthStub {
  logout: jest.Mock;
}
interface AccessStub {
  reset: jest.Mock;
}

describe('NoAccessComponent', () => {
  const setup = (query: Record<string, string> = {}) => {
    const auth: AuthStub = { logout: jest.fn() };
    const access: AccessStub = { reset: jest.fn() };
    TestBed.configureTestingModule({
      imports: [NoAccessComponent],
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: auth },
        { provide: OwnerAccessService, useValue: access },
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { queryParamMap: convertToParamMap(query) } },
        },
      ],
    });
    return { auth, access };
  };

  it('names the missing permission when a page guard sent the owner here', () => {
    setup({ missing: 'store.order.view', from: 'Orders' });
    const fixture = TestBed.createComponent(NoAccessComponent);
    fixture.detectChanges();
    const text = fixture.nativeElement.textContent;
    expect(text).toContain("You don't have access to Orders");
    expect(text).toContain('store.order.view');
    expect(fixture.nativeElement.querySelector('a.home')).not.toBeNull();
  });

  it('explains the refusal and signs the user out', () => {
    const { auth, access } = setup();
    const fixture = TestBed.createComponent(NoAccessComponent);
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain(
      "You don't have access to the owner console"
    );
    fixture.debugElement.query(By.css('button')).nativeElement.click();
    expect(access.reset).toHaveBeenCalled();
    expect(auth.logout).toHaveBeenCalled();
  });
});
