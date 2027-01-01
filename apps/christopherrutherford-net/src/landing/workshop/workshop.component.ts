import { toSignal } from '@angular/core/rxjs-interop';
import { AppRegistryService } from '@optimistic-tanuki/app-registry';
import { getRegisteredWebAppCatalog } from '../app-catalog.data';
import { FormsModule } from '@angular/forms';
import {
  SelectComponent,
  TextInputComponent,
} from '@optimistic-tanuki/form-ui';

import { projects, families, platformMatches } from './projects';
import {
  AfterViewInit,
  computed,
  signal,
  Component,
  ElementRef,
  HostListener,
  PLATFORM_ID,
  inject,
} from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import {
  StateMessageComponent,
  SectionHeadingComponent,
} from '@optimistic-tanuki/common-ui';

import { landingFragment } from '../section-scroll.service';
import { ProjectGridComponent } from '../project-grid/project-grid.component';
import { SystemsLabComponent } from '../systems-lab/systems-lab.component';

/**
 * Secondary material, collapsed by default. A link to `#systems-lab` or
 * `#platform` opens the matching <details> before scrolling to it.
 */
@Component({
  selector: 'app-workshop',
  imports: [
    FormsModule,
    TextInputComponent,
    SelectComponent,
    StateMessageComponent,
    SectionHeadingComponent,
    SystemsLabComponent,
    ProjectGridComponent,
  ],
  templateUrl: './workshop.component.html',
  styleUrl: './workshop.component.scss',
})
export class WorkshopComponent implements AfterViewInit {
  readonly query = signal('');
  readonly family = signal('');
  readonly options = [
    { value: '', label: 'All categories' },
    ...families.map((label) => ({ label, value: label })),
  ];
  private readonly apps = toSignal(inject(AppRegistryService).getAllApps(), {
    initialValue: [],
  });
  readonly results = computed(() => {
    const term = this.query().trim().toLowerCase();
    const entries = term
      ? [
          ...projects,
          ...platformMatches(getRegisteredWebAppCatalog(this.apps())),
        ]
      : projects;
    return entries.filter(
      (p) =>
        (!this.family() || p.family === this.family()) &&
        [p.name, p.family, p.summary, p.status, p.url?.split('/')[4]]
          .join(' ')
          .toLowerCase()
          .includes(term)
    );
  });
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));

  ngAfterViewInit(): void {
    this.openForHash(true);
  }

  @HostListener('window:hashchange')
  onHashChange(): void {
    this.openForHash(true);
  }

  /** Opens the <details> named by the URL hash, if it is one of ours. */
  openForHash(scroll: boolean): void {
    if (!this.isBrowser) return;
    const id = landingFragment(window.location.hash);
    if (!id) return;
    const target = Array.from(
      this.host.nativeElement.querySelectorAll<HTMLDetailsElement>(
        'details[id]'
      )
    ).find((details) => details.id === id);
    if (!target) return;
    target.open = true;
    if (scroll) {
      target.scrollIntoView();
    }
  }
}
