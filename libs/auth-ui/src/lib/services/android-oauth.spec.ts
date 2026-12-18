import { HttpClient } from '@angular/common/http';
import { of } from 'rxjs';
import { startAndroidOAuth } from './android-oauth';

describe('Android provider handoff', () => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'Capacitor');
  afterEach(() => {
    if (original) Object.defineProperty(globalThis, 'Capacitor', original);
    else Reflect.deleteProperty(globalThis, 'Capacitor');
  });

  it.each([
    ['client-interface', '/feed'],
    ['local-hub', '/'],
    ['forgeofwill', '/projects'],
    ['d6', '/dashboard'],
    ['digital-homestead', '/blog'],
  ] as const)(
    'preserves the %s scope and returns to %s',
    async (scope, path) => {
      const nativePromise = jest.fn();
      Object.defineProperty(globalThis, 'Capacitor', {
        value: { getPlatform: () => 'android', nativePromise },
        configurable: true,
      });
      const authorizationUrl = 'https://accounts.google.com/o/oauth2/v2/auth';
      const post = jest.fn(() => of({ authorizationUrl }));
      const event = {
        provider: 'google' as const,
        dateOfBirth: '2000-01-01',
        guardianResumeToken: 'test-resume',
      };
      expect(
        await startAndroidOAuth({ post } as unknown as HttpClient, scope, event)
      ).toBe(true);
      expect(post).toHaveBeenCalledWith(
        '/api/oauth/start/google',
        {
          returnTo: location.origin + path,
          appScope: scope,
          sessionMode: 'cookie',
          dateOfBirth: event.dateOfBirth,
          guardianResumeToken: event.guardianResumeToken,
        },
        { withCredentials: true }
      );
      expect(nativePromise).toHaveBeenCalledWith('MobileOAuth', 'open', {
        authorizationUrl,
        provider: event.provider,
      });
    }
  );

  it('leaves browser sign-in to the web flow', async () => {
    const post = jest.fn();
    expect(
      await startAndroidOAuth({ post } as unknown as HttpClient, 'local-hub', {
        provider: 'github',
      })
    ).toBe(false);
    expect(post).not.toHaveBeenCalled();
  });
});
