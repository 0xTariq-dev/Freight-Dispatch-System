import { createRoot } from 'react-dom/client';
import { ThemeProvider } from '@workspace/askolo-design-system/theme';
import type { ThemePreferences } from '@workspace/askolo-design-system/theme';
import App from './App';
import './styles.css';

const previewTheme: ThemePreferences = {
  accountThemeId: 'openSpectrum',
  mode: 'dark',
  surfaceStyles: { light: 'soft', dark: 'soft' },
  spaceOverrides: {},
};

createRoot(document.getElementById('root')!).render(
  <ThemeProvider value={previewTheme} onChange={() => undefined}>
    <App />
  </ThemeProvider>,
);
