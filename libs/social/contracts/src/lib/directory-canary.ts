/** A canary pairs each public route with its authoritative Social ID.
 * Empty disables publication. Reject ambiguous or malformed scopes at startup. */
export function directoryCanary(
  value?: string
): ReadonlyMap<string, string> | undefined {
  if (!value) return undefined;
  const towns = new Map<string, string>();
  for (const entry of value.split(',')) {
    const match =
      /^([a-z0-9]+(?:-[a-z0-9]+)*)=([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/.exec(
        entry
      );
    if (
      !match ||
      towns.has(match[1]) ||
      [...towns.values()].includes(match[2]) ||
      towns.size >= 2
    )
      throw Error('Invalid directory canary scope');
    towns.set(match[1], match[2]);
  }
  return towns;
}
