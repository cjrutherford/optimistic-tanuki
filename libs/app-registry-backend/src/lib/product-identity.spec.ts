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
