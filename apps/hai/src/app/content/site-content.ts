/**
 * Copy shared by the homepage and the offering pages, so a section reads the
 * same wherever it is rendered.
 */

import type { AudiencePath } from './private-cloud';

export interface ServicePillar {
  icon: string;
  title: string;
  description: string;
}

export interface ManifestoEntry {
  label: string;
  value: string;
}

export interface EngagementStage {
  number: string;
  title: string;
  items: string[];
}

export interface ContactSubject {
  value: string;
  label: string;
}

export const SERVICE_PILLARS: ServicePillar[] = [
  {
    icon: '△',
    title: 'Custom Portals & Workflow Automation',
    description:
      'Booking and client portals, invoicing workflows, and client communication tools that fit the way your team works.',
  },
  {
    icon: '◇',
    title: 'Independent Infrastructure',
    description:
      'Lightweight VPS or on-premises environments with backups, security maintenance, and a clear path to client-controlled infrastructure.',
  },
  {
    icon: '○',
    title: 'Tailored Software',
    description:
      'Task-specific tools, databases, and internal systems built for field-service contractors, professional offices, and growing local businesses.',
  },
];

export const SERVICE_PROOF: string[] = [
  'Keep your customer records and operational data in systems you can export and move, without swearing off useful cloud tools.',
  'Software documented and scoped so the people who run it, not just the people who built it, can keep it going.',
  'Hosting and hardware costs shown at cost and explained, with no invented packages or guarantees.',
];

export const OWNERSHIP_NOTES: string[] = [
  'Backups and security maintenance for lightweight VPS or on-premises mini-server environments.',
  'Client-direct hardware purchasing or cloud resources passed through at cost.',
  'A practical account and hardware path that keeps infrastructure decisions visible to the client.',
];

export const MANIFESTO: ManifestoEntry[] = [
  {
    label: 'Your customer relationships',
    value: 'Keep the interactions and workflows that make your business yours.',
  },
  {
    label: 'Your operational data',
    value: 'Choose how business information is stored, accessed, and moved.',
  },
  {
    label: 'Your infrastructure choices',
    value:
      'Use cloud, VPS, or on-premises resources without surrendering the decision.',
  },
];

export const ENGAGEMENT_STAGES: EngagementStage[] = [
  {
    number: '01',
    title: 'Build the foundation',
    items: [
      'Discovery',
      'Architecture',
      'Configuration or customization',
      'Installation as applicable',
    ],
  },
  {
    number: '02',
    title: 'Maintain and improve',
    items: ['Maintenance', 'Security patches', 'Backups', 'Direct support'],
  },
];

export const PARTNER_BENEFITS: string[] = [
  'White-label delivery for local technology partners',
  'Software engineering and infrastructure support behind your client relationship',
  'Flexible collaboration for MSPs, web agencies, and IT repair shops',
];

export const CONTACT_LEAD = {
  title: "Tell us what you're trying to do.",
  description:
    "You don't need to have the solution figured out. Tell us what you'd like to learn, what's not working, or what you're hoping to build. We'll help identify a sensible next step.",
} as const;

/** Service-area wording (C003). */
export const SERVICE_AREA =
  'On-site in Savannah and South Georgia; remote where the work allows.';

export const CONTACT_SUBJECTS: ContactSubject[] = [
  { value: 'training', label: 'Training or a class' },
  { value: 'technical-support', label: 'Technical support / device help' },
  { value: 'infrastructure', label: 'Independent Infrastructure' },
  { value: 'custom-portal', label: 'Custom Portal & Workflow Automation' },
  { value: 'tailored-software', label: 'Tailored Software' },
  { value: 'partner-inquiry', label: 'Partner Inquiry' },
  { value: 'other', label: 'Something else' },
];

export interface Offering {
  name: string;
  headline: string;
  summary: string;
  route: string;
  linkLabel: string;
}

