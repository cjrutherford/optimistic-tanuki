import { RELEASES } from '../releases';
export type CaseStudyTone = 'platform' | 'native' | 'media' | 'appliance';

export interface CaseStudy {
  id: string;
  name: string;
  category: string;
  tagline: string;
  /** At most six items. */
  stack: string[];
  intro: string;
  constraints: string;
  decision: string;
  rationale: string;
  tradeoffs: string;
  evidence: string;
  status: string;
  repoHref: string;
  releaseHref?: string;
  architectureHref?: string;
  featured: boolean;
  logoSrc?: string;
  initials: string;
  imageSrc?: string;
  imageAlt?: string;
  tone: CaseStudyTone;
}

/**
 * Public, source-linked case studies.
 *
 * Every claim here is limited to what the repository, its tests and its
 * release notes show, and is listed in docs/public-claims.md. Do not add
 * adoption, throughput, user or project-count numbers, and do not link to
 * playable media.
 */
export const CASE_STUDIES: CaseStudy[] = [
  {
    id: 'optimistic-tanuki',
    name: 'Optimistic Tanuki',
    category: 'Platform',
    tagline: 'A social network and the platform behind it',
    stack: ['TypeScript', 'Angular', 'NestJS', 'Nx', 'Go', 'Kubernetes'],
    intro:
      'I wanted a place where people could choose what shows up in their feed. As I built more apps, I kept needing the same pieces. Now Towne Square and Forge of Will share sign-in, permissions and messaging with Optimistic Tanuki.',
    constraints:
      'Clients, services and infrastructure move at different speeds, and deployment targets include both Compose and Kubernetes. Not every application is at the same maturity.',
    decision:
      'One Nx workspace with tagged dependency boundaries, shared contract, UI and theme libraries, and a gateway that terminates HTTP, SSE and WebSocket traffic in front of NestJS services on TCP. A Go tool compiles one deployment inventory that Compose, Kubernetes and CI all read.',
    rationale:
      'A single inventory and generated API clients mean drift fails a CI check instead of surfacing in a deployment.',
    tradeoffs:
      'A large monorepo with slow full builds and a transitional boundary allowlist; end-to-end coverage and per-product maturity are uneven.',
    evidence:
      'CI runs migration governance, API-client drift checks, formatting, affected lint, test and build, and the Go inventory tests. Architecture notes document the Nx boundaries and the delivery pipeline.',
    status:
      'Public AGPL repository. Optimistic Tanuki, Towne Square and Forge of Will are publicly deployed. Other applications are in development or used internally.',
    repoHref: 'https://github.com/cjrutherford/optimistic-tanuki',
    architectureHref:
      'https://github.com/cjrutherford/optimistic-tanuki/blob/main/docs/architecture/nx-boundaries.md',
    featured: true,
    initials: 'OT',
    imageSrc: 'assets/images/case-studies/optimistic-tanuki-20270101.webp',
    imageAlt:
      'Optimistic Tanuki early access homepage with a diagram of a personal network',
    tone: 'platform',
  },
  {
    id: 'homestead',
    name: 'Homestead',
    category: 'Appliance',
    tagline: 'A home server you can manage yourself',
    stack: ['Go', 'systemd', 'SQLite', 'Docker Compose', 'Angular', 'Debian'],
    intro:
      'Running your own services shouldn’t require a second career in systems administration. I’m building Homestead so you can install apps and manage updates from a dashboard, with a command line available when things go wrong.',
    constraints:
      'The owner is not a sysadmin, there is no cloud service to fall back on, and the appliance must stay operable with ordinary Linux tools (systemd, Docker Compose, dpkg).',
    decision:
      'A native Go daemon under systemd, with homesteadctl and an Angular dashboard sharing one API, SQLite for operations and audit state, applications as Compose projects, and a separate privileged apply unit that installs only an owner-approved package whose checksums verify against an offline minisign signature.',
    rationale:
      'Standard Linux primitives keep the machine recoverable, and keeping the apply step in its own unit and verifying a signed manifest limits what an update can do.',
    tradeoffs:
      'Release signing is a manual offline owner step, so there is no automated package publication yet.',
    evidence:
      'Go unit tests cover release-signature verification and the Debian updater (exact package, version and architecture checks; fixed dpkg commands), and Python tests cover the package builder. ADRs 025 and 063 and the release-verification notes document the design and deferred work.',
    status:
      'Public source · appliance installation and package signing not independently verified',
    repoHref: 'https://github.com/cjrutherford/homestead',
    architectureHref:
      'https://github.com/cjrutherford/homestead/blob/main/docs/ARCHITECTURE.md',
    featured: true,
    logoSrc: 'assets/images/case-studies/homestead.webp',
    initials: 'H',
    imageSrc: 'assets/images/case-studies/homestead-20270101.webp',
    imageAlt:
      'Homestead catalog showing self-hosted apps including Actual Budget, Audiobookshelf and BookStack',
    tone: 'appliance',
  },
  {
    id: 'channel-loom',
    name: 'ChannelLoom',
    category: 'Media service',
    tagline: 'Your own TV channels',
    stack: ['Rust', 'FFmpeg', 'HLS', 'SQLite', 'Tauri', 'Android TV'],
    intro:
      'Remember turning on the TV just to see what was on? I built ChannelLoom so you can do that with your own media library. Put together a schedule, browse the guide and tune in halfway through a show.',
    constraints:
      'Sources are heterogeneous and some are slow, hardware encoders behave differently from software, and the same server must run on modest hardware.',
    decision:
      'Separate acquisition from playback: a pure, deterministic timeline builder feeds per-channel supervised runtimes that run one FFmpeg process per item and publish HLS segments atomically, while a precache worker copies or proxies upcoming media into an LRU-bounded cache at a capped rate.',
    rationale:
      'Isolating each item in its own process and bounding background I/O keeps a failure or slow source from stalling the live edge, and a slate fallback covers gaps.',
    tradeoffs:
      'More moving parts and disk use, VAAPI is the only hardware path, and the release provides Linux server builds for amd64 and arm64.',
    evidence:
      'CI runs rustfmt, clippy with warnings denied, the Rust workspace tests, Docker, Android TV and desktop builds, and releases are tag-built from the same workflow. The scheduler and engine design are recorded in ADRs 0003 and 0004; Playwright E2E is run manually, not in CI.',
    status: `Published release ${RELEASES['channel-loom'].tag} · ${RELEASES['channel-loom'].date}`,
    repoHref: 'https://github.com/cjrutherford/channel-loom',
    releaseHref: RELEASES['channel-loom'].url,
    architectureHref:
      'https://github.com/cjrutherford/channel-loom/blob/main/docs/adr/0004-engine.md',
    featured: false,
    initials: 'CL',
    imageSrc: 'assets/images/case-studies/channel-loom-20270101.webp',
    imageAlt:
      'ChannelLoom Studio showing five sample channels and their current and upcoming programs',
    tone: 'media',
  },
  {
    id: 'statocyst',
    name: 'Statocyst',
    category: 'Native client',
    tagline: 'A music player for people who own their music',
    stack: [
      'TypeScript',
      'Angular',
      'Electron',
      'libSQL',
      'Kotlin/Media3',
      'Swift',
    ],
    intro:
      'I wanted to take my Jellyfin library with me. The tricky part was getting the player to remember what I was listening to, right down to my place in a track, even if I lost my connection or restarted the app.',
    constraints:
      'Three native runtimes with different lifecycles, and the user’s library may be local files or a self-run Jellyfin server.',
    decision:
      'Shared contracts and a playback and queue core drive an Electron host with an embedded libSQL database and versioned migrations, while Android keeps playback in a native Media3 service and iOS in an AVPlayer service. Music and podcasts keep separate persisted queues.',
    rationale:
      'Persisting state locally, behind typed adapters, lets each platform restore from its own durable state instead of a remote one.',
    tradeoffs:
      'No cross-device sync, and Chromium audio on desktop rather than a native backend, so gapless playback is deferred.',
    evidence:
      'Unit specs cover the queue and playback service, and a local Electron end-to-end test checks real playback, seek, skip, queue edits and restoring the same track and position after a restart. Android Auto and screen-off runtime evidence is recorded in the repository’s evidence folder.',
    status: `Published release ${RELEASES['statocyst'].tag} · ${RELEASES['statocyst'].date}`,
    repoHref: 'https://github.com/cjrutherford/statocyst',
    releaseHref: RELEASES['statocyst'].url,
    architectureHref:
      'https://github.com/cjrutherford/statocyst/blob/main/statocyst-architecture-pack/README.md',
    featured: true,
    logoSrc: 'assets/images/case-studies/statocyst.webp',
    initials: 'S',
    imageSrc: 'assets/images/case-studies/statocyst-player-20270101.webp',
    imageAlt: 'Statocyst desktop player showing the now-playing view',
    tone: 'native',
  },
  {
    id: 'tuner-daemon',
    name: 'TunerDaemon',
    category: 'Media service',
    tagline: 'A program guide and recorder for IPTV',
    stack: ['Node.js', 'TypeScript', 'FFmpeg', 'SQLite', 'Angular', 'Docker'],
    intro:
      'When a stream drops halfway through a movie, I’d like to keep the half I recorded. TunerDaemon handles IPTV playlists and guide data, retries stalled streams and saves the parts it can recover after a restart.',
    constraints:
      'Streams are third-party and unreliable, FFmpeg exit codes are ambiguous, and guide data arrives asynchronously from several sources.',
    decision:
      'Capture each recording in .part segments under an FFmpeg process the service supervises, classify failures to retry only the transient ones, and join the segments into one MP4 at finalization; on boot, stitch any interrupted recording’s existing parts. Stream URLs are resolved from the database when a recording starts.',
    rationale:
      'Segmenting turns a mid-recording failure into a recoverable partial file rather than a lost recording.',
    tradeoffs:
      'Recovery produces partial recordings with a gap rather than seamless ones, and finalization costs an extra concat pass.',
    evidence:
      'Unit tests cover retry classification and backoff, DVR lifecycle policy, recording storage, atomic writes, job queue and series rules; Playwright suites include reliability and stream-stability tests, and the release workflow reruns unit and e2e before publishing a pinned image.',
    status: `Published release ${RELEASES['epg-manager'].tag} · ${RELEASES['epg-manager'].date}`,
    repoHref: 'https://github.com/cjrutherford/epg-manager',
    releaseHref: RELEASES['epg-manager'].url,
    featured: false,
    initials: 'TD',
    imageSrc: 'assets/images/case-studies/tuner-daemon-20270101.webp',
    imageAlt: 'TunerDaemon dashboard showing guide matches for sample channels',
    tone: 'media',
  },
  {
    id: 'quick-rts',
    name: 'Quick-RTS',
    category: 'Game tooling',
    initials: 'RTS',
    tone: 'native',
    featured: true,
    tagline: 'A strategy game editor with a built-in playtest',
    stack: ['Rust', 'WGPU', 'Flutter', 'WebGL2'],
    intro:
      'I wanted to move a few units around on a map and immediately see how the changes played out. Quick-RTS lets you build a scenario and try it from the same editor.',
    decision:
      'Pair a Flutter studio with a Rust renderer. Bind the game canvas directly and exercise the transition into a custom playtest.',
    rationale:
      'The designer can evaluate a change in the running game while the editor owns the controls.',
    constraints:
      'Browser graphics support varies, and CI machines can lack a hardware GPU.',
    tradeoffs:
      'A software adapter makes graphics tests repeatable but cannot establish frame rates on a player’s device.',
    evidence:
      'Canvas and playtest tests run against a software WebGPU adapter in CI. The web build also has a WebGL2 fallback.',
    status: `Published release ${RELEASES['quick-rts'].tag} · ${RELEASES['quick-rts'].date}`,
    repoHref: 'https://github.com/cjrutherford/quick-rts',
    releaseHref: RELEASES['quick-rts'].url,
    imageSrc: 'assets/images/case-studies/quick-rts-20270101.webp',
    imageAlt:
      'Quick-RTS Studio showing units on a snowy map and the properties inspector',
  },
  {
    id: 'opencode-model-guide',
    name: 'OpenCode Model Guide',
    category: 'Developer tooling',
    initials: 'AI',
    tone: 'platform',
    featured: true,
    tagline: 'A guide to the models available in OpenCode',
    stack: ['OpenCode', 'Benchmark data', 'GitHub Actions'],
    intro:
      'Keeping track of which models I could use for free became a project of its own. I built a guide that puts pricing, tool support and benchmark results in one place.',
    decision:
      'Track model availability, cost and agent capabilities alongside benchmark sources and change notes.',
    rationale:
      'I can inspect the evidence behind a recommendation before assigning a task.',
    constraints:
      'A model can appear through several providers with different identifiers.',
    tradeoffs:
      'A score helps narrow the field. It cannot predict whether a particular change will pass review.',
    evidence:
      'The scoring history documents adjustments to agent capability coverage and how benchmark evidence is shown across providers.',
    status: 'Public guide · model availability changes over time',
    repoHref: 'https://github.com/cjrutherford/opencode-model-guide',
    imageSrc: 'assets/images/case-studies/model-guide-20270101.webp',
    imageAlt:
      'OpenCode Model Guide showing free models and the last update date',
  },
  {
    id: 'cradle-of-cities',
    name: 'Cradle of Cities',
    category: 'Simulation',
    initials: 'CC',
    tone: 'appliance',
    featured: true,
    tagline: 'A mythological city builder and campaign editor',
    stack: ['Simulation', 'Campaign editor', 'Publishing'],
    intro:
      'Cradle of Cities is a mythological city builder. I’ve had as much fun making the campaign editor as the game itself. Can a player reach the next island? Are there enough workers to finish a monument? I use the editor to recreate those situations.',
    decision:
      'Use the campaign tools to recreate scenarios and test island routes, civilization rules and monument staffing.',
    rationale:
      'Rebuilding content through the studio exercises the path a creator takes.',
    constraints:
      'Campaigns combine geography, resources and workers across multiple episodes.',
    tradeoffs:
      'Route checks catch broken connections. Balance and pacing still need playtesting.',
    evidence:
      'Campaign recreation tests cover staffing and island routes across the illustrated campaigns.',
    status: 'Public source and browser demo',
    repoHref: 'https://github.com/cjrutherford/cradle-of-cities',
    imageSrc: 'assets/images/case-studies/cradle-20270101.webp',
    imageAlt: 'Cradle of Cities main menu with campaign and city options',
  },
  {
    id: 'something-in-the-static',
    name: 'Something in the Static',
    category: 'Companion game',
    tagline: 'A virtual pet with a strange little world of its own',
    stack: ['JavaScript', 'Canvas', 'Electron'],
    intro:
      'You start with an egg. Tap the glass to warm it, look after what hatches and see how it changes over time. You can start a sanctuary right in your browser without creating an account.',
    decision:
      'Let players start on their own device, with optional Optimistic Tanuki sign-in for sanctuary sync. A canvas habitat shows the companion as it grows.',
    constraints: 'Players can start without an account.',
    rationale:
      'Local play lets a player try the game before choosing whether to sync.',
    tradeoffs:
      'A local sanctuary stays on its original device unless the player sets up sync.',
    evidence:
      'The browser game offers a local start and a sign-in path. The repository documents sanctuary sync and recovery.',
    status: 'Public source and browser game',
    repoHref: 'https://github.com/cjrutherford/something-in-the-static',
    architectureHref:
      'https://github.com/cjrutherford/something-in-the-static/blob/main/docs/sanctuary-sync.md',
    featured: false,
    initials: 'SS',
    tone: 'native',
    imageSrc:
      'assets/images/case-studies/something-in-the-static-20270101.webp',
    imageAlt:
      'A purple crystal egg in the moonlit sanctuary with care, training and exploration controls',
  },
];
