import type { TunerInstallation } from '@optimistic-tanuki/constants';

/** Only operator-provisioned origins are trusted until owner verification is available. */
export function tunerInstallations(
  raw?: string
): ReadonlyMap<string, TunerInstallation> {
  const callbacks = new Map<string, TunerInstallation>();
  const ids = new Set<string>();
  if (!raw) return callbacks;
  const entries: unknown = JSON.parse(raw);
  if (!Array.isArray(entries))
    throw new Error('Expected a Tuner installation list');
  for (const entry of entries) {
    const { serverId, origin, name, owner } = entry ?? {};
    if (
      ![serverId, origin, name, owner].every(
        (value) =>
          typeof value === 'string' &&
          value.trim() &&
          value === value.trim() &&
          value.length <= 256 &&
          !Array.from(value).some((char) => char.charCodeAt(0) < 32) &&
          !/[\u007f\u202a-\u202e\u2066-\u2069]/u.test(value)
      ) ||
      !/^[a-zA-Z0-9_-]{1,128}$/.test(serverId)
    )
      throw new Error('Invalid Tuner installation');
    const url = new URL(origin);
    const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
    const callback = origin + '/api/auth/ot/callback';
    if (
      url.origin !== origin ||
      !(url.protocol === 'https:' || (local && url.protocol === 'http:')) ||
      ids.has(serverId) ||
      callbacks.has(callback)
    )
      throw new Error('Invalid or duplicate Tuner installation');
    ids.add(serverId);
    callbacks.set(callback, { serverId, origin, name, owner });
  }
  return callbacks;
}

// Bind both approval and redemption to the same trusted installation snapshot.
export function installationBinding(value: TunerInstallation): string {
  return JSON.stringify([
    value.serverId,
    value.origin,
    value.name,
    value.owner,
    value.version,
  ]);
}
