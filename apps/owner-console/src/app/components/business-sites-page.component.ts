import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { ColDef } from '@optimistic-tanuki/ag-grid-ui';
import {
  DiscoveredWorkspace,
  WorkspaceDiscoveryApiService,
} from '@optimistic-tanuki/app-config-data-access';
import {
  OwnerDataTableComponent,
  OwnerFilterBarComponent,
  OwnerPageHeaderComponent,
} from '@optimistic-tanuki/owner-page-ui';

const KIND_LABELS: Record<DiscoveredWorkspace['kind'], string> = {
  'business-site': 'Business site',
  community: 'Community',
};

const STATUS_LABELS: Record<DiscoveredWorkspace['status'], string> = {
  draft: 'Draft',
  active: 'Live',
  suspended: 'Suspended',
  archived: 'Archived',
};

/**
 * Commerce → Business sites. The workspace list the business configurator
 * opens with: every business site and community the signed-in owner runs.
 * Picking a business site opens its catalog; the visual site designer and
 * first-time site setup stay in the business configurator.
 */
@Component({
  selector: 'app-business-sites-page',
  standalone: true,
  imports: [
    RouterLink,
    OwnerPageHeaderComponent,
    OwnerFilterBarComponent,
    OwnerDataTableComponent,
  ],
  templateUrl: './business-sites-page.component.html',
  styleUrl: './business-sites-page.component.scss',
})
export class BusinessSitesPageComponent implements OnInit {
  private readonly api = inject(WorkspaceDiscoveryApiService);

  readonly workspaces = signal<DiscoveredWorkspace[] | null>(null);
  readonly error = signal<string | null>(null);
  readonly query = signal('');
  readonly selected = signal<DiscoveredWorkspace | null>(null);

  readonly rows = computed(() => {
    const workspaces = this.workspaces();
    if (workspaces === null) return null;
    const query = this.query().trim().toLowerCase();
    return query
      ? workspaces.filter(
          (workspace) =>
            workspace.displayName.toLowerCase().includes(query) ||
            workspace.slug.toLowerCase().includes(query)
        )
      : workspaces;
  });

  readonly columns: ColDef[] = [
    { headerName: 'Name', field: 'displayName', flex: 1 },
    {
      headerName: 'Type',
      width: 160,
      valueGetter: (params) =>
        KIND_LABELS[(params.data as DiscoveredWorkspace).kind],
    },
    { headerName: 'Address name', field: 'slug', flex: 1 },
    {
      headerName: 'Status',
      width: 140,
      valueGetter: (params) =>
        STATUS_LABELS[(params.data as DiscoveredWorkspace).status],
    },
  ];

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.error.set(null);
    this.api.list().subscribe({
      next: (workspaces) => this.workspaces.set(workspaces),
      error: () => this.error.set('Could not load your business sites.'),
    });
  }

  select(workspace: DiscoveredWorkspace): void {
    this.selected.set(workspace);
  }

  kindLabel(workspace: DiscoveredWorkspace): string {
    return KIND_LABELS[workspace.kind];
  }
}
