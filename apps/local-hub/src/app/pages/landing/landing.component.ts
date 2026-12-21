import {
  DIRECTORY_ENABLED,
  DIRECTORY_CANARY,
} from '../../directory-availability';
import {
  Component,
  computed,
  ElementRef,
  inject,
  OnInit,
  PLATFORM_ID,
  signal,
  viewChild,
} from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { RouterLink } from '@angular/router';
import { HaiSisterAppComponent } from '@optimistic-tanuki/hai-ui';
import {
  ButtonComponent,
  StateMessageComponent,
} from '@optimistic-tanuki/common-ui';
import { nearestTowns, type GeoPoint } from '@optimistic-tanuki/directory-ui';
import { CommunityService, City } from '../../services/community.service';

export type PickerMode = 'town' | 'classifieds';

const MAX_TOWNS = 6;

@Component({
  selector: 'app-landing',
  standalone: true,
  imports: [
    CommonModule,
    RouterLink,
    HaiSisterAppComponent,
    ButtonComponent,
    StateMessageComponent,
  ],
  templateUrl: './landing.component.html',
  styleUrls: ['./landing.component.scss'],
})
export class LandingComponent implements OnInit {
  readonly canary = inject(DIRECTORY_CANARY);
  readonly directoryEnabled = inject(DIRECTORY_ENABLED);
  private communityService = inject(CommunityService);
  private platformId = inject(PLATFORM_ID);
  private origin = signal<GeoPoint | null>(null);
  readonly locationPhase = signal<
    'idle' | 'locating' | 'found' | 'denied' | 'unavailable'
  >('idle');
  readonly locationHeadline = computed(
    () =>
      ({
        idle: 'Show nearby towns first',
        locating: 'Finding your location…',
        found: 'Closest towns first',
        denied: 'Location was not shared',
        unavailable: 'Location is unavailable',
      }[this.locationPhase()])
  );
  readonly locationBody = computed(() =>
    this.locationPhase() === 'found'
      ? 'Distance is calculated in this tab. Towns without coordinates appear last.'
      : 'Use your location to order towns by distance, or search for a town. Your coordinates are not stored or sent to us.'
  );
  private publishedCities = signal<City[]>([]);
  readonly daylightPhase = signal<'loading' | 'ready' | 'failed'>('loading');
  readonly publishedSlugs = computed(
    () => new Set(this.publishedCities().map((city) => city.slug))
  );
  readonly orderedCities = computed(() => {
    const cities = this.cities();
    if (!this.origin()) return cities;
    const ranked = nearestTowns(this.origin(), cities, {
      limit: cities.length,
    });
    const order = new Map(ranked.map((town, index) => [town.slug, index]));
    return [...cities].sort(
      (a, b) =>
        (order.get(a.slug) ?? Infinity) - (order.get(b.slug) ?? Infinity)
    );
  });

  readonly searchInput =
    viewChild<ElementRef<HTMLInputElement>>('townSearchInput');

  cities = signal<City[]>([]);
  loading = signal(true);
  loadError = signal(false);

  query = signal('');
  mode = signal<PickerMode>('town');

  /** Towns matching the query, in the order they were loaded. */
  matchingCities = computed(() => {
    const term = this.query().trim().toLowerCase();
    const all = this.orderedCities();
    if (!term) return all;
    return all.filter((city) =>
      `${city.name} ${city.adminArea}`.toLowerCase().includes(term)
    );
  });

  visibleCities = computed(() => this.matchingCities().slice(0, MAX_TOWNS));

  resultSummary = computed(() => {
    const shown = this.visibleCities().length;
    const total = this.matchingCities().length;
    if (total === 0) return 'No towns match your search.';
    const noun = total === 1 ? 'town' : 'towns';
    return shown < total
      ? `Showing ${shown} of ${total} ${noun}.`
      : `${total} ${noun} found.`;
  });

  /** Up to three town photos for the hero mosaic; empty slots become tiles. */
  heroTiles = computed<string[]>(() => {
    const photos = this.cities()
      .map((city) => city.imageUrl)
      .filter((url): url is string => !!url)
      .slice(0, 3);
    return photos.length ? photos : ['', '', ''];
  });

  daylightCities = computed(() =>
    this.matchingCities().filter((city) => this.publishedSlugs().has(city.slug))
  );
  visibleDaylightCities = computed(() =>
    this.daylightCities().slice(0, MAX_TOWNS)
  );

  useMyLocation(): void {
    if (
      !isPlatformBrowser(this.platformId) ||
      typeof navigator === 'undefined' ||
      !navigator.geolocation
    ) {
      this.locationPhase.set('unavailable');
      return;
    }
    this.locationPhase.set('locating');
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const { latitude: lat, longitude: lng } = position.coords;
        if (
          !Number.isFinite(lat) ||
          !Number.isFinite(lng) ||
          Math.abs(lat) > 90 ||
          Math.abs(lng) > 180
        ) {
          this.locationPhase.set('unavailable');
          return;
        }
        this.origin.set({ lat, lng });
        this.locationPhase.set('found');
      },
      (error) => {
        this.locationPhase.set(error.code === 1 ? 'denied' : 'unavailable');
      },
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 60000 }
    );
  }

  private async loadPublishedCities(cities: City[]): Promise<void> {
    try {
      this.publishedCities.set(
        await this.communityService.getPublishedCities(cities)
      );
      this.daylightPhase.set('ready');
    } catch {
      this.publishedCities.set([]);
      this.daylightPhase.set('failed');
    }
  }

  async ngOnInit(): Promise<void> {
    // Reuse a prior browser grant without opening a permission prompt on load.
    if (
      isPlatformBrowser(this.platformId) &&
      typeof navigator !== 'undefined' &&
      navigator.permissions?.query
    ) {
      void navigator.permissions
        .query({ name: 'geolocation' })
        .then((permission) => {
          if (permission.state === 'granted' && this.locationPhase() === 'idle')
            this.useMyLocation();
        })
        .catch(() => undefined);
    }
    this.loadError.set(false);

    try {
      // Fetch communities once and derive cities from that list to avoid a
      // redundant second HTTP request (getCities() calls getCommunities() internally).
      const communitiesData = await this.communityService.getCommunities();
      const cities =
        this.communityService.getCitiesFromCommunities(communitiesData);
      this.cities.set(cities);
      void this.loadPublishedCities(cities);
    } catch (error) {
      this.loadError.set(true);
      console.error('Failed to load landing data:', error);
    } finally {
      this.loading.set(false);
    }
  }

  onQueryInput(event: Event): void {
    this.query.set((event.target as HTMLInputElement).value);
  }

  townLink(city: City): string[] {
    return this.mode() === 'classifieds'
      ? ['/city', city.slug, 'classifieds']
      : ['/city', city.slug];
  }

  focusTownSearch(): void {
    const input = this.searchInput()?.nativeElement;
    if (!input) return;
    const section = document.getElementById('towns-heading');
    (section ?? input).scrollIntoView?.({
      block: 'start',
      behavior: this.prefersReducedMotion() ? 'auto' : 'smooth',
    });
    input.focus({ preventScroll: true });
  }

  findBusinesses(): void {
    this.mode.set('town');
    this.focusTownSearch();
  }

  browseClassifieds(): void {
    this.mode.set('classifieds');
    this.focusTownSearch();
  }

  setMode(mode: PickerMode): void {
    this.mode.set(mode);
  }

  hideBrokenImage(event: Event): void {
    (event.target as HTMLElement).hidden = true;
  }

  private prefersReducedMotion(): boolean {
    return (
      typeof window !== 'undefined' &&
      !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    );
  }
}
