export const SANCTUARY_CLIENT_ID = 'something-in-the-static';

export function sanctuaryRedirects(
  extra = process.env['OT_OAUTH_SANCTUARY_EXTRA_REDIRECTS']
) {
  return new Set([
    'com.aetheria.vpet://auth/callback',
    'https://cjrutherford.github.io/something-in-the-static/play.html',
    ...(extra || '')
      .split(',')
      .map((value) => value.trim())
      .filter(Boolean),
  ]);
}

export function sanctuaryOrigins() {
  const origins = new Set(['https://localhost', 'aetheria://bundle']);
  for (const uri of sanctuaryRedirects()) {
    const parsed = new URL(uri);
    if (['https:', 'http:'].includes(parsed.protocol))
      origins.add(parsed.origin);
  }
  return origins;
}
