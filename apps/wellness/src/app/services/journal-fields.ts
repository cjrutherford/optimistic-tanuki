import { RpcException } from '@nestjs/microservices';

export function requireProfile(profileId: string) {
  if (typeof profileId !== 'string' || !profileId.trim()) {
    throw new RpcException('Profile required');
  }
}

// TypeScript DTOs do not remove additional properties received over TCP.
export function journalFields<T extends { public?: boolean }>(
  dto: T,
  fields: readonly string[],
  creating = false
) {
  const values: Record<string, string | boolean> = {};
  for (const field of fields) {
    const value = dto?.[field as keyof T];
    if (value === undefined && !creating) continue;
    if (typeof value !== 'string' || !value.trim()) {
      throw new RpcException('Invalid journal entry');
    }
    values[field] = value;
  }
  if (dto?.public !== undefined) {
    if (typeof dto.public !== 'boolean')
      throw new RpcException('Invalid journal entry');
    values['public'] = dto.public;
  }
  if (!Object.keys(values).length)
    throw new RpcException('Invalid journal entry');
  return values;
}
