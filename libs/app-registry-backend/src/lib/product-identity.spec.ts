import {
  DEFAULT_APP_REGISTRY,
  distinctProductListings,
  reviewProductLabels,
  NavigationLink,
} from '../index';
const app = (appId: string, name: string) => ({
  ...DEFAULT_APP_REGISTRY.apps[0],
  appId,
  name,
});
describe('product identity', () => {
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
      require('../../../app-registry/src/lib/default-registry.json'),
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
  it('suggests only known legacy labels and preserves tenant branding and link customizations', () => {
    const apps = [
      app('marketing-generator', 'Marketing Generator'),
      app('business-site', 'My practice'),
      app('video-client', 'Video Platform'),
      app('leads-app', 'Leads App'),
      app('lead-tracker', 'Lead Tracker'),
    ];
    const links: NavigationLink[] = apps.map(({ appId }, i) => ({
      linkId: String(i),
      targetAppId: appId,
      sourceAppId: 'hai',
      type: 'footer',
      label: [
        'Create artwork',
        'Signal Foundry',
        'Video Client',
        'Leads App',
        'Lead Tracker',
      ][i],
    }));
    const suggestions = reviewProductLabels(apps, links);
    expect(suggestions.map((x) => [x.key, x.after])).toEqual([
      ['marketing-generator', 'Signal Foundry'],
      ['video-client', 'Signal House'],
      ['2', 'Signal House'],
      ['leads-app', 'Opportunity Compass'],
      ['3', 'Opportunity Compass'],
    ]);
    expect(apps[0].name).toBe('Marketing Generator');
  });
  it('collapses matching portfolio aliases only for the same standard deployment', () => {
    const a = app('video-client', 'Video Platform'),
      b = app('video-platform', 'Signal House');
    expect(distinctProductListings([a, b])).toEqual([b]);
    for (const patch of [
      { name: 'My studio' },
      { uiBaseUrl: 'https://other.example' },
      { visibility: 'internal' as const },
    ])
      expect(distinctProductListings([{ ...a, ...patch }, b])).toHaveLength(2);
  });
});
