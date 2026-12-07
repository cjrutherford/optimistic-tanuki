/**
 * Statocyst syncs connection details, never credentials. A Jellyfin access
 * token or password stays on the device that owns it. These names are compared
 * case-insensitively with `_` and `-` ignored, so `api_key`, `apiKey` and
 * `API-KEY` are all the same key.
 */
const FORBIDDEN_KEYS: ReadonlySet<string> = new Set([
  'token',
  'accesstoken',
  'apikey',
  'password',
  'secret',
  'authorization',
]);

const normalizeKey = (key: string): string =>
  key.toLowerCase().replace(/[_-]/g, '');

/**
 * Returns the first forbidden key found anywhere in `value` (objects and
 * arrays, any depth), or null when the payload is clean.
 */
export function findForbiddenSecretKey(value: unknown): string | null {
  const seen = new Set<object>();
  const walk = (node: unknown): string | null => {
    if (node === null || typeof node !== 'object') {
      return null;
    }
    if (seen.has(node)) {
      return null;
    }
    seen.add(node);
    if (Array.isArray(node)) {
      for (const item of node) {
        const found = walk(item);
        if (found) return found;
      }
      return null;
    }
    for (const [key, child] of Object.entries(node)) {
      if (FORBIDDEN_KEYS.has(normalizeKey(key))) {
        return key;
      }
      const found = walk(child);
      if (found) return found;
    }
    return null;
  };
  return walk(value);
}
