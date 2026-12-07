export const STATOCYST_URL_MAX_LENGTH = 2048;

/**
 * A library URL must be an absolute http(s) URL with a host and no embedded
 * credentials (`https://user:pass@host`), which would smuggle a secret past
 * the no-secrets rule.
 */
export function isValidLibraryUrl(value: unknown): value is string {
  if (typeof value !== 'string' || value.length === 0) {
    return false;
  }
  if (value.length > STATOCYST_URL_MAX_LENGTH) {
    return false;
  }
  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    return false;
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return false;
  }
  if (!parsed.hostname) {
    return false;
  }
  return parsed.username === '' && parsed.password === '';
}
