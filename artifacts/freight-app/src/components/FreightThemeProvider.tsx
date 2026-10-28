import { useCallback, useState, type ReactNode } from 'react';
import {
  ThemeProvider,
  type ResolvedThemePreferences,
  type ThemePreferences,
} from '@workspace/askolo-design-system/theme';

const THEME_STORAGE_KEY = 'freight-manager-theme-mode';

function getInitialPreferences(): ThemePreferences {
  let mode: ThemePreferences['mode'] = 'light';

  try {
    if (typeof window !== 'undefined' && window.localStorage.getItem(THEME_STORAGE_KEY) === 'dark') {
      mode = 'dark';
    }
  } catch {
    // Keep the current session usable when browser storage is unavailable.
  }

  return {
    accountThemeId: mode === 'dark' ? 'openSpectrum' : 'blueHorizon',
    mode,
    surfaceStyles: {
      light: 'soft',
      dark: 'soft',
    },
    spaceOverrides: {},
  };
}

export function FreightThemeProvider({ children }: { children: ReactNode }) {
  const [preferences, setPreferences] = useState<ThemePreferences>(getInitialPreferences);
  const updatePreferences = useCallback((next: ResolvedThemePreferences) => {
    const mode = next.mode;
    setPreferences({
      ...next,
      accountThemeId: mode === 'dark' ? 'openSpectrum' : 'blueHorizon',
      surfaceStyles: { ...next.surfaceStyles, dark: 'soft', light: 'soft' },
    });
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, mode);
    } catch {
      // The theme still changes for this session if storage is unavailable.
    }
  }, []);

  return (
    <ThemeProvider
      value={preferences}
      onChange={updatePreferences}
    >
      {children}
    </ThemeProvider>
  );
}
