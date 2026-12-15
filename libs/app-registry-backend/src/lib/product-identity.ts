import type { AppRegistration } from './app-registry.types';
import type { NavigationLink } from './navigation.types';

const video = {
  name: 'Signal House',
  previous: ['Video Platform', 'Video Client'],
};
const leads = {
  name: 'Opportunity Compass',
  previous: ['Leads App', 'Lead Tracker'],
};

// Keys identify installations. Display names alone cannot distinguish the
// former business-site label from the current marketing product.
const products = new Map([
  [
    'business-site',
    {
      name: 'Open for Business',
      previous: ['Business Shell', 'Business Site', 'Signal Foundry'],
    },
  ],
  [
    'marketing-generator',
    { name: 'Signal Foundry', previous: ['Marketing Generator'] },
  ],
  ['video-platform', video],
  ['video-client', video],
  ['opportunity-compass', leads],
  ['leads-app', leads],
]);

export interface LabelSuggestion {
  kind: 'app' | 'link';
  key: string;
  target: string;
  before: string;
  after: string;
}

export function reviewProductLabels(
  apps: AppRegistration[],
  links: NavigationLink[]
): LabelSuggestion[] {
  const suggestions: LabelSuggestion[] = [];
  for (const app of apps) {
    const product = products.get(app.appId);
    if (
      !product ||
      (app.name !== product.name && !product.previous.includes(app.name))
    )
      continue;
    if (app.name !== product.name)
      suggestions.push({
        kind: 'app',
        key: app.appId,
        target: app.appId,
        before: app.name,
        after: product.name,
      });
    for (const link of links) {
      if (
        link.targetAppId === app.appId &&
        product.previous.includes(link.label)
      ) {
        suggestions.push({
          kind: 'link',
          key: link.linkId,
          target: app.appId,
          before: link.label,
          after: product.name,
        });
      }
    }
  }
  return suggestions;
}

// Only the portfolio collapses duplicate aliases. Routing, scopes and saved
// registrations retain both IDs, including custom deployments of either ID.
export function distinctProductListings(apps: AppRegistration[]) {
  return apps.filter((app) => {
    const primary =
      app.appId === 'video-client'
        ? 'video-platform'
        : app.appId === 'leads-app'
        ? 'opportunity-compass'
        : undefined;
    if (!primary) return true;
    const product = products.get(primary)!;
    const standard = (name: string) =>
      name === product.name || product.previous.includes(name);
    return !apps.some(
      (other) =>
        other.appId === primary &&
        other.uiBaseUrl === app.uiBaseUrl &&
        other.visibility === app.visibility &&
        standard(other.name) &&
        standard(app.name)
    );
  });
}
