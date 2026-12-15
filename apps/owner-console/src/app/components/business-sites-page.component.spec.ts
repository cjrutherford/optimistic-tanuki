import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Observable, of, throwError } from 'rxjs';
import {
  DiscoveredWorkspace,
  WorkspaceDiscoveryApiService,
} from '@optimistic-tanuki/app-config-data-access';
import { BusinessSitesPageComponent } from './business-sites-page.component';

interface WorkspaceApiDouble {
  list: jest.Mock<Observable<DiscoveredWorkspace[]>, []>;
}

const workspace = (
  slug: string,
  kind: DiscoveredWorkspace['kind'] = 'business-site'
): DiscoveredWorkspace => ({
  workspaceId: `id-${slug}`,
  kind,
  slug,
  displayName: `Shop ${slug}`,
  appScope: kind,
  status: 'active',
});

describe('BusinessSitesPageComponent', () => {
  let api: WorkspaceApiDouble;

  function create() {
    TestBed.configureTestingModule({
      imports: [BusinessSitesPageComponent],
      providers: [
        provideRouter([]),
        { provide: WorkspaceDiscoveryApiService, useValue: api },
      ],
    });
    const fixture = TestBed.createComponent(BusinessSitesPageComponent);
    fixture.detectChanges();
    return fixture;
  }

  beforeEach(() => {
    api = {
      list: jest.fn(() =>
        of([workspace('bakery'), workspace('garden', 'community')])
      ),
    };
  });

  it('lists the owner workspaces and filters them', () => {
    const page = create().componentInstance;
    expect(page.rows()).toHaveLength(2);
    page.query.set('bak');
    expect(page.rows()?.map((w) => w.slug)).toEqual(['bakery']);
  });

  it('offers the catalog for a business site, with its slug', () => {
    const fixture = create();
    fixture.componentInstance.select(workspace('bakery'));
    fixture.detectChanges();
    const link = fixture.nativeElement.querySelector(
      '.actions a'
    ) as HTMLAnchorElement;
    expect(link.textContent).toContain('Open catalog');
    expect(link.getAttribute('href')).toContain('slug=bakery');
    expect(
      fixture.nativeElement
        .querySelector('a[href*="/store/products"]')
        .getAttribute('href')
    ).toContain('slug=bakery');
  });

  it('does not offer a catalog for a community', () => {
    const fixture = create();
    fixture.componentInstance.select(workspace('garden', 'community'));
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.actions')).toBeNull();
  });

  it('shows an error rather than an empty list when loading fails', () => {
    api.list.mockReturnValue(throwError(() => new Error('x')));
    const page = create().componentInstance;
    expect(page.error()).toBe('Could not load your business sites.');
    expect(page.rows()).toBeNull();
  });
});
