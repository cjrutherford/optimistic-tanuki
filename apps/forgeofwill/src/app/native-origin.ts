// Capacitor injects its bridge before the packaged Angular bundle starts.
// Keep SSR and ordinary browsers on their existing same-origin paths.
export function nativeOrigin(): string {
  const bridge = (
    globalThis as typeof globalThis & {
      Capacitor?: { isNativePlatform?: () => boolean };
    }
  ).Capacitor;
  return bridge?.isNativePlatform?.() ? 'https://forgeofwill.com' : '';
}
