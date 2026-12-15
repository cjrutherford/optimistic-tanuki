import { assetDefaults, requirements } from './studio-formats';
import { actionUrl } from './export-content';
import { DEFAULT_REQUEST } from './marketing-state.service';
import type { GenerationRequest } from '../types';

export const formats = {
  flyer: {
    label: 'Flyer',
    size: 'US Letter · 8.5 × 11 in',
    width: 2550,
    height: 3300,
  },
  social: {
    label: 'Social post',
    size: 'Square · 1080 × 1080 px',
    width: 1080,
    height: 1080,
  },
  ad: {
    label: 'Digital ad',
    size: 'Landscape · 1200 × 628 px',
    width: 1200,
    height: 628,
  },
  card: {
    label: 'Business card',
    size: '3.5 × 2 in',
    width: 1050,
    height: 600,
  },
  brochure: {
    label: 'Brochure',
    size: 'Tri-fold · US Letter, two sides',
    width: 3300,
    height: 2550,
  },
  poster: { label: 'Poster', size: '11 × 17 in', width: 3300, height: 5100 },
  email: {
    label: 'Email',
    size: 'Subject, message and link',
    width: 1200,
    height: 1500,
  },
};
export type Format = keyof typeof formats;
export const styles = [
  [
    'Editorial',
    '#fff9ec',
    '#152829',
    '#e67c40',
    'Georgia',
    'a still life with soft window light',
  ],
  [
    'Luxury',
    '#211e22',
    '#fff0d0',
    '#bc9961',
    'Georgia',
    'minimal studio still life with dramatic side light',
  ],
  [
    'Bold',
    '#ffdc42',
    '#141414',
    '#fa5729',
    'Arial',
    'high contrast graphic photography',
  ],
  [
    'Minimal',
    '#f5f4ee',
    '#192525',
    '#87b9c2',
    'Arial',
    'quiet composition with generous negative space',
  ],
  [
    'Industrial',
    '#202a31',
    '#f5f7f9',
    '#ff813b',
    'monospace',
    'a detailed documentary photograph with hard shadows',
  ],
  [
    'Neighborhood',
    '#fff1d9',
    '#47251f',
    '#ef7846',
    'Georgia',
    'warm candid neighborhood photography',
  ],
  [
    'Organic',
    '#ebeed6',
    '#143b2c',
    '#a6b77f',
    'Georgia',
    'natural textures and diffuse daylight',
  ],
  [
    'Playful',
    '#fce0ef',
    '#3a1648',
    '#bb9bf7',
    'Trebuchet MS',
    'colorful cut paper collage',
  ],
  [
    'Professional',
    '#eef4ff',
    '#122a4d',
    '#4682dc',
    'Arial',
    'clean realistic workplace photography',
  ],
  [
    'Event',
    '#251649',
    '#ffffff',
    '#e4ff57',
    'Impact',
    'dynamic concert lighting and vivid colors',
  ],
  [
    'Blueprint',
    '#0b1e32',
    '#f2f8f7',
    '#68efce',
    'Arial',
    'precision model photography, deep navy shadows, luminous sea glass and warm copper accents',
  ],
] as const;
export const blueprint = styles.findIndex((style) => style[0] === 'Blueprint');
export const labels = {
  name: 'Business name',
  headline: 'Headline',
  body: 'Details',
  action: 'Call to action',
} as const;
export type Field = keyof typeof labels;
export type Layer = Field | 'photo';
export const blank = (format: Format) => ({
  ...assetDefaults(),
  format,
  name: '',
  brief: '',
  audience: '',
  headline: '',
  body: '',
  action: '',
  link: '',
  caption: '',
  customCaption: false,
  insideLeft: '',
  insideRight: '',
  prompt: '',
  miniatureSeries: false,
  style: 0,
  paper: '#fff9ec',
  ink: '#152829',
  accent: '#e67c40',
  photo: '',
  logo: '',
  zoom: 1,
  x: 0.5,
  y: 0.5,
  size: 1,
  font: '',
  illustrate: true,
  source: '',
  written: false,
});
export type Piece = ReturnType<typeof blank>;
export interface StudioChoices {
  reviewImages?: boolean;
  chosen: Format[];
  write: boolean;
  picture: string;
  selected: number[];
  panel: Layer | 'design' | 'brand' | 'download' | 'match' | 'brief' | 'setup';
  panelKey: number;
  zoom: boolean;
}
export interface Project {
  jobKey?: string;
  review?: {
    direction?: import('./campaign-job').Direction;
    notes: string[];
    images: { format: Format; task: string; prompt?: string }[];
  };
  choices?: StudioChoices;
  approvedAt?: number;
  id: string;
  updated: number;
  pieces: Piece[];
  index: number;
  draft: boolean;
  pending: string;
}
export function requestFor(p: Piece, instruction = ''): GenerationRequest {
  return {
    ...DEFAULT_REQUEST,
    studioFormat: p.format,
    offeringKind: 'custom-app',
    selectedOfferingId: null,
    customers: p.audience || 'People interested in this offer',
    customApp: {
      name: p.name,
      category: '',
      summary: p.brief,
      features: p.insideLeft,
      differentiators: p.insideRight,
      primaryGoal: p.action,
    },
    promotion: p.brief,
    brand: { ...DEFAULT_REQUEST.brand, businessName: p.name },
    channel:
      p.format === 'email' ? 'email' : p.format === 'social' ? 'social' : 'web',
    tone: p.style === 2 ? 'direct' : 'editorial',
    campaignIntent: 'conversion',
    includeAiPolish: true,
    destination: p.link,
    visualDirection: instruction,
  };
}
// Keep the exact approved action once, even when the writer repeats it
// with different punctuation or adds a trailing "now".
export function supportingCopy(
  text: string,
  action: string,
  headline = '',
  link = ''
) {
  const normalize = (s: string) =>
    s
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, ' ')
      .trim()
      .replace(/ now$/, '');
  const cta = normalize(action);
  const booking = /^(book|schedule|reserve)\b/.test(cta);
  return text
    .split(/(?<=[.!?])\s+|\n+/)
    .filter((line) => {
      const value = normalize(line);
      return (
        value &&
        value !== cta &&
        value !== normalize(headline) &&
        line.trim() !== link &&
        !(booking && /^(book|schedule|reserve)\b/.test(value))
      );
    })
    .join(' ');
}
export function socialCaption(text: string, action: string, link: string) {
  return [supportingCopy(text, action, '', link), action, link]
    .filter(Boolean)
    .join('\n');
}
// Editorial prompts are advisory. Repetition or a guarantee can be intentional.
export function editorialReview(piece: Piece, campaign: Piece[]) {
  const notes: string[] = [];
  const normalize = (value: string) =>
    value
      .trim()
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, ' ')
      .trim();
  const headline = normalize(piece.headline);
  const duplicate = campaign.find(
    (v) =>
      v !== piece &&
      v.format !== piece.format &&
      headline &&
      normalize(v.headline) === headline
  );
  if (duplicate)
    notes.push(
      'Same headline as ' +
        formats[duplicate.format].label +
        '. Consider a different opening for this audience.'
    );
  // Review the final wording, including rewrites made after the model review.
  const sentences = (v: Piece) =>
    [
      v.format === 'card' ? '' : v.body,
      v.format === 'social' ? v.caption : '',
      ...(v.format === 'brochure'
        ? [v.insideLeft, v.insideCenter, v.insideRight]
        : []),
    ]
      .flatMap((text) => text.split(/(?<=[.!?])\s+|\n+/))
      .map(normalize)
      .filter(
        (line) =>
          line.split(' ').length >= 5 &&
          ![v.action, v.link, v.name, v.headline].map(normalize).includes(line)
      );
  const lines = new Set(sentences(piece));
  const repeated = campaign.find(
    (v) =>
      v.format !== piece.format && sentences(v).some((line) => lines.has(line))
  );
  if (repeated)
    notes.push(
      'A sentence also appears in ' +
        formats[repeated.format].label +
        '. Check whether this repetition is intentional.'
    );
  const copy = [
    piece.headline,
    piece.format === 'card' ? '' : piece.body,
    piece.caption,
    piece.format === 'brochure' ? piece.insideCenter : '',
  ].join(' ');
  const claim = copy.match(/\b(ensure|guarantee|eliminate|always|never)\b/i);
  if (claim)
    notes.push(
      'Check the promise “' +
        claim[0] +
        '” against the offer before publishing.'
    );
  const vague = copy.match(
    /\b(streamline|seamless|boost|elevate|unlock|empower)\b/i
  );
  if (vague)
    notes.push(
      'Consider replacing “' + vague[0] + '” with a specific task or result.'
    );
  if (
    ['flyer', 'poster', 'social', 'ad'].includes(piece.format) &&
    !piece.link &&
    !piece.website &&
    !piece.phone &&
    !piece.email &&
    !/(https?:|@|\d[\d ().-]{6,})/.test(piece.action)
  )
    notes.push(
      'Check how readers can take the next step. Add a phone number or link if needed.'
    );
  return notes;
}
export function issues(p: Piece) {
  const result: string[] = requirements(p);
  for (const k of Object.keys(labels) as Field[])
    if (k === 'body' && p.format === 'card') continue;
    else if (!p[k].trim()) result.push('Add ' + labels[k].toLowerCase() + '.');
  if (p.format === 'social' && !p.caption.trim())
    result.push('Add a social caption.');
  if (
    p.format === 'brochure' &&
    (!p.insideLeft?.trim() || !p.insideRight?.trim())
  )
    result.push('Complete both inside panels before downloading.');
  if (p.link && !actionUrl(p.link))
    result.push('Use a complete https://, mailto: or tel: link.');
  if (
    /\[(?:insert|your |placeholder|company)|lorem ipsum|\{\{/i.test(
      [
        p.name,
        p.headline,
        p.body,
        p.action,
        p.caption,
        p.back,
        p.insideCenter,
        p.footer,
        p.contact,
        p.preheader,
        p.hashtags,
        p.insideLeft,
        p.insideRight,
      ].join(' ')
    )
  )
    result.push('Replace placeholder text.');
  return result;
}
export function applyStyle(i: number) {
  const [, paper, ink, accent] = styles[i];
  return { style: i, paper, ink, accent, font: '' };
}
export function matching(p: Piece, format: Format): Piece {
  return {
    ...p,
    format,
    variant: 0,
    pending: '',
    bleed: false,
    zoom: 1,
    x: 0.5,
    y: 0.5,
    size: 1,
    caption:
      format === 'social'
        ? [p.headline, p.body, p.action, p.link].filter(Boolean).join('\n')
        : '',
    written: p.written,
    customCaption: false,
  };
}
export function draftText(p: Piece) {
  let brief = p.brief.trim();
  // An explicit call to action already has its own space on the page.
  const trailing = brief.replace(/[.!?]$/, '');
  if (
    p.action.trim() &&
    trailing.endsWith(p.action.trim()) &&
    trailing.length > p.action.trim().length
  ) {
    brief = trailing.slice(0, -p.action.trim().length).trim();
  }
  if (p.name.trim() && brief.startsWith(p.name.trim() + ' ')) {
    const offer = brief
      .slice(p.name.trim().length)
      .trim()
      .replace(/^(?:offers|hosts|provides)\s+/i, '');
    if (offer !== brief.slice(p.name.trim().length).trim()) {
      brief = offer[0].toUpperCase() + offer.slice(1);
    }
  }
  const first = brief.split(/(?<=[.!?])\s+/)[0];
  const dated = brief.match(
    /^(.{3,75}?) on ((?:January|February|March|April|May|June|July|August|September|October|November|December) \d{1,2}.*)$/i
  );
  if (dated && first === brief) return { headline: dated[1], body: dated[2] };
  return first.length <= 82 && first !== brief
    ? { headline: first, body: brief.slice(first.length).trim() }
    : { headline: p.name, body: brief };
}
// The output format belongs in the layout, never in the scene. Asking the
// renderer for a "flyer" or "business card" produces fake printed text.
const framing: Record<Format, string> = {
  flyer:
    'Wide environmental photograph, three-quarter view, the whole scene in one horizontal band',
  card: 'Extreme macro detail, one tactile material, centered vertical crop, shallow depth of field',
  brochure:
    'A view through a frame into the work in progress, layered foreground and background',
  social:
    'Playful overhead scene, surprising scale, bold diagonal movement and a strong central silhouette',
  ad: 'Minimal studio product shot, one visual metaphor isolated in the middle, graphic shadows',
  email:
    'An intimate candid moment with people collaborating, soft sidelight, horizontal composition',
  poster:
    'Monumental low-angle hero shot, dramatic perspective, simple iconic silhouette',
};
// A visual brief names the actual offer before styling it. Do not forward
// destinations or contact details copied into the offer or panel text.
function visualText(value: string) {
  return value
    .replace(/(?:https?:\/\/|www\.)\S+|\S+@\S+|\+?\d[\d ().-]{6,}\d/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export const panelTasks = [
  'body',
  'insideLeft',
  'insideCenter',
  'insideRight',
] as const;
export type ArtPanel = (typeof panelTasks)[number];
export function missingPanels(p: Piece) {
  return p.format === 'brochure'
    ? panelTasks.filter(
        (key) => !p.panelPhotos[key] && p.panelLayouts[key] !== 'text'
      )
    : [];
}
export function panelLabel(key: string) {
  return (
    (
      {
        body: 'fold-in flap',
        insideLeft: 'inside left',
        insideCenter: 'inside center',
        insideRight: 'inside right',
      } as Record<string, string>
    )[key] || key
  );
}

const panelDirection: Record<ArtPanel, string> = {
  body: 'Close detail of the product or service being made, tools and materials in use',
  insideLeft:
    'Before the solution, show a customer struggling with the specific task at a busy workspace',
  insideCenter:
    'Show the solution in use, the most important working parts connected together, overhead view',
  insideRight:
    'Show a person taking the next step with the provider, candid conversational scene',
};
const softwareScene: Record<Format | ArtPanel, string> = {
  flyer:
    'Software developer at a laptop writing code, smartphone beside the keyboard showing the same app as the laptop screen, over the shoulder',
  card: 'Close view of a smartphone running a mobile app with luminous charts, laptop keyboard behind it',
  brochure:
    'Developer demonstrating a custom app to a business owner on a tablet, colorful connected interface panels',
  social:
    'Business owner using a phone app at work, connected floating interface tiles show the task in progress',
  ad: 'A single continuous data path connecting an open web app on a monitor to a mobile app on a phone',
  email:
    'Software designer and client reviewing a tablet prototype together at a small business',
  poster:
    'A large upright phone displaying a custom app with connected visual modules, a person interacting with it',
  body: 'Overhead view of a designer arranging mobile app wireframe cards beside a working tablet',
  insideLeft:
    'Overwhelmed employee manually retyping information from paper forms into multiple computers, stacks of duplicate paperwork',
  insideCenter:
    'One colorful record synchronizing from a tablet to a laptop and smartphone, matching interface tiles joined by glowing lines',
  insideRight:
    'Small business owner in a video meeting with a developer, showing a paper workflow sketch to a laptop camera',
};
export function artPrompt(p: Piece, panel?: ArtPanel) {
  const offer = visualText(p.brief);
  const direction = visualText(p.prompt);
  const custom = direction && !p.miniatureSeries;
  const software =
    /\b(?:software|web apps?|mobile apps?|app development|api integrations?)\b/i.test(
      offer
    );
  const focus = panel ? panelDirection[panel] : framing[p.format];
  const problem = visualText(p.insideLeft);
  const task = panel ? visualText(p[panel]) : problem;
  const context = offer + ' ' + problem;
  const development =
    software &&
    /\b(?:build|custom|develop(?:ment|ers?)?|integrations?|prototype)\b/i.test(
      context
    );
  const orders = /\borders?\b/i.test(context);
  const repeat =
    /\b(?:retyp\w*|duplicate|same|manual\w*|again|repeat\w*)\b/i.test(context);
  const softwareRole = development && !custom;
  let role = softwareRole ? softwareScene[panel || p.format] : focus;
  // A panel should show a concrete moment in the customer's workflow.
  if (softwareRole && panel === 'insideLeft') {
    role = repeat
      ? 'Frustrated clerk surrounded by towering stacks of duplicate ' +
        (orders ? 'order forms and shipping boxes' : 'paper forms') +
        ', typing at a computer'
      : panelDirection.insideLeft;
  }
  if (softwareRole && panel === 'insideCenter' && orders) {
    role =
      'Three connected software dashboards on a laptop, smartphone and tablet, matching teal order forms on every screen, luminous data lines linking the devices';
  }
  if (
    softwareRole &&
    panel === 'insideRight' &&
    !/\b(?:call|meeting|consultation|demo)\b/i.test(task + ' ' + offer)
  ) {
    role = panelDirection.insideRight;
  }
  // Material nouns such as lamps and glass can become the main subject.
  // Keep series styling short, express materials as colors, and name the task once.
  const palette = direction
    .replace(/amber lamps?/gi, 'amber light')
    .replace(/sea glass/gi, 'sea green')
    .replace(/brushed copper/gi, 'copper tones');
  const phrase = (s: string, n: number) =>
    s.length <= n
      ? s
      : s
          .slice(0, n + 1)
          .replace(/\s+\S*$/, '')
          .slice(0, n);
  const treatment = p.miniatureSeries
    ? 'Handcrafted miniature diorama, ' +
      phrase(palette || styles[p.style][5], 62)
    : styles[p.style][5];
  const subject = custom ? direction : offer;
  const offerSummary = offer.split(/(?<=[.!?])\s/)[0];
  const specificPanel = softwareRole && panel && role !== focus;
  if (specificPanel) {
    // A short, concrete scene prevents repeated marketing copy and lighting cues from displacing the subject.
    return [
      role,
      phrase(offerSummary, 56).replace(/[.!?]+$/, ''),
      p.miniatureSeries
        ? 'Handcrafted miniature diorama, ' +
          phrase(palette || styles[p.style][5], 45)
        : styles[p.style][5],
      'no lettering, no logos',
    ].join('. ');
  }
  const finish = '. Centered, no lettering, no logos.';
  const scene = [
    softwareRole
      ? phrase(offerSummary, 80)
      : phrase(subject, custom ? 255 : 125),
    role,
    task && (panel || !custom) ? phrase(task, 55) : '',
    treatment,
  ]
    .filter(Boolean)
    .map((part) => part.replace(/[.,?! ]+$/, ''))
    .join('. ');
  return phrase(scene, 600 - finish.length).replace(/[., ]+$/, '') + finish;
}

// Only offer literal matches. Applying a suggestion is always a separate action.
export function extractBrief(text: string) {
  const name =
    text
      .match(
        /(?:^|\n)(?:business|event|name|organization)\s*:\s*([^\n]{1,100})(?:\n|$)/i
      )?.[1]
      ?.trim() ||
    text
      .trim()
      .match(
        /^([A-Z][\w&'’-]*(?: [A-Z][\w&'’-]*){1,5}) (?=in |offers |fixes |is |repairs |provides |hosts )/
      )?.[1];
  const action = text
    .match(
      /(?:^|[.!?]\s+|\n)((?:Call|Email|Visit|Register|Join|Book|Sign up|RSVP|Contact|Order|Shop|Learn more)\s+[^\n]{1,140}?)(?:[.!?](?=\s|$)|$|\n)/i
    )?.[1]
    ?.trim();
  const phone = action?.match(/^call\s+(\+?[\d(). -]{7,24})/i)?.[1]?.trim();
  const link =
    action?.match(/https:\/\/[^\s]+/i)?.[0] || (phone ? 'tel:' + phone : '');
  return { name, action, link: actionUrl(link) };
}
