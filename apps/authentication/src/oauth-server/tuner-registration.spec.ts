import { generateKeyPairSync, sign } from 'node:crypto';
import {
  publicAddress,
  verifyRegistration,
  fetchProof,
} from './tuner-registration';

describe('Tuner installation proof', () => {
  it('excludes internal, special purpose and non-IPv4 destinations', () => {
    for (const ip of [
      '127.0.0.1',
      '10.0.0.1',
      '172.18.0.1',
      '192.168.1.1',
      '169.254.169.254',
      '100.64.0.1',
      '::1',
      '::ffff:127.0.0.1',
      '0.0.0.0',
      '224.0.0.1',
    ])
      expect(publicAddress(ip)).toBe(false);
    expect(publicAddress('93.184.216.34')).toBe(true);
  });
  it('binds the challenge, expiry, directory choice and both origins to the installation key', () => {
    const { publicKey, privateKey } = generateKeyPairSync('ed25519');
    const issuer = 'https://ot.example',
      origin = 'https://tv.example',
      id = 'x'.repeat(43),
      expires = Date.now() + 60000;
    const p = {
      origin,
      id,
      listed: false,
      expires,
      publicKey: publicKey.export({ format: 'jwk' }),
      signature: sign(
        null,
        Buffer.from(JSON.stringify([issuer, origin, id, false, expires])),
        privateKey
      ).toString('base64url'),
    };
    expect(() => verifyRegistration(issuer, origin, id, p)).not.toThrow();
    for (const change of [
      { listed: true },
      { expires: Date.now() - 1 },
      { id: 'other' },
      { origin: issuer },
    ])
      expect(() =>
        verifyRegistration(issuer, origin, id, { ...p, ...change })
      ).toThrow();
    expect(() => verifyRegistration(origin, origin, id, p)).toThrow();
  });
});

describe('Tuner origin fetch', () => {
  afterEach(() => jest.restoreAllMocks());
  it('rejects mixed DNS answers before opening a socket and never follows a redirect', async () => {
    const dns = jest
      .spyOn(require('node:dns/promises'), 'resolve4')
      .mockResolvedValue(['93.184.216.34', '10.0.0.1'] as never);
    const http = jest
      .spyOn(require('node:https'), 'get')
      .mockImplementation((_url: any, opts: any, cb: any) => {
        opts.lookup('tv.example', {}, (_err: any, ip: string) =>
          expect(ip).toBe('93.184.216.34')
        );
        cb({ statusCode: 302, destroy: jest.fn() });
        return { on: jest.fn() };
      });
    await expect(
      fetchProof('https://tv.example', 'a'.repeat(43))
    ).rejects.toThrow();
    expect(http).not.toHaveBeenCalled();
    dns.mockResolvedValue(['93.184.216.34'] as never);
    await expect(
      fetchProof('https://tv.example', 'a'.repeat(43))
    ).rejects.toThrow('Challenge unavailable');
    expect(http).toHaveBeenCalledTimes(1);
  });
});
