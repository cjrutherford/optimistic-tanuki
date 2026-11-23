import { ConsoleThemeHost, holdConsoleTheme } from './hold-console-theme';

describe('holdConsoleTheme', () => {
  function host(): jest.Mocked<ConsoleThemeHost> {
    return {
      getPersonalityConfig: jest.fn(() => ({
        personalityId: 'architect',
        primaryColor: '#0f766e',
        mode: 'auto' as const,
        version: '1',
      })),
      getTheme: jest.fn(() => 'dark' as const),
      setPrimaryColor: jest.fn(),
      setTheme: jest.fn(),
      setPersonality: jest.fn().mockResolvedValue(undefined),
    };
  }

  it('puts back the theme held when it was called, not the preview', () => {
    const themeService = host();
    const restore = holdConsoleTheme(themeService);

    // A page previews another app's theme on the console.
    themeService.getPersonalityConfig.mockReturnValue({
      personalityId: 'foundation',
      primaryColor: '#831843',
      mode: 'light',
      version: '1',
    });
    themeService.getTheme.mockReturnValue('light');

    restore();

    expect(themeService.setPrimaryColor).toHaveBeenCalledWith('#0f766e');
    // The resolved mode, so an 'auto' preference comes back as it rendered.
    expect(themeService.setTheme).toHaveBeenCalledWith('dark');
    expect(themeService.setPersonality).toHaveBeenCalledWith('architect');
  });
});
