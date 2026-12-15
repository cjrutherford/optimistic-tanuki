import { of, throwError } from 'rxjs';
import { DEFAULT_APP_REGISTRY } from '@optimistic-tanuki/app-registry-backend';
import { AppRegistryService } from './app-registry.service';

describe('AppRegistryService', () => {
  const browserPlatformId = 'browser' as any;
  const serverPlatformId = 'server' as any;

  it('keeps shipped display names aligned across local and production sources', () => {
    const expected = new Map([
      ['business-site', 'Open for Business'],
      ['marketing-generator', 'Signal Foundry'],
      ['video-platform', 'Signal House'],
      ['opportunity-compass', 'Opportunity Compass'],
    ]);
    const production = require('../../../../k8s/base/config/app-registry.json');
    for (const registry of [
      DEFAULT_APP_REGISTRY,
      require('./default-registry.json'),
      require('../../../../e2e/app-registry.e2e.json'),
      production,
    ]) {
      for (const [id, name] of expected) {
        const entry = registry.apps.find(
          (a: { appId: string }) => a.appId === id
        );
        if (id === 'marketing-generator' && !entry && registry === production)
          continue;
        expect(entry?.name).toBe(name);
      }
    }
  });
  it('uses the generated registry JSON as the build-time fallback', () => {
    expect(DEFAULT_APP_REGISTRY.apps.map((app) => app.appId)).toContain('hai');
    expect(DEFAULT_APP_REGISTRY.apps.map((app) => app.appId)).toContain(
      'system-configurator'
    );
    expect(DEFAULT_APP_REGISTRY.apps.map((app) => app.appId)).toContain(
      'business-site'
    );
  });

  it('loads the runtime registry on service creation', () => {
    const http = {
      get: jest.fn().mockReturnValue(
        of({
          success: true,
          data: DEFAULT_APP_REGISTRY,
        })
      ),
    };

    new AppRegistryService(
      http as any,
      '/api/registry/apps',
      300000,
      browserPlatformId
    );

    expect(http.get).toHaveBeenCalledWith('/api/registry/apps');
  });

  it('polls the runtime registry on the configured refresh interval', () => {
    jest.useFakeTimers();
    const http = {
      get: jest.fn().mockReturnValue(
        of({
          success: true,
          data: DEFAULT_APP_REGISTRY,
        })
      ),
    };

    const service = new AppRegistryService(
      http as any,
      '/api/registry/apps',
      1000,
      browserPlatformId
    );

    expect(http.get).toHaveBeenCalledTimes(1);

    jest.advanceTimersByTime(1000);

    expect(http.get).toHaveBeenCalledTimes(2);

    service.ngOnDestroy();
    jest.useRealTimers();
  });

  it('does not poll when the refresh interval is disabled', () => {
    jest.useFakeTimers();
    const http = {
      get: jest.fn().mockReturnValue(
        of({
          success: true,
          data: DEFAULT_APP_REGISTRY,
        })
      ),
    };

    new AppRegistryService(
      http as any,
      '/api/registry/apps',
      0,
      browserPlatformId
    );

    jest.advanceTimersByTime(5000);

    expect(http.get).toHaveBeenCalledTimes(1);

    jest.useRealTimers();
  });

  it('returns bundled apps when the runtime registry is unavailable', (done) => {
    const service = new AppRegistryService(
      {
        get: jest.fn().mockReturnValue(throwError(() => new Error('offline'))),
      } as any,
      '/api/registry/apps',
      300000,
      browserPlatformId
    );

    service.getAllApps().subscribe((apps) => {
      expect(apps.map((app) => app.appId)).toContain('hai');
      expect(apps.map((app) => app.appId)).toContain('system-configurator');
      expect(apps.map((app) => app.appId)).toContain('business-site');
      done();
    });
  });

  it('uses runtime registry data when the gateway returns it', (done) => {
    const service = new AppRegistryService(
      {
        get: jest.fn().mockReturnValue(
          of({
            success: true,
            data: {
              ...DEFAULT_APP_REGISTRY,
              apps: [
                {
                  ...DEFAULT_APP_REGISTRY.apps[0],
                  appId: 'runtime-app',
                  name: 'Runtime App',
                },
              ],
            },
          })
        ),
      } as any,
      '/api/registry/apps',
      300000,
      browserPlatformId
    );

    service.getApp('runtime-app').subscribe((app) => {
      expect(app?.name).toBe('Runtime App');
      done();
    });
  });

  it('generates app URLs with path and query params', () => {
    const service = new AppRegistryService(
      { get: jest.fn() } as any,
      '/api/registry/apps',
      300000,
      serverPlatformId
    );

    expect(
      service.getAppUrl('system-configurator', '/build/new', {
        source: 'hai',
      })
    ).toBe('http://localhost:8091/build/new?source=hai');
  });

  it('returns "/" from getAppUrl when the app id is unknown', () => {
    const service = new AppRegistryService(
      { get: jest.fn() } as any,
      '/api/registry/apps',
      300000,
      serverPlatformId
    );
    expect(service.getAppUrl('nonexistent-app')).toBe('/');
  });

  it('finds an app by domain or a matching uiBaseUrl substring', (done) => {
    const service = new AppRegistryService(
      {
        get: jest
          .fn()
          .mockReturnValue(of({ success: true, data: DEFAULT_APP_REGISTRY })),
      } as any,
      '/api/registry/apps',
      300000,
      browserPlatformId
    );

    service.getAppByDomain('localhost').subscribe((app) => {
      expect(app).not.toBeNull();
      service.getAppByDomain('no-such-domain.invalid').subscribe((missing) => {
        expect(missing).toBeNull();
        done();
      });
    });
  });

  it('filters apps by visibility for getPublicApps and getInternalApps', (done) => {
    const service = new AppRegistryService(
      {
        get: jest.fn().mockReturnValue(
          of({
            success: true,
            data: {
              ...DEFAULT_APP_REGISTRY,
              apps: [
                {
                  ...DEFAULT_APP_REGISTRY.apps[0],
                  appId: 'pub',
                  visibility: 'public',
                },
                {
                  ...DEFAULT_APP_REGISTRY.apps[0],
                  appId: 'internal',
                  visibility: 'internal',
                },
              ],
            },
          })
        ),
      } as any,
      '/api/registry/apps',
      300000,
      browserPlatformId
    );

    service.getPublicApps().subscribe((pub) => {
      expect(pub.map((a) => a.appId)).toEqual(['pub']);
      service.getInternalApps().subscribe((internal) => {
        expect(internal.map((a) => a.appId)).toEqual(['internal']);
        done();
      });
    });
  });

  it('refresh() re-triggers the registry fetch and returns the latest data', (done) => {
    const http = {
      get: jest
        .fn()
        .mockReturnValue(of({ success: true, data: DEFAULT_APP_REGISTRY })),
    };
    const service = new AppRegistryService(
      http as any,
      '/api/registry/apps',
      300000,
      browserPlatformId
    );

    service.refresh().subscribe(() => {
      expect(http.get).toHaveBeenCalledTimes(2);
      done();
    });
  });

  it('isAppAccessible and getAppSync report against the last-fetched registry', (done) => {
    const service = new AppRegistryService(
      {
        get: jest
          .fn()
          .mockReturnValue(of({ success: true, data: DEFAULT_APP_REGISTRY })),
      } as any,
      '/api/registry/apps',
      300000,
      browserPlatformId
    );

    service.getAllApps().subscribe(() => {
      expect(service.isAppAccessible('hai')).toBe(true);
      expect(service.isAppAccessible('does-not-exist')).toBe(false);
      expect(service.getAppSync('hai')?.appId).toBe('hai');
      expect(service.getAppSync('does-not-exist')).toBeNull();
      done();
    });
  });
});
