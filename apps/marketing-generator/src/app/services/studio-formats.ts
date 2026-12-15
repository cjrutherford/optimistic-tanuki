import type { Piece, Format } from './studio';
import { actionUrl } from './export-content';

export const sizes = {
  flyer: [
    ['US Letter', 2550, 3300],
    ['A4', 2480, 3508],
    ['Half Letter', 1650, 2550],
  ],
  poster: [
    ['11 × 17 in', 3300, 5100],
    ['12 × 18 in', 3600, 5400],
    ['A3', 3508, 4961],
  ],
  card: [
    ['Horizontal', 1050, 600],
    ['Vertical', 600, 1050],
  ],
  social: [
    ['Instagram square', 1080, 1080],
    ['Instagram portrait', 1080, 1350],
    ['Story', 1080, 1920],
    ['Facebook landscape', 1200, 630],
    ['LinkedIn landscape', 1200, 627],
  ],
  ad: [
    ['Landscape', 1200, 628],
    ['Medium rectangle', 300, 250],
    ['Leaderboard', 728, 90],
    ['Wide skyscraper', 160, 600],
    ['Mobile banner', 320, 50],
  ],
  brochure: [['US Letter tri-fold', 3300, 2550]],
  email: [['Responsive email', 1200, 1500]],
} as const;
export const panels = [
  {
    key: 'body',
    label: 'Fold-in flap',
    hint: 'Give the reader a reason to open the brochure.',
  },
  {
    key: 'back',
    label: 'Back cover',
    hint: 'Where to find you and how to get in touch.',
  },
  { key: 'headline', label: 'Front cover', hint: 'Introduce the offer.' },
  {
    key: 'insideLeft',
    label: 'Inside left',
    hint: 'What does the reader need?',
  },
  {
    key: 'insideCenter',
    label: 'Inside center',
    hint: 'Explain the service and its benefits.',
  },
  {
    key: 'insideRight',
    label: 'Inside right',
    hint: 'How to take the next step.',
  },
] as const;
export const defaultPlacement = [
  'text',
  'text',
  'bottom',
  'text',
  'text',
  'text',
];
export const contacts = {
  contact: 'Contact name',
  role: 'Job title',
  phone: 'Phone',
  email: 'Email address',
  address: 'Address',
  website: 'Website',
};
export const mailing = {
  preheader: 'Preheader',
  footer: 'Sender and mailing address',
  unsubscribe: 'Unsubscribe URL',
};
export const assetDefaults = () => ({
  variant: 0,
  bleed: false,
  qr: false,
  contact: '',
  role: '',
  phone: '',
  email: '',
  address: '',
  website: '',
  back: '',
  insideCenter: '',
  panelPhotos: {} as Record<string, string>,
  panelLayouts: {} as Record<string, string>,
  preheader: '',
  footer: '',
  unsubscribe: '',
  hashtags: '',
  maxKB: '',
  pending: '',
  eventDate: '',
  venue: '',
  event: false,
});
export function dimensions(p: Piece) {
  const [label, width, height] =
    sizes[p.format][p.variant] || sizes[p.format][0];
  return {
    width,
    height,
    label: label + ' · ' + width + ' × ' + height + ' px',
  };
}
export function sizeOptions(format: Format) {
  return sizes[format].map(([name, w, h], i) => ({
    value: String(i),
    label: name + ' · ' + w + ' × ' + h,
  }));
}
export const printFormat = (format: Format) =>
  ['flyer', 'poster', 'brochure', 'card'].includes(format);
export function requirements(p: Piece) {
  const messages: string[] = [];
  if (p.event && (!p.venue.trim() || !p.eventDate.trim()))
    messages.push('Add the event date and venue.');
  if (
    (p.format === 'flyer' || p.format === 'poster') &&
    p.qr &&
    !actionUrl(p.link || p.website)
  )
    messages.push('Add a valid link for the QR code.');
  if (p.format === 'card') {
    if (!p.contact.trim()) messages.push('Add a contact name.');
    if (![p.phone, p.email, p.website].some((s) => s.trim()))
      messages.push('Add a phone number, email or website.');
    if (p.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(p.email))
      messages.push('Check the email address.');
    if (
      p.phone &&
      (!/^\+?[\d ().-]{7,30}$/.test(p.phone) ||
        p.phone.replace(/\D/g, '').length < 7)
    )
      messages.push('Check the phone number.');
    if (
      p.website &&
      (!p.website.startsWith('https://') || !actionUrl(p.website))
    )
      messages.push('Use an HTTPS website.');
    if (p.qr && !actionUrl(p.website || p.link))
      messages.push('Add a valid link for the QR code.');
  }
  if (p.format === 'email') {
    if (!p.preheader.trim() || !p.footer.trim())
      messages.push('Add a preheader and sender footer.');
    if (!actionUrl(p.link)) messages.push('Add an action link.');
    if (!p.unsubscribe.startsWith('https://') || !actionUrl(p.unsubscribe))
      messages.push('Add an HTTPS unsubscribe URL.');
  }
  if (p.format === 'brochure' && (!p.back.trim() || !p.insideCenter.trim()))
    messages.push('Complete the back cover and center panel.');
  if (
    p.format === 'ad' &&
    p.maxKB &&
    (!/^\d+$/.test(p.maxKB) || Number(p.maxKB) < 1)
  )
    messages.push('Use a positive whole number for the kilobyte limit.');
  return messages;
}
export function eventLine(p: Piece) {
  return p.event ? [p.eventDate, p.venue].filter(Boolean).join(' · ') : '';
}

// A flattened image or printed page needs a destination people can read.
export function visibleDestination(p: Piece) {
  const value =
    actionUrl(p.link) ||
    actionUrl(p.website) ||
    p.phone.trim() ||
    p.email.trim();
  const label = value
    .replace(/^(https:\/\/|tel:|mailto:)/i, '')
    .replace(/\/$/, '');
  if (!label || p.action.toLowerCase().includes(label.toLowerCase())) return '';
  if (
    /^tel:/i.test(value) &&
    p.action.replace(/\D/g, '').includes(label.replace(/\D/g, ''))
  )
    return '';
  return label;
}
