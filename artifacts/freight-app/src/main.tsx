import { createRoot } from 'react-dom/client';

import App from './App';
import { ErrorBoundary } from '@/components/error-boundary';
import { FreightThemeProvider } from '@/components/FreightThemeProvider';
import { initializeDriverInstallPromptCapture } from '@/lib/driver-install-prompt';

import './index.css';

document.documentElement.lang = 'ar';
document.documentElement.dir = 'rtl';
initializeDriverInstallPromptCapture();

createRoot(document.getElementById('root')!, {
  // Keeps caught errors off reportError(), which would raise the dev overlay.
  onCaughtError: (error, errorInfo) => {
    console.error(error, errorInfo.componentStack);
  },
}).render(
  <FreightThemeProvider>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </FreightThemeProvider>,
);
