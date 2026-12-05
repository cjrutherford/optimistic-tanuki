import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Observable, of } from 'rxjs';
import { HaiSisterAppComponent } from './hai-sister-app.component';
import { HaiAppDirectoryService } from '../hai-types/hai-app-directory.service';

interface DirectoryStub {
  getPublicAppUrl: jest.Mock<Observable<string | undefined>, [string]>;
}

describe('HaiSisterAppComponent', () => {
  let fixture: ComponentFixture<HaiSisterAppComponent>;
  const directory: DirectoryStub = { getPublicAppUrl: jest.fn() };

  async function render(url: string | undefined) {
    directory.getPublicAppUrl.mockReturnValue(of(url));
    await TestBed.configureTestingModule({
      imports: [HaiSisterAppComponent],
      providers: [{ provide: HaiAppDirectoryService, useValue: directory }],
    }).compileComponents();
    fixture = TestBed.createComponent(HaiSisterAppComponent);
    fixture.componentRef.setInput('appId', 'local-hub');
    fixture.componentRef.setInput('fallbackUrl', 'https://towne-square.com');
    fixture.componentRef.setInput('heading', 'Visit Towne Square');
    fixture.componentRef.setInput(
      'body',
      'A place for the places you call home.'
    );
    fixture.componentRef.setInput('ctaLabel', 'Open Towne Square');
    fixture.componentRef.setInput('note', 'Separate sign-in.');
    fixture.detectChanges();
  }

  const cta = () =>
    fixture.nativeElement.querySelector(
      '[data-testid="hai-sister-app-cta"]'
    ) as HTMLAnchorElement;

  it('renders its inputs', async () => {
    await render(undefined);
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('h2')?.textContent).toContain('Visit Towne Square');
    expect(el.querySelector('p.body')?.textContent).toContain(
      'places you call home'
    );
    expect(cta().textContent).toContain('Open Towne Square');
    expect(el.querySelector('.note')?.textContent).toContain(
      'Separate sign-in.'
    );
    expect(el.querySelector('section')?.getAttribute('aria-labelledby')).toBe(
      el.querySelector('h2')?.id
    );
  });

  it('uses the fallback url when the registry returns nothing', async () => {
    await render(undefined);
    expect(cta().getAttribute('href')).toBe('https://towne-square.com');
    expect(cta().getAttribute('rel')).toBe('noopener');
  });

  it('uses the registry url when it resolves', async () => {
    await render('https://dev.towne-square.example');
    expect(cta().getAttribute('href')).toBe('https://dev.towne-square.example');
  });
});
