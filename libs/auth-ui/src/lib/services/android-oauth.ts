import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import type { OAuthProviderEvent } from '../auth-ui/oauth-buttons/oauth-buttons.component';

interface AndroidBridge {
  getPlatform?(): string;
  nativePromise(
    plugin: string,
    method: string,
    options: object
  ): Promise<unknown>;
}

function bridge(): AndroidBridge | undefined {
  return (globalThis as typeof globalThis & { Capacitor?: AndroidBridge })
    .Capacitor;
}

export function isPackagedAndroid(): boolean {
  return bridge()?.getPlatform?.() === 'android';
}

// Keep the nonce in the WebView cookie jar. Only the provider authorization
// URL goes to Android, never the age or guardian information.
export async function startAndroidOAuth(
  http: HttpClient,
  appScope:
    | 'client-interface'
    | 'local-hub'
    | 'forgeofwill'
    | 'd6'
    | 'digital-homestead',
  event: OAuthProviderEvent
): Promise<boolean> {
  const android = bridge();
  if (android?.getPlatform?.() !== 'android') return false;
  const path = {
    'client-interface': '/feed',
    'local-hub': '/',
    forgeofwill: '/projects',
    d6: '/dashboard',
    'digital-homestead': '/blog',
  }[appScope];
  const { provider, dateOfBirth, guardianResumeToken } = event;
  const { authorizationUrl } = await firstValueFrom(
    http.post<{ authorizationUrl: string }>(
      '/api/oauth/start/' + encodeURIComponent(provider),
      {
        returnTo: window.location.origin + path,
        appScope,
        sessionMode: 'cookie',
        ...(dateOfBirth ? { dateOfBirth } : {}),
        ...(guardianResumeToken ? { guardianResumeToken } : {}),
      },
      { withCredentials: true }
    )
  );
  await android.nativePromise('MobileOAuth', 'open', {
    provider,
    authorizationUrl,
  });
  return true;
}