/** One card per offering on the homepage; the detail lives on each route. */
export const OFFERINGS: Offering[] = [
  {
    name: 'Training',
    headline: 'Learn technology with confidence.',
    summary:
      'One-on-one guidance at your pace, from basic digital skills to taking more control of your devices and data. Quoted before work begins.',
    route: '/training',
    linkLabel: 'Explore training',
  },
  {
    name: 'Technical Support',
    headline: 'Technology help without the runaround.',
    summary:
      'Troubleshooting, setup and moving your files, for homes, small businesses and nonprofits. Scope and charges are agreed before work starts.',
    route: '/technical-support',
    linkLabel: 'Get technical support',
  },
  {
    name: 'Private Cloud',
    headline: 'Your files, on your hardware.',
    summary:
      'Files, photos, media, and backups on hardware you own, set up and supported by people you can call.',
    route: '/private-cloud',
    linkLabel: 'Explore private cloud',
  },
  {
    name: 'Turn-key Appliances',
    headline: 'Servers that stay in your office.',
    summary:
      'Pre-configured on-premises server appliances, with hardware at cost and leasing on request.',
    route: '/turn-key-appliances',
    linkLabel: 'See the appliances',
  },
  {
    name: 'Software Stacks',
    headline: 'Tools matched to your trade.',
    summary:
      'Dedicated hardware paired with custom and vetted open-source software for regional industries.',
    route: '/software-stacks',
    linkLabel: 'Browse the stacks',
  },
  {
    name: 'Custom Software',
    headline: 'Software built around your work.',
    summary:
      'Client portals, workflow automation, and task-specific tools for when off-the-shelf software falls short.',
    route: '/custom-software',
    linkLabel: 'Explore custom software',
  },
  {
    name: 'Support & Migration',
    headline: "Help that doesn't end at install.",
    summary:
      'For the infrastructure we set up with you: moving onto it, then maintenance, security patches, and backups from the people who built it.',
    route: '/how-we-work',
    linkLabel: 'See how we work',
  },
  {
    name: 'Partners',
    headline: 'Capacity for local IT shops.',
    summary:
      'White-label software and infrastructure delivery behind your client relationship.',
    route: '/partners',
    linkLabel: 'Partner with us',
  },
];

export interface Capability {
  title: string;
  description: string;
}

export interface PrivateCloudPath {
  label: string;
  description: string;
  route: string;
}

/** Homepage private-cloud introduction; the detail lives on /private-cloud. */
export const PRIVATE_CLOUD_INTRO = {
  headline: 'A cloud you control.',
  summary:
    'Your own cloud on hardware you own, built from mature open-source software and supported by people nearby.',
} as const;

export const PRIVATE_CLOUD_CAPABILITIES: Capability[] = [
  {
    title: 'Files and photos',
    description:
      'Shared files, photo collections, and documents kept on hardware you own.',
  },
  {
    title: 'Media and backups',
    description:
      'Home media libraries and scheduled backups, set up and checked for you.',
  },
  {
    title: 'Support without lock-in',
    description:
      'Installed and supported by real people, on open-source software you can take with you.',
  },
];

export const PRIVATE_CLOUD_PATHS: PrivateCloudPath[] = [
  {
    label: 'For your home',
    description: 'Photos, files, media, and backups.',
    route: '/private-cloud/home',
  },
  {
    label: 'For organizations',
    description:
      'Faith groups, nonprofits, community groups, and small businesses.',
    route: '/private-cloud/organizations',
  },
];

/** The four homepage entry points, in reading order. */
export const HOME_PATHWAYS: AudiencePath[] = [
  {
    eyebrow: '',
    title: 'Learn',
    message:
      'Build confidence with everyday technology, at your own pace or with personal guidance.',
    audiences: [],
    route: '/training',
    linkLabel: 'Explore training',
  },
  {
    eyebrow: '',
    title: 'Get Help',
    message:
      'Troubleshooting, setup, migrations and ongoing support explained in plain language.',
    audiences: [],
    route: '/technical-support',
    linkLabel: 'Get technical help',
  },
  {
    eyebrow: '',
    title: 'Automate a task',
    message:
      'Entering orders twice? Connect a form to your order list or replace a spreadsheet with a shared tool.',
    audiences: [],
    route: '/custom-software',
    linkLabel: 'Explore custom software',
  },
  {
    eyebrow: '',
    title: 'Store files privately',
    message:
      'Keep photos, documents and backups on equipment you own, with help choosing storage and setting up access.',
    audiences: [],
    route: '/private-cloud',
    linkLabel: 'Compare private cloud options',
  },
];

export const HOME_PATHWAYS_NOTE =
  'We explain the choices, document the work, and aim to leave you more capable—even when you decide to manage things yourself.';
