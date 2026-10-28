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
    accountThemeId: 'blueHorizon',
    mode,
    surfaceStyles: {
      light: 'soft',
      dark: 'tinted',
    },
    spaceOverrides: {},
  };
}

export function FreightThemeProvider({ children }: { children: ReactNode }) {
  const [defaultPreferences] = useState<ThemePreferences>(getInitialPreferences);
  const persistPreferences = useCallback((preferences: ResolvedThemePreferences) => {
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, preferences.mode);
    } catch {
      // The theme still changes for this session if storage is unavailable.
    }
  }, []);

  return (
    <ThemeProvider
      defaultPreferences={defaultPreferences}
      onChange={persistPreferences}
    >
      {children}
    </ThemeProvider>
  );
}
