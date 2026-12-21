import { NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { directoryCanary } from '@optimistic-tanuki/social-contracts/directory';

// The same roster applies to every request in a deployment.
let cachedScope: { value: string; ids: Set<string> } | undefined;
function allowedTownIds(value?: string) {
  if (!value) return undefined;
  if (cachedScope?.value !== value) {
    const towns = directoryCanary(value);
    if (!towns) throw new ServiceUnavailableException();
    cachedScope = { value, ids: new Set(towns.values()) };
  }
  return cachedScope.ids;
}

// Only listing, correction and suppression handlers may use this credential.
// The unscoped case is solely for looking up an opaque report receipt.
export function directoryReadSecret(town?: string) {
  const towns = allowedTownIds(process.env.DIRECTORY_CANARY_TOWNS);
  if (!towns)
    return process.env.DIRECTORY_LOCAL_EVALUATION === 'true'
      ? process.env.DIRECTORY_LOCAL_EVALUATION_SECRET
      : undefined;
  if (process.env.DIRECTORY_LOCAL_EVALUATION === 'true')
    throw new ServiceUnavailableException();
  if (town !== undefined && !towns.has(town.toLowerCase()))
    throw new NotFoundException();
  return process.env.DIRECTORY_CANARY_SECRET;
}
