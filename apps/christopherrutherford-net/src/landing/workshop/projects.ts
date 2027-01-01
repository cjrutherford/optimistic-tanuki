import type { AppCatalogEntry } from '../app-catalog.data';
import { CASE_STUDIES } from '../case-studies/case-studies.data';

const platform = 'Platforms and infrastructure';
const media = 'Media';
const games = 'Games and creative tools';
const tools = 'AI and developer tools';
const utilities = 'Utilities';
export const families = [platform, media, games, tools, utilities];

interface Project {
  name: string;
  family: string;
  summary: string;
  status: string;
  url?: string;
  demo?: string;
}
const demos: Record<string, string> = {
  'cradle-of-cities': 'https://cjrutherford.github.io/cradle-of-cities/',
  'chronicle-forge': 'https://cjrutherford.github.io/chronicle-forge/',
};
const groups: Record<string, string> = {
  'optimistic-tanuki': platform,
  homestead: platform,
  'channel-loom': media,
  statocyst: media,
  'tuner-daemon': media,
  'quick-rts': games,
  'cradle-of-cities': games,
  'opencode-model-guide': tools,
};
function project(
  repo: string,
  name: string,
  family: string,
  summary: string,
  status = 'Public source'
): Project {
  return {
    name,
    family,
    summary,
    status,
    url: 'https://github.com/cjrutherford/' + repo,
    demo: demos[repo],
  };
}
export const projects: Project[] = [
  ...CASE_STUDIES.map((study) => ({
    name: study.name,
    family: groups[study.id],
    summary: study.tagline + ' · ' + study.stack.join(' / '),
    status: study.releaseHref ? 'Published release' : 'Public source',
    url: study.repoHref,
    demo: demos[study.id],
  })),
  project(
    'chronicle-forge',
    'Chronicle Forge',
    games,
    'Tactical RPG studio and runtime with a playable campaign, The Inheritance of Stars.'
  ),
  project(
    'something-in-the-static',
    'Something in the Static',
    games,
    'A digital companion game that remembers care and encounters across sessions.'
  ),
  project(
    'statocyst-relay-plugin',
    'Statocyst Relay Plugin',
    media,
    'Jellyfin plugin connecting a personal music library to Statocyst Relay.'
  ),
  project(
    'personality-playground-demo',
    'Personality Playground',
    tools,
    'Compare design system themes using the same feed and interface components.'
  ),
  project(
    'winclean',
    'WinClean',
    utilities,
    'Windows cleanup utility with special handling for QuickBooks installations.'
  ),
  {
    name: 'T3 Code',
    family: tools,
    summary:
      'Fixed Antigravity installation in standalone builds without Node.js.',
    url: 'https://github.com/cjrutherford/t3code/commit/43aef1ccad04b49bcff0858124347844d8ef49fe',
    status: 'Fork contribution',
  },
  {
    name: 'Social publishing',
    family: platform,
    summary:
      'Connecting existing publishing identities to shared sign-in and short blog links.',
    status: 'Private project',
  },
  {
    name: 'Home media deployment',
    family: media,
    summary:
      'Managing versions and deployment configuration for self-hosted media services.',
    status: 'Private project',
  },
  {
    name: 'Music relay service',
    family: media,
    summary:
      'Managing remote listening sessions and account access for a companion client.',
    status: 'Private project',
  },
  {
    name: 'Engineering workflow tools',
    family: tools,
    summary:
      'Designing a record of tasks, checkpoints and verification evidence.',
    status: 'Private project',
  },
  {
    name: 'Creature collection game',
    family: games,
    summary:
      'Game state, collection management and desktop installer releases.',
    status: 'Private project',
  },
  {
    name: 'Early prototype',
    family: utilities,
    summary:
      'Initial repository setup. Scope and release details are still private.',
    status: 'Private project',
  },
];

// Keep the full catalog in its own disclosure until someone searches by name or topic.
export function platformMatches(apps: AppCatalogEntry[]): Project[] {
  return apps
    .filter((app) => !projects.some((p) => p.name === app.name))
    .map((app) => ({
      name: app.name,
      family: platform,
      summary: app.tagline,
      status: app.group === 'internalTools' ? 'Internal tool' : 'Platform app',
      url: app.root
        ? 'https://github.com/cjrutherford/optimistic-tanuki/tree/main/' +
          app.root
        : undefined,
    }));
}
