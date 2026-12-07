import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';

/** Rebuilds an HTTP exception from the microservice's RPC error body. */
export function mapStatocystError(error: unknown): never {
  if (error instanceof HttpException) {
    throw error;
  }
  const body =
    typeof error === 'object' && error !== null
      ? (error as {
          statusCode?: unknown;
          message?: unknown;
          current?: unknown;
        })
      : {};
  const message =
    typeof body.message === 'string'
      ? body.message
      : error instanceof Error
      ? error.message
      : 'Statocyst request failed';
  switch (Number(body.statusCode)) {
    case 400:
      throw new BadRequestException(message);
    case 403:
      throw new ForbiddenException(message);
    case 404:
      throw new NotFoundException(message);
    case 409:
      // The microservice filter drops extra fields, so the current copy the
      // client needs to merge is rebuilt here.
      throw new ConflictException({
        statusCode: 409,
        message,
        current: body.current ?? null,
      });
    default:
      throw new InternalServerErrorException(message);
  }
}
