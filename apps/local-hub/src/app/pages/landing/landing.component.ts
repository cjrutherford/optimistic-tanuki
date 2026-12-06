import {
  Component,
  computed,
  ElementRef,
  inject,
  OnInit,
  signal,
  viewChild,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { HaiSisterAppComponent } from '@optimistic-tanuki/hai-ui';
import { CommunityService, City } from '../../services/community.service';

export type PickerMode = 'town' | 'classifieds';

const MAX_TOWNS = 6;

@Component({
  selector: 'app-landing',
  standalone: true,
  imports: [CommonModule, RouterLink, HaiSisterAppComponent],
  templateUrl: './landing.component.html',
  styleUrls: ['./landing.component.scss'],
})
export class LandingComponent implements OnInit {
  private communityService = inject(CommunityService);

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
    const all = this.cities();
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
    this.cities().filter((city) => !!city.localitySlug)
  );

  async ngOnInit(): Promise<void> {
    this.loadError.set(false);

    try {
      // Fetch communities once and derive cities from that list to avoid a
      // redundant second HTTP request (getCities() calls getCommunities() internally).
      const communitiesData = await this.communityService.getCommunities();
      this.cities.set(
        this.communityService.getCitiesFromCommunities(communitiesData)
      );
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
