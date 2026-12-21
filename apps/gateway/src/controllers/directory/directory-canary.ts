import { NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { directoryCanary } from '@optimistic-tanuki/social-contracts/directory';

// Only listing, correction and suppression handlers may use this credential.
// The unscoped case is solely for looking up an opaque report receipt.
export function directoryReadSecret(town?: string) {
  const towns = directoryCanary(process.env.DIRECTORY_CANARY_TOWNS);
  if (!towns)
    return process.env.DIRECTORY_LOCAL_EVALUATION === 'true'
      ? process.env.DIRECTORY_LOCAL_EVALUATION_SECRET
      : undefined;
  if (process.env.DIRECTORY_LOCAL_EVALUATION === 'true')
    throw new ServiceUnavailableException();
  if (town !== undefined && ![...towns.values()].includes(town.toLowerCase()))
    throw new NotFoundException();
  return process.env.DIRECTORY_CANARY_SECRET;
}
