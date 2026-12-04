import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Observable, of, throwError } from 'rxjs';
import {
  ControlCenterService,
  DeploymentHealth,
  ImageInfo,
} from '../services/control-center.service';
import {
  ReleaseHealthPageComponent,
  healthTiles,
} from './release-health-page.component';

interface ControlCenterDouble {
  getDeploymentHealth: jest.Mock<Observable<DeploymentHealth>, []>;
  getImages: jest.Mock<Observable<ImageInfo[]>, []>;
  refreshImages: jest.Mock<Observable<ImageInfo[]>, []>;
}

const image = (
  serviceId: string,
  current: string,
  latest: string
): ImageInfo => ({
  serviceId,
  currentTag: current,
  latestTag: latest,
  updateAvailable: current !== latest,
  registry: 'registry.example.com',
  image: `towne/${serviceId}`,
  pattern: '^\\d+$',
});

const HEALTHY: DeploymentHealth = {
  configStatus: 'current',
  infrastructure: 'compose-up',
  databaseReadiness: 'all-slots-ready',
  secretsHealth: 'all-keys-present',
  lastDeployed: {
    timestamp: '2026-11-20T00:00:00Z',
    tag: '2026.11.2',
    result: 'succeeded',
  },
};

describe('healthTiles', () => {
  it('words each state plainly and flags the unhealthy ones', () => {
    const tiles = healthTiles({
      ...HEALTHY,
      secretsHealth: 'missing-keys',
      lastDeployed: { timestamp: 'x', tag: '2026.11.3', result: 'failed' },
    });
    expect(tiles.map((t) => t.label)).toEqual([
      'Configuration',
      'Infrastructure',
      'Databases',
      'Secrets',
      'Last deploy',
    ]);
    expect(tiles[3]).toEqual({
      label: 'Secrets',
      value: 'Keys missing',
      ok: false,
    });
    expect(tiles[4]).toEqual({
      label: 'Last deploy',
      value: '2026.11.3 failed',
      ok: false,
    });
    expect(tiles[0].ok).toBe(true);
  });

  it('omits the last deploy tile when nothing was deployed', () => {
    expect(healthTiles({ ...HEALTHY, lastDeployed: undefined })).toHaveLength(
      4
    );
  });
});

describe('ReleaseHealthPageComponent', () => {
  let service: ControlCenterDouble;

  function create(): ReleaseHealthPageComponent {
    TestBed.configureTestingModule({
      imports: [ReleaseHealthPageComponent],
      providers: [
        provideRouter([]),
        { provide: ControlCenterService, useValue: service },
      ],
    });
    const fixture = TestBed.createComponent(ReleaseHealthPageComponent);
    fixture.detectChanges();
    return fixture.componentInstance;
  }

  beforeEach(() => {
    service = {
      getDeploymentHealth: jest.fn(() => of(HEALTHY)),
      getImages: jest.fn(() =>
        of([image('gateway', '1', '2'), image('forum', '2', '2')])
      ),
      refreshImages: jest.fn(() => of([image('gateway', '2', '2')])),
    };
  });

  it('loads health and images and counts the outdated ones', () => {
    const page = create();
    expect(page.tiles()).toHaveLength(5);
    expect(page.images()).toHaveLength(2);
    expect(page.outdated()).toBe(1);
  });

  it('filters by name and by updates only', () => {
    const page = create();
    page.query.set('for');
    expect(page.rows()?.map((r) => r.serviceId)).toEqual(['forum']);
    page.query.set('');
    page.updatesOnly.set(true);
    expect(page.rows()?.map((r) => r.serviceId)).toEqual(['gateway']);
  });

  it('replaces the list when the registry is checked again', () => {
    const page = create();
    page.checkForUpdates();
    expect(service.refreshImages).toHaveBeenCalledTimes(1);
    expect(page.outdated()).toBe(0);
    expect(page.refreshing()).toBe(false);
  });

  it('says so, and can retry, when a request fails', () => {
    service.getDeploymentHealth.mockReturnValue(
      throwError(() => new Error('x'))
    );
    service.getImages.mockReturnValue(throwError(() => new Error('x')));
    const page = create();
    expect(page.healthError()).toBe('Could not load the deployment health.');
    expect(page.imagesError()).toBe('Could not load the image versions.');
    expect(page.rows()).toBeNull();
    service.refreshImages.mockReturnValue(throwError(() => new Error('x')));
    page.checkForUpdates();
    expect(page.imagesError()).toBe('The registry could not be checked.');
    expect(page.refreshing()).toBe(false);
  });
});
