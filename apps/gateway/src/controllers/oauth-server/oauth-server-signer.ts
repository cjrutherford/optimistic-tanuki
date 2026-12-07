import { createHmac, timingSafeEqual } from 'node:crypto';

/**
 * Stateless, HMAC-signed values for the hosted sign-in page: the short-lived
 * browser session that lets `/authorize` skip the form, and the MFA ticket that
 * carries "this password was correct" to the TOTP step. Each purpose derives
 * its own key from the gateway secret, so one kind of value cannot be replayed
 * as another.
 */
export class OAuthServerSigner {
  constructor(private readonly secret: string) {
    if (!secret) throw new Error('OAuth server signer needs a secret');
  }

  private key(purpose: string): Buffer {
    return createHmac('sha256', this.secret)
      .update(`ot-oauth-server:v1:${purpose}`)
      .digest();
  }

  sign(
    purpose: string,
    value: string,
    ttlMs: number,
    now = Date.now()
  ): string {
    const body = Buffer.from(
      JSON.stringify({ v: value, e: now + ttlMs })
    ).toString('base64url');
    const mac = createHmac('sha256', this.key(purpose))
      .update(body)
      .digest('base64url');
    return `${body}.${mac}`;
  }

  verify(purpose: string, token: unknown, now = Date.now()): string | null {
    if (typeof token !== 'string') return null;
    const [body, mac, extra] = token.split('.');
    if (!body || !mac || extra !== undefined) return null;
    const expected = createHmac('sha256', this.key(purpose))
      .update(body)
      .digest('base64url');
    const a = Buffer.from(mac);
    const b = Buffer.from(expected);
    if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
    try {
      const parsed = JSON.parse(Buffer.from(body, 'base64url').toString());
      if (typeof parsed?.v !== 'string' || typeof parsed?.e !== 'number') {
        return null;
      }
      return parsed.e > now ? parsed.v : null;
    } catch {
      return null;
    }
  }
}
