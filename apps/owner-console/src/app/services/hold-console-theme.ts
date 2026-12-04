import type { ThemeService } from '@optimistic-tanuki/theme-lib';

/** The parts of ThemeService a page that previews an app's theme touches. */
export type ConsoleThemeHost = Pick<
  ThemeService,
  | 'getPersonalityConfig'
  | 'getTheme'
  | 'setPrimaryColor'
  | 'setTheme'
  | 'setPersonality'
>;

/**
 * Remember the console's own theme so a page that previews an app's theme on
 * the whole console can put it back when it closes. Without this the last app
 * edited becomes the owner's console theme, and ThemeService saves it, so it
 * survives a reload.
 *
 * Call it when the page is created and run the returned function on destroy.
 */
export function holdConsoleTheme(themeService: ConsoleThemeHost): () => void {
  const { personalityId, primaryColor } = themeService.getPersonalityConfig();
  const mode = themeService.getTheme();
  return () => {
    themeService.setPrimaryColor(primaryColor);
    themeService.setTheme(mode);
    void themeService.setPersonality(personalityId);
  };
}
