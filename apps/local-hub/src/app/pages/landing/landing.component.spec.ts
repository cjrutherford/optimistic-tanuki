import { DIRECTORY_ENABLED } from '../../directory-availability';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { readFileSync } from 'fs';
import { join } from 'path';
import { LandingComponent } from './landing.component';
import { RouterTestingModule } from '@angular/router/testing';
import { HttpClientTestingModule } from '@angular/common/http/testing';
import { CommunityService } from '../../services/community.service';
import { API_BASE_URL } from '@optimistic-tanuki/ui-models';

function community(
  id: string,
  name: string,
  extra: Record<string, unknown> = {}
) {
  return {
    id,
    name,
    slug: `${name.toLowerCase()}-ga`,
    description: '',
    localityType: 'city',
    countryCode: 'US',
    adminArea: 'GA',
    city: name,
    memberCount: 0,
    createdAt: '2024-01-01',
    ...extra,
  };
}

describe('LandingComponent', () => {
  let component: LandingComponent;
  let fixture: ComponentFixture<LandingComponent>;
  let communityService: CommunityService;

  async function renderComponent(): Promise<void> {
    fixture.detectChanges();
    await Promise.resolve();
    await Promise.resolve();
    fixture.detectChanges();
  }

  function root(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  function load(items: ReturnType<typeof community>[]): void {
    jest
      .spyOn(communityService, 'getCommunities')
      .mockResolvedValue(items as never);
  }

  function q(selector: string, scope: ParentNode = root()): HTMLElement {
    const el = scope.querySelector<HTMLElement>(selector);
    if (!el) throw new Error(`missing ${selector}`);
    return el;
  }

  function hrefs(selector: string): string[] {
    return Array.from(root().querySelectorAll<HTMLAnchorElement>(selector)).map(
      (a) => a.getAttribute('href') ?? ''
    );
  }

  function typeQuery(value: string): void {
    const input = q('#town-search') as HTMLInputElement;
    input.value = value;
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [LandingComponent, RouterTestingModule, HttpClientTestingModule],
      providers: [
        { provide: DIRECTORY_ENABLED, useValue: true },
        CommunityService,
        { provide: API_BASE_URL, useValue: '' },
      ],
    }).compileComponents();

    communityService = TestBed.inject(CommunityService);
    jest
      .spyOn(communityService, 'getPublishedCities')
      .mockImplementation(async (cities) =>
        cities.filter((city) => !!city.localitySlug)
      );
    fixture = TestBed.createComponent(LandingComponent);
    component = fixture.componentInstance;
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('shows published non-pilot towns and omits pilots without editions', async () => {
    load([
      community('1', 'Adel', { localitySlug: 'adel-ga' }),
      community('2', 'Tifton', { localitySlug: 'tifton-ga' }),
      community('3', 'Dothan', { slug: 'dothan-al', adminArea: 'AL' }),
    ]);
    jest
      .mocked(communityService.getPublishedCities)
      .mockImplementation(async (cities) =>
        cities
          .filter((city) => city.slug !== 'adel-ga')
          .map((city) => ({ ...city, localitySlug: city.slug }))
      );
    await renderComponent();
    await Promise.resolve();
    fixture.detectChanges();
    expect(hrefs('.door-links a')).toEqual([
      '/city/dothan-al/briefing',
      '/city/tifton-ga/briefing',
    ]);
    expect(hrefs('.town-links a')).not.toContain('/city/adel-ga/briefing');
    expect(hrefs('.town-links a')).toContain('/city/dothan-al/briefing');
  });

  it('orders towns by distance only after the visitor chooses location', async () => {
    load([
      community('far', 'Albany', { lat: 34, lng: -84 }),
      community('near', 'Zebulon', { lat: 31, lng: -83 }),
      community('unknown', 'Unlocated'),
    ]);
    const original = Object.getOwnPropertyDescriptor(navigator, 'geolocation');
    const locate = jest.fn((success) =>
      success({ coords: { latitude: 31, longitude: -83 } })
    );
    Object.defineProperty(navigator, 'geolocation', {
      configurable: true,
      value: { getCurrentPosition: locate },
    });
    try {
      await renderComponent();
      expect(locate).not.toHaveBeenCalled();
      q('.location-action button').click();
      fixture.detectChanges();
      expect(hrefs('.town-main')).toEqual([
        '/city/zebulon-ga',
        '/city/albany-ga',
        '/city/unlocated-ga',
      ]);
      expect(root().textContent).toContain('Closest towns first');
      typeQuery('Albany');
      expect(hrefs('.town-main')).toEqual(['/city/albany-ga']);
    } finally {
      if (original) Object.defineProperty(navigator, 'geolocation', original);
      else delete (navigator as any).geolocation;
    }
  });

  it('keeps town search usable when location is denied', async () => {
    load([community('1', 'Tifton')]);
    const original = Object.getOwnPropertyDescriptor(navigator, 'geolocation');
    Object.defineProperty(navigator, 'geolocation', {
      configurable: true,
      value: {
        getCurrentPosition: (_success: any, failure: any) =>
          failure({ code: 1 }),
      },
    });
    try {
      await renderComponent();
      q('.location-action button').click();
      fixture.detectChanges();
      expect(root().textContent).toContain('Location was not shared');
      typeQuery('Tifton');
      expect(hrefs('.town-main')).toEqual(['/city/tifton-ga']);
    } finally {
      if (original) Object.defineProperty(navigator, 'geolocation', original);
      else delete (navigator as any).geolocation;
    }
  });

  it('shows an empty locality set with a contact link only after a successful empty response', async () => {
    load([]);
    await renderComponent();

    expect(root().textContent).toContain('No localities available yet.');
    expect(root().textContent).not.toContain('Localities could not be loaded');
    expect(root().querySelector('.error-state')).toBeNull();
    expect(hrefs('.picker-missing a')).toEqual(['/contact']);
  });

  it('distinguishes an unavailable locality API from an empty supported set', async () => {
    jest
      .spyOn(communityService, 'getCommunities')
      .mockRejectedValue(new Error('offline'));
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    await renderComponent();

    expect(root().textContent).toContain('Localities could not be loaded');
    expect(root().textContent).not.toContain('No localities available yet.');
    expect(root().querySelector('.error-state')).not.toBeNull();
  });

  it('renders the hero copy, one h1 and no account CTA in the hero', async () => {
    load([community('1', 'Tifton')]);
    await renderComponent();

    expect(root().querySelectorAll('h1')).toHaveLength(1);
    expect(q('h1.hero-title').textContent).toContain(
      'A place for the places you call home.'
    );
    const hero = q('.hero-copy');
    expect(hero.textContent).toContain('Early access');
    expect(hero.textContent).toContain('Find your town');
    expect(hero.textContent).toContain('Browse local classifieds');
    expect(hero.querySelector('a[href="/register"]')).toBeNull();
  });

  it('lists town cards with quick links and Daylight only when linked', async () => {
    load([
      community('1', 'Tifton', { localitySlug: 'tifton-ga' }),
      community('2', 'Other'),
    ]);
    await renderComponent();

    const rows = root().querySelectorAll('article.town');
    expect(rows).toHaveLength(2);
    const [other, tifton] = Array.from(rows);
    expect(
      Array.from(tifton.querySelectorAll('a')).map((a) =>
        a.getAttribute('href')
      )
    ).toEqual([
      '/city/tifton-ga',
      '/city/tifton-ga/classifieds',
      '/city/tifton-ga/businesses',
      '/city/tifton-ga/briefing',
    ]);
    expect(other.querySelector('a[href$="/briefing"]')).toBeNull();
    expect(other.querySelector('.town-badge')).toBeNull();
    expect(tifton.querySelector('.town-badge')?.textContent).toContain(
      'Daylight'
    );
    expect(q('a[href="/cities"]').textContent).toContain(
      'See every town on the map'
    );
  });

  it('shows a photo for towns with an image and a fallback tile otherwise', async () => {
    load([
      community('1', 'Adel', { imageUrl: 'http://img.test/adel.jpg' }),
      community('2', 'Nashville'),
    ]);
    await renderComponent();

    const [adel, nashville] = Array.from(
      root().querySelectorAll('article.town')
    );
    const img = adel.querySelector<HTMLImageElement>('img.town-image');
    expect(img?.getAttribute('src')).toBe('http://img.test/adel.jpg');
    expect(img?.getAttribute('alt')).toBe('');
    expect(nashville.querySelector('img')).toBeNull();
    expect(q('.town-fallback', nashville).textContent).toContain('N');
    expect(q('.town-fallback', nashville).getAttribute('aria-hidden')).toBe(
      'true'
    );
    expect(q('.hero-visual').getAttribute('aria-hidden')).toBe('true');
    expect(root().querySelectorAll('.hero-visual img')).toHaveLength(1);
  });

  it('shows themed hero tiles when no town has a photo', async () => {
    load([community('1', 'Adel')]);
    await renderComponent();

    expect(root().querySelectorAll('.hero-tile')).toHaveLength(3);
    expect(root().querySelectorAll('.hero-visual img')).toHaveLength(0);
  });

  it('places the town section directly after the hero', async () => {
    load([community('1', 'Adel')]);
    await renderComponent();

    const towns = q('section.towns');
    expect(towns.previousElementSibling?.classList).toContain('hero');
    expect(q('#towns-heading').textContent).toContain('Towns on Towne Square');
    expect(towns.getAttribute('aria-labelledby')).toBe('towns-heading');
    expect(root().querySelector('.hero #town-search')).toBeNull();
  });

  it('shows at most six towns and filters by name or admin area', async () => {
    load([
      community('1', 'Alpha'),
      community('2', 'Bravo'),
      community('3', 'Charlie'),
      community('4', 'Delta'),
      community('5', 'Echo'),
      community('6', 'Foxtrot'),
      community('7', 'Golf', { adminArea: 'FL' }),
    ]);
    await renderComponent();

    expect(root().querySelectorAll('article.town')).toHaveLength(6);
    expect(q('.picker-count').textContent).toContain('Showing 6 of 7');

    typeQuery('golf');
    expect(root().querySelectorAll('article.town')).toHaveLength(1);
    typeQuery('fl');
    expect(q('.town-name').textContent).toContain('Golf');
    typeQuery('zzz');
    expect(root().querySelectorAll('article.town')).toHaveLength(0);
    expect(q('.picker-count').textContent).toContain('No towns match');
    expect(hrefs('.picker-missing a')).toEqual(['/contact']);
  });

  it('labels the search and announces the count politely', async () => {
    load([community('1', 'Tifton')]);
    await renderComponent();

    expect(q('label[for="town-search"]').textContent).toContain(
      'Search towns and neighborhoods'
    );
    expect(q('.picker-count').getAttribute('aria-live')).toBe('polite');
  });

  it('switches main town links to classifieds mode from the hero button', async () => {
    load([community('1', 'Tifton')]);
    await renderComponent();

    expect(hrefs('.town-main')).toEqual(['/city/tifton-ga']);

    const buttons = root().querySelectorAll<HTMLButtonElement>(
      '.hero-actions button'
    );
    buttons[1].click();
    fixture.detectChanges();

    expect(component.mode()).toBe('classifieds');
    expect(hrefs('.town-main')).toEqual(['/city/tifton-ga/classifieds']);
    expect(document.activeElement).toBe(q('#town-search'));
  });

  it('sends the classifieds and businesses doors to the town picker', async () => {
    load([community('1', 'Tifton')]);
    await renderComponent();
    document.body.appendChild(root());

    const doorButtons =
      root().querySelectorAll<HTMLButtonElement>('.door-action');
    expect(doorButtons).toHaveLength(2);

    doorButtons[0].click();
    fixture.detectChanges();
    expect(component.mode()).toBe('classifieds');
    expect(document.activeElement).toBe(q('#town-search'));

    doorButtons[1].click();
    fixture.detectChanges();
    expect(component.mode()).toBe('town');
    expect(hrefs('.town-main')).toEqual(['/city/tifton-ga']);
    root().remove();
  });

  it('focuses the town search from the primary hero button', async () => {
    load([community('1', 'Tifton')]);
    await renderComponent();
    document.body.appendChild(root());

    q('.hero-actions button').click();

    expect(document.activeElement).toBe(q('#town-search'));
    root().remove();
  });

  it('links Daylight briefings only for linked towns', async () => {
    load([
      community('1', 'Tifton', { localitySlug: 'tifton-ga' }),
      community('2', 'Other'),
    ]);
    await renderComponent();

    expect(hrefs('.door-links a')).toEqual(['/city/tifton-ga/briefing']);
    expect(q('.door-links').textContent).not.toContain('Other');
  });

  it('hides the Daylight town list when no town is linked', async () => {
    load([community('2', 'Other')]);
    await renderComponent();

    expect(root().querySelector('.door-links')).toBeNull();
    expect(root().textContent).toContain(
      "Daylight is independent and isn't affiliated with any government."
    );
  });

  it('renders the doors, connected copy, sister app and closing CTAs', async () => {
    load([]);
    await renderComponent();

    const headings = Array.from(root().querySelectorAll('h2')).map((h) =>
      h.textContent.trim()
    );
    expect(headings).toEqual(
      expect.arrayContaining([
        'Start with what you need',
        'A more connected local life',
        'Good communities start with showing up.',
      ])
    );
    expect(root().textContent).toContain('Buy, sell, give away');
    expect(root().textContent).toContain('Find local businesses');
    expect(root().textContent).toContain('Daylight preview');
    expect(root().textContent).toContain('Check the edition date and sources');
    expect(root().textContent).toContain('Live near. Visit often.');

    const sister = q('hai-sister-app');
    expect(sister.textContent).toContain(
      'Your world is bigger than your neighborhood'
    );
    expect(sister.textContent).toContain('Visit Optimistic Tanuki');

    const closing = q('.closing');
    expect(q('a[href="/cities"]', closing).textContent).toContain(
      'Find your Towne Square'
    );
    expect(q('a[href="/register"]', closing).textContent).toContain(
      'Create an account'
    );
  });

  it('keeps removed marketing blocks out of the page', async () => {
    load([]);
    await renderComponent();

    for (const selector of [
      '.carousel-controls',
      '.hero-trust-strip',
      '.hero-badge',
      '.feature-card',
      '.steps',
    ]) {
      expect(root().querySelector(selector)).toBeNull();
    }
    expect(root().textContent).not.toMatch(/HAI/);
  });

  it('draws colour from theme tokens, not literals', () => {
    const styles = readFileSync(
      join(__dirname, 'landing.component.scss'),
      'utf8'
    );

    expect(styles).toContain('var(--on-primary');
    expect(styles).not.toMatch(/color:\s*(white|#fff)\s*;/i);
    expect(styles).not.toMatch(/rgba?\(/);
    expect(styles).not.toMatch(/#[0-9a-f]{3,8}\b/i);
  });
});

it('keeps town and classifieds links without promoting a disabled directory', async () => {
  await TestBed.configureTestingModule({
    imports: [LandingComponent, RouterTestingModule, HttpClientTestingModule],
    providers: [CommunityService, { provide: API_BASE_URL, useValue: '' }],
  }).compileComponents();
  const service = TestBed.inject(CommunityService);
  jest
    .spyOn(service, 'getCommunities')
    .mockResolvedValue([community('1', 'Tifton')] as never);
  jest.spyOn(service, 'getPublishedCities').mockResolvedValue([]);
  const fixture = TestBed.createComponent(LandingComponent);
  fixture.detectChanges();
  await fixture.whenStable();
  fixture.detectChanges();
  expect(
    fixture.nativeElement.querySelector('a[href$="/classifieds"]')
  ).toBeTruthy();
  expect(
    fixture.nativeElement.querySelector('a[href$="/businesses"]')
  ).toBeNull();
  expect(fixture.nativeElement.textContent).not.toContain(
    'Find local businesses'
  );
});
