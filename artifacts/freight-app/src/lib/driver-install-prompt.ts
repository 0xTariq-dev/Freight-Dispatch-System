export type DriverInstallPromptOutcome = 'accepted' | 'dismissed';

export type DriverInstallState = {
  available: boolean;
  installed: boolean;
};

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: DriverInstallPromptOutcome }>;
};

let deferredPrompt: BeforeInstallPromptEvent | null = null;
let initialized = false;
let state: DriverInstallState = { available: false, installed: false };
const listeners = new Set<(next: DriverInstallState) => void>();

function publish() {
  const next = { ...state };
  listeners.forEach((listener) => listener(next));
}

function isInstalledApp() {
  const standaloneNavigator = navigator as Navigator & { standalone?: boolean };
  const standaloneDisplay = typeof window.matchMedia === 'function'
    && window.matchMedia('(display-mode: standalone)').matches;
  return standaloneDisplay || standaloneNavigator.standalone === true;
}

export function initializeDriverInstallPromptCapture() {
  if (typeof window === 'undefined' || initialized) return;
  initialized = true;
  state = { available: false, installed: isInstalledApp() };

  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    deferredPrompt = event as BeforeInstallPromptEvent;
    state = { ...state, available: true };
    publish();
  });

  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    state = { available: false, installed: true };
    publish();
  });
}

export function getDriverInstallState(): DriverInstallState {
  return { ...state };
}

export function subscribeToDriverInstallState(listener: (next: DriverInstallState) => void) {
  listeners.add(listener);
  listener(getDriverInstallState());
  return () => {
    listeners.delete(listener);
  };
}

export async function promptDriverInstall(): Promise<DriverInstallPromptOutcome | null> {
  const promptEvent = deferredPrompt;
  if (!promptEvent) return null;

  deferredPrompt = null;
  state = { ...state, available: false };
  publish();
  await promptEvent.prompt();
  const { outcome } = await promptEvent.userChoice;
  if (outcome === 'accepted') {
    state = { available: false, installed: true };
    publish();
  }
  return outcome;
}
