import type { BrandProfile } from '../types';

export const palettes = [
  {
    label: 'Foundry (default)',
    primaryColor: '#f59e0b',
    secondaryColor: '#111827',
    accentColor: '#34d399',
  },
  {
    label: 'Coastal',
    primaryColor: '#69d4e3',
    secondaryColor: '#053654',
    accentColor: '#ff775f',
  },
  {
    label: 'Orchard',
    primaryColor: '#dfdf91',
    secondaryColor: '#183f30',
    accentColor: '#ed9363',
  },
  {
    label: 'Plum',
    primaryColor: '#ecc5ee',
    secondaryColor: '#412452',
    accentColor: '#eb4779',
  },
  {
    label: 'Monochrome',
    primaryColor: '#ededed',
    secondaryColor: '#181818',
    accentColor: '#888888',
  },
];
export const colorFields = [
  { key: 'primaryColor', label: 'Primary' },
  { key: 'secondaryColor', label: 'Secondary' },
  { key: 'accentColor', label: 'Accent' },
] as const;
export const validColor = (value: string) => /^#[0-9a-f]{6}$/i.test(value);
export function campaignColors(brand: BrandProfile) {
  const get = (key: (typeof colorFields)[number]['key']) =>
    validColor(brand[key]) ? brand[key] : palettes[0][key];
  const primary = get('primaryColor'),
    secondary = get('secondaryColor'),
    detail = get('accentColor');
  return brand.treatment === 'bold'
    ? { primary: secondary, dark: primary, detail }
    : { primary, dark: secondary, detail };
}
export function contrast(color: string) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const channel = parseInt(color.slice(i, i + 2), 16) / 255;
    return channel <= 0.04045
      ? channel / 12.92
      : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.179 ? '#000000' : '#ffffff';
}
