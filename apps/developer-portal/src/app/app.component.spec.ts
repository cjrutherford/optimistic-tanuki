import { TestBed } from '@angular/core/testing';
import { ThemeService } from '@optimistic-tanuki/theme-lib';
import { AppComponent } from './app.component';

describe('AppComponent', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AppComponent],
    }).compileComponents();
  });

  it('leaves the personality to the app theme defaults', () => {
    const themeService = TestBed.inject(ThemeService);
    const setPersonalitySpy = jest.spyOn(themeService, 'setPersonality');

    const fixture = TestBed.createComponent(AppComponent);
    fixture.detectChanges();

    expect(setPersonalitySpy).not.toHaveBeenCalled();
    setPersonalitySpy.mockRestore();
  });

  it('renders the developer portal hero copy', () => {
    const fixture = TestBed.createComponent(AppComponent);
    fixture.detectChanges();
    const compiled = fixture.nativeElement as HTMLElement;

    expect(compiled.textContent).toContain('Explore the gateway API');
    expect(compiled.textContent).toContain('read-only documentation');
  });

  it('renders the shared otui-app-bar with the portal title', () => {
    const fixture = TestBed.createComponent(AppComponent);
    fixture.detectChanges();
    const compiled = fixture.nativeElement as HTMLElement;

    const appBar = compiled.querySelector('otui-app-bar');
    expect(appBar).toBeTruthy();
    expect(appBar?.textContent).toContain('Developer Portal');
  });

  it('scrolls to the quickstart when the menu is toggled', () => {
    const fixture = TestBed.createComponent(AppComponent);
    fixture.detectChanges();

    const target = fixture.nativeElement.querySelector(
      '#quickstart'
    ) as HTMLElement;
    expect(target).toBeTruthy();
    // JSDOM does not implement scrollIntoView; install a stub before spying.
    (target as unknown as { scrollIntoView: () => void }).scrollIntoView = () =>
      undefined;
    const scrollSpy = jest
      .spyOn(target, 'scrollIntoView')
      .mockImplementation(() => undefined);

    (
      fixture.componentInstance as unknown as { onMenuToggle: () => void }
    ).onMenuToggle();

    expect(scrollSpy).toHaveBeenCalledWith({
      block: 'start',
    });
    scrollSpy.mockRestore();
  });

  it('links only to the reference, download and local quickstart', () => {
    const fixture = TestBed.createComponent(AppComponent);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    expect(
      Array.from(root.querySelectorAll('main a'), (a) => a.getAttribute('href'))
    ).toEqual(['/api-docs/', '/api-docs-json', '#quickstart']);
    const [download, inspect, sample] = Array.from(
      root.querySelectorAll('pre'),
      (p) => p.textContent!
    );
    expect(download).toContain(window.location.origin + '/api-docs-json');
    expect(inspect).toContain('/api/billing/usage/batch');
    expect(JSON.parse(sample).events[0]).toEqual({
      tenantId: 'demo-tenant',
      appScope: 'demo-app',
      meterId: 'api-requests',
      eventKey: 'demo-request-001',
      quantity: 1,
    });
  });
});
