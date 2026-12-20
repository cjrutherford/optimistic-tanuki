import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { LandingComponent } from './landing.component';
import { AuthStateService } from '../state/auth-state.service';

describe('LandingComponent', () => {
  let component: LandingComponent;
  let fixture: ComponentFixture<LandingComponent>;
  const authStateService = {
    restoreSession: jest.fn().mockResolvedValue(false),
  };
  const router = { navigate: jest.fn() };
  let navigateSpy: jest.SpyInstance;

  beforeEach(async () => {
    jest.clearAllMocks();
    await TestBed.configureTestingModule({
      imports: [LandingComponent],
      providers: [
        { provide: AuthStateService, useValue: authStateService },
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    }).compileComponents();

    navigateSpy = jest
      .spyOn(TestBed.inject(Router), 'navigate')
      .mockResolvedValue(true);
    router.navigate = navigateSpy as unknown as jest.Mock;
    fixture = TestBed.createComponent(LandingComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('silently checks for an existing session when the landing route loads', async () => {
    await Promise.resolve();

    expect(authStateService.restoreSession).toHaveBeenCalledTimes(1);
    expect(router.navigate).not.toHaveBeenCalled();
  });

  it('continues an existing session into the feed', async () => {
    authStateService.restoreSession.mockResolvedValue(true);

    component.ngOnInit();
    await Promise.resolve();
    await Promise.resolve();

    expect(router.navigate).toHaveBeenCalledWith(['/feed']);
  });

  it('leads with the hero message', () => {
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelectorAll('h1').length).toBe(1);
    expect(el.querySelector('section.hero-section h1')?.textContent).toContain(
      'You are the social network.'
    );
    expect(el.textContent).toContain('Early access');
  });

  it('describes feed and account controls without blanket guarantees', () => {
    const copy = fixture.nativeElement.querySelector('.terms-list').textContent;
    expect(copy).toContain('Explore');
    expect(copy).toContain('Request a data export');
    expect(copy).not.toMatch(/no algorithm|neither of you sees|any time/i);
  });

  it('links the forum, privacy and sign-in routes', () => {
    const el: HTMLElement = fixture.nativeElement;
    const hrefs = Array.from(el.querySelectorAll('a')).map((a) =>
      a.getAttribute('href')
    );
    expect(hrefs).toEqual(
      expect.arrayContaining(['/forum', '/privacy', '/login'])
    );
  });

  it('has the what-its-like section and the sister app', () => {
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('#what-its-like h2')?.textContent).toContain(
      'More than a feed'
    );
    expect(el.querySelector('hai-sister-app')).not.toBeNull();
  });

  it('has no removed feature-inventory sections', () => {
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('#how-it-works')).toBeNull();
    expect(el.textContent).not.toContain('Neighborhoods');
  });

  it('navigates to the login page', () => {
    component.navigateToLogin();
    expect(router.navigate).toHaveBeenCalledWith(['/login']);
  });

  it('navigates to the register page', () => {
    component.navigateToRegister();
    expect(router.navigate).toHaveBeenCalledWith(['/register']);
  });

  it('scrolls to the what-its-like section when it is present', () => {
    const scrollIntoView = jest.fn();
    const getElementById = jest
      .spyOn(document, 'getElementById')
      .mockReturnValue({ scrollIntoView } as unknown as HTMLElement);

    component.scrollToWhatItsLike();

    expect(getElementById).toHaveBeenCalledWith('what-its-like');
    expect(scrollIntoView).toHaveBeenCalledWith({ behavior: 'smooth' });
    getElementById.mockRestore();
  });

  it('does nothing when the what-its-like section is missing', () => {
    const getElementById = jest
      .spyOn(document, 'getElementById')
      .mockReturnValue(null);

    expect(() => component.scrollToWhatItsLike()).not.toThrow();
    getElementById.mockRestore();
  });

  it('stays on the landing page when the session check throws', async () => {
    authStateService.restoreSession.mockRejectedValue(new Error('offline'));
    router.navigate.mockClear();

    component.ngOnInit();
    await Promise.resolve();
    await Promise.resolve();

    expect(router.navigate).not.toHaveBeenCalled();
  });
});
