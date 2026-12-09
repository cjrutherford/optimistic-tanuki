// The resolver is framework-free and lives in theme-models so non-Angular
// consumers (the gateway's hosted pages) share it; re-exported for theme-lib.
export {
  READABLE_TEXT_RATIO,
  TEXT_TONES,
  fillColorsOver,
  readableOn,
  resolveReadableText,
} from '@optimistic-tanuki/theme-models';
