import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { ColDef } from '@optimistic-tanuki/ag-grid-ui';
import {
  OwnerDataTableComponent,
  OwnerFilterBarComponent,
  OwnerPageHeaderComponent,
  OwnerStateComponent,
} from '@optimistic-tanuki/owner-page-ui';
import {
  ControlCenterService,
  DeploymentHealth,
  ImageInfo,
} from '../services/control-center.service';

/** One tile of the health strip. */
export interface HealthTile {
  label: string;
  value: string;
  ok: boolean;
}

const HEALTH_WORDS: Record<string, string> = {
  current: 'Up to date',
  'pending-changes': 'Changes waiting to deploy',
  'compose-up': 'Running (compose)',
  'k8s-synced': 'Running (Kubernetes)',
  'not-provisioned': 'Not set up',
  'all-slots-ready': 'All databases ready',
  'missing-secrets': 'Secrets missing',
  'slot-mismatch': 'Database mismatch',
  'all-keys-present': 'All keys present',
  'missing-keys': 'Keys missing',
  'pending-keys': 'Keys pending',
};

const GOOD = new Set([
  'current',
  'compose-up',
  'k8s-synced',
  'all-slots-ready',
  'all-keys-present',
]);

/** Plain-English tiles for a deployment health reply. */
export function healthTiles(health: DeploymentHealth): HealthTile[] {
  const word = (key: string) => HEALTH_WORDS[key] ?? key;
  const tiles: HealthTile[] = [
    {
      label: 'Configuration',
      value: word(health.configStatus),
      ok: GOOD.has(health.configStatus),
    },
    {
      label: 'Infrastructure',
      value: word(health.infrastructure),
      ok: GOOD.has(health.infrastructure),
    },
    {
      label: 'Databases',
      value: word(health.databaseReadiness),
      ok: GOOD.has(health.databaseReadiness),
    },
    {
      label: 'Secrets',
      value: word(health.secretsHealth),
      ok: GOOD.has(health.secretsHealth),
    },
  ];
  if (health.lastDeployed) {
    tiles.push({
      label: 'Last deploy',
      value: `${health.lastDeployed.tag} ${
        health.lastDeployed.result === 'succeeded' ? 'succeeded' : 'failed'
      }`,
      ok: health.lastDeployed.result === 'succeeded',
    });
  }
  return tiles;
}

/**
 * System → Release health. What the setup console showed after a deploy:
 * whether the deployment is healthy and which service images have a newer tag.
 * Read-only; starting a rollout stays on Deployments & OAuth.
 */
@Component({
  selector: 'app-release-health-page',
  standalone: true,
  imports: [
    RouterLink,
    OwnerPageHeaderComponent,
    OwnerFilterBarComponent,
    OwnerDataTableComponent,
    OwnerStateComponent,
  ],
  templateUrl: './release-health-page.component.html',
  styleUrl: './release-health-page.component.scss',
})
export class ReleaseHealthPageComponent implements OnInit {
  private readonly controlCenter = inject(ControlCenterService);

  readonly health = signal<DeploymentHealth | null>(null);
  readonly healthError = signal<string | null>(null);
  readonly images = signal<ImageInfo[] | null>(null);
  readonly imagesError = signal<string | null>(null);
  readonly refreshing = signal(false);
  readonly query = signal('');
  readonly updatesOnly = signal(false);

  readonly tiles = computed(() => {
    const health = this.health();
    return health ? healthTiles(health) : [];
  });

  readonly outdated = computed(
    () => (this.images() ?? []).filter((image) => image.updateAvailable).length
  );

  readonly rows = computed(() => {
    const images = this.images();
    if (images === null) return null;
    const query = this.query().trim().toLowerCase();
    return images.filter(
      (image) =>
        (!this.updatesOnly() || image.updateAvailable) &&
        (!query ||
          image.serviceId.toLowerCase().includes(query) ||
          image.image.toLowerCase().includes(query))
    );
  });

  readonly columns: ColDef[] = [
    { headerName: 'Service', field: 'serviceId', flex: 1 },
    { headerName: 'Running', field: 'currentTag', width: 140 },
    { headerName: 'Newest', field: 'latestTag', width: 140 },
    {
      headerName: 'Status',
      width: 170,
      valueGetter: (params) =>
        (params.data as ImageInfo).updateAvailable
          ? 'Update available'
          : 'Up to date',
    },
    { headerName: 'Image', field: 'image', flex: 1 },
  ];

  ngOnInit(): void {
    this.loadHealth();
    this.loadImages();
  }

  loadHealth(): void {
    this.healthError.set(null);
    this.controlCenter.getDeploymentHealth().subscribe({
      next: (health) => this.health.set(health),
      error: () =>
        this.healthError.set('Could not load the deployment health.'),
    });
  }

  loadImages(): void {
    this.imagesError.set(null);
    this.controlCenter.getImages().subscribe({
      next: (images) => this.images.set(images),
      error: () => this.imagesError.set('Could not load the image versions.'),
    });
  }

  /** Asks the image registry for newer tags. Changes nothing in production. */
  checkForUpdates(): void {
    this.refreshing.set(true);
    this.imagesError.set(null);
    this.controlCenter.refreshImages().subscribe({
      next: (images) => {
        this.images.set(images);
        this.refreshing.set(false);
      },
      error: () => {
        this.imagesError.set('The registry could not be checked.');
        this.refreshing.set(false);
      },
    });
  }

  setUpdatesOnly(event: Event): void {
    this.updatesOnly.set((event.target as HTMLInputElement).checked);
  }
}
