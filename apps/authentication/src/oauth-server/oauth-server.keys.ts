import {
  createHash,
  createPrivateKey,
  createPublicKey,
  generateKeyPairSync,
  KeyObject,
} from 'node:crypto';

export interface OAuthSigningKey {
  privateKey: KeyObject;
  publicKey: KeyObject;
  /** RFC 7638 thumbprint of the public key, so it is stable across restarts. */
  kid: string;
  jwk: {
    kty: 'OKP';
    crv: 'Ed25519';
    x: string;
    kid: string;
    alg: 'EdDSA';
    use: 'sig';
  };
}

export const OAUTH_KEY_ENV = 'OT_OAUTH_ED25519_PRIVATE_KEY';

const describe = (key: KeyObject) => {
  const x = key.export({ format: 'jwk' }).x as string;
  const kid = createHash('sha256')
    .update(`{"crv":"Ed25519","kty":"OKP","x":"${x}"}`)
    .digest('base64url');
  return {
    kid,
    jwk: {
      kty: 'OKP' as const,
      crv: 'Ed25519' as const,
      x,
      kid,
      alg: 'EdDSA' as const,
      use: 'sig' as const,
    },
  };
};

/**
 * Loads the Ed25519 signing key from `OT_OAUTH_ED25519_PRIVATE_KEY` (PKCS8
 * PEM; literal `\n` sequences are accepted for single-line env files).
 * In production a missing key does NOT stop the service (that would take
 * down sign-in for every OT app): it returns null, logs an error, and the
 * Statocyst OAuth endpoints answer `temporarily_unavailable` until it is set.
 * Elsewhere an ephemeral key is generated and a warning is logged, so tokens
 * do not survive a restart. A key that is set but invalid still throws.
 */
export function loadOAuthSigningKey(
  env: NodeJS.ProcessEnv = process.env,
  warn: (message: string) => void = (m) => console.warn(m),
  error: (message: string) => void = (m) => console.error(m)
): OAuthSigningKey | null {
  const raw = env[OAUTH_KEY_ENV]?.trim();
  let privateKey: KeyObject;
  if (raw) {
    try {
      privateKey = createPrivateKey({
        key: raw.replace(/\\n/g, '\n'),
        format: 'pem',
      });
    } catch {
      throw new Error(`${OAUTH_KEY_ENV} is not a valid PKCS8 PEM private key`);
    }
    if (privateKey.asymmetricKeyType !== 'ed25519') {
      throw new Error(`${OAUTH_KEY_ENV} must be an Ed25519 key`);
    }
  } else if (env['NODE_ENV'] === 'production') {
    error(
      `${OAUTH_KEY_ENV} is not set: Statocyst OAuth is disabled (generate with: openssl genpkey -algorithm ed25519)`
    );
    return null;
  } else {
    warn(
      `${OAUTH_KEY_ENV} is not set; using an ephemeral Ed25519 key. Issued OAuth tokens will not survive a restart.`
    );
    privateKey = generateKeyPairSync('ed25519').privateKey;
  }
  const publicKey = createPublicKey(privateKey);
  return { privateKey, publicKey, ...describe(publicKey) };
}
