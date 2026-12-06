import { registerDecorator, ValidationOptions } from 'class-validator';
import { STATOCYST_SETTINGS_MAX_BYTES } from '@optimistic-tanuki/constants';
import { findForbiddenSecretKey } from './statocyst-secrets';
import { isValidLibraryUrl } from './statocyst-urls';

export function IsLibraryUrl(options?: ValidationOptions): PropertyDecorator {
  return (target, propertyKey) =>
    registerDecorator({
      name: 'isLibraryUrl',
      target: target.constructor,
      propertyName: propertyKey as string,
      options: {
        message:
          'url must be an absolute http(s) URL without embedded credentials',
        ...options,
      },
      validator: { validate: (value: unknown) => isValidLibraryUrl(value) },
    });
}

export function NoSecretKeys(options?: ValidationOptions): PropertyDecorator {
  return (target, propertyKey) =>
    registerDecorator({
      name: 'noSecretKeys',
      target: target.constructor,
      propertyName: propertyKey as string,
      options: {
        message:
          '$property must not contain token, accessToken, apiKey, api_key, password, secret or authorization keys',
        ...options,
      },
      validator: {
        validate: (value: unknown) => findForbiddenSecretKey(value) === null,
      },
    });
}

export function MaxJsonBytes(
  maxBytes: number = STATOCYST_SETTINGS_MAX_BYTES,
  options?: ValidationOptions
): PropertyDecorator {
  return (target, propertyKey) =>
    registerDecorator({
      name: 'maxJsonBytes',
      target: target.constructor,
      propertyName: propertyKey as string,
      constraints: [maxBytes],
      options: {
        message: `$property must be at most ${maxBytes} bytes when serialized`,
        ...options,
      },
      validator: {
        validate: (value: unknown) => {
          try {
            return Buffer.byteLength(JSON.stringify(value ?? null)) <= maxBytes;
          } catch {
            return false;
          }
        },
      },
    });
}
