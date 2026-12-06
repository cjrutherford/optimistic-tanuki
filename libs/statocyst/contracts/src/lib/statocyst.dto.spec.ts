import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { STATOCYST_SETTINGS_MAX_BYTES } from '@optimistic-tanuki/constants';
import {
  RegisterDeviceDto,
  UpsertLibraryDto,
  findForbiddenSecretKey,
  isValidLibraryUrl,
} from '../index';

const validLibrary = () => ({
  kind: 'jellyfin',
  name: 'Home',
  urls: [
    { url: 'http://192.168.1.5:8096', type: 'lan' },
    { url: 'https://media.example.com', type: 'public' },
  ],
});

const errorsFor = async (payload: Record<string, unknown>) =>
  validate(plainToInstance(UpsertLibraryDto, payload));

describe('findForbiddenSecretKey', () => {
  it.each([
    'token',
    'accessToken',
    'apiKey',
    'api_key',
    'password',
    'secret',
    'authorization',
    'ACCESS_TOKEN',
    'Authorization',
  ])('flags %s', (key) => {
    expect(findForbiddenSecretKey({ [key]: 'x' })).toBe(key);
  });

  it('finds keys nested in objects and arrays', () => {
    expect(findForbiddenSecretKey({ a: { b: [{ c: { Password: 1 } }] } })).toBe(
      'Password'
    );
  });

  it('accepts clean payloads and survives cycles', () => {
    const cyclic: Record<string, unknown> = { name: 'ok' };
    cyclic['self'] = cyclic;
    expect(findForbiddenSecretKey(cyclic)).toBeNull();
    expect(findForbiddenSecretKey(null)).toBeNull();
    expect(
      findForbiddenSecretKey({ tokenizer: 1, passwordHint: 'x' })
    ).toBeNull();
  });
});

describe('isValidLibraryUrl', () => {
  it.each(['http://host:8096', 'https://a.example.com/jellyfin'])(
    'accepts %s',
    (url) => expect(isValidLibraryUrl(url)).toBe(true)
  );

  it.each([
    'ftp://host',
    'javascript:alert(1)',
    'https://user:pw@host',
    'https://user@host',
    'not a url',
    '',
    'https://',
  ])('rejects %s', (url) => expect(isValidLibraryUrl(url)).toBe(false));

  it('rejects non-strings and oversized values', () => {
    expect(isValidLibraryUrl(42)).toBe(false);
    expect(isValidLibraryUrl(`https://h/${'a'.repeat(2100)}`)).toBe(false);
  });
});

describe('UpsertLibraryDto', () => {
  it('accepts a valid payload', async () => {
    expect(await errorsFor({ ...validLibrary(), settings: { a: 1 } })).toEqual(
      []
    );
  });

  it('rejects secrets hidden in settings at any depth', async () => {
    const errors = await errorsFor({
      ...validLibrary(),
      settings: { nested: [{ API_KEY: 'x' }] },
    });
    expect(errors.map((e) => e.property)).toEqual(['settings']);
  });

  it('rejects settings above 16 KB', async () => {
    const errors = await errorsFor({
      ...validLibrary(),
      settings: { blob: 'x'.repeat(STATOCYST_SETTINGS_MAX_BYTES) },
    });
    expect(errors.map((e) => e.property)).toEqual(['settings']);
  });

  it('rejects bad urls, url types and credentials in urls', async () => {
    for (const urls of [
      [{ url: 'ftp://h', type: 'lan' }],
      [{ url: 'https://u:p@h', type: 'public' }],
      [{ url: 'https://h', type: 'tor' }],
      [],
    ]) {
      expect((await errorsFor({ ...validLibrary(), urls })).length).toBe(1);
    }
  });

  it('rejects a negative baseVersion and unknown kinds', async () => {
    expect(
      (await errorsFor({ ...validLibrary(), baseVersion: -1 })).length
    ).toBe(1);
    expect((await errorsFor({ ...validLibrary(), kind: 'plex' })).length).toBe(
      1
    );
  });
});

describe('RegisterDeviceDto', () => {
  it('requires a known platform', async () => {
    const ok = plainToInstance(RegisterDeviceDto, {
      deviceKey: 'abc',
      name: 'Pixel',
      platform: 'android',
      appVersion: '2.3.5',
    });
    expect(await validate(ok)).toEqual([]);
    const bad = plainToInstance(RegisterDeviceDto, { ...ok, platform: 'tv' });
    expect((await validate(bad)).map((e) => e.property)).toEqual(['platform']);
  });
});
