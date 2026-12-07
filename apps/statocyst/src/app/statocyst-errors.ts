import { RpcException } from '@nestjs/microservices';
import { StatocystLibraryDto } from '@optimistic-tanuki/statocyst-contracts';

/**
 * The microservice installs no ValidationPipe, so every refusal is an
 * RpcException carrying `statusCode`; the gateway turns it into the HTTP status.
 */
export const badRequest = (message: string): RpcException =>
  new RpcException({ statusCode: 400, message });

export const forbidden = (message: string): RpcException =>
  new RpcException({ statusCode: 403, message });

export const notFound = (message: string): RpcException =>
  new RpcException({ statusCode: 404, message });

export const versionConflict = (
  current: StatocystLibraryDto | null
): RpcException =>
  new RpcException({
    statusCode: 409,
    message: 'Library version conflict',
    current,
  });

/** Postgres unique_violation, as surfaced by TypeORM's QueryFailedError. */
export const isUniqueViolation = (error: unknown): boolean =>
  typeof error === 'object' &&
  error !== null &&
  (error as { code?: unknown }).code === '23505';
