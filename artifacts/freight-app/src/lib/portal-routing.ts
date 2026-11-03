export type PortalTarget = 'app' | 'drivers' | 'customers';
export type ActivePortal = PortalTarget | 'development';

const portalLabels = new Set<PortalTarget>(['app', 'drivers', 'customers']);

function portalLabel(hostname: string): PortalTarget | null {
  const firstLabel = hostname.toLowerCase().replace(/\.$/, '').split('.')[0];
  return portalLabels.has(firstLabel as PortalTarget) ? firstLabel as PortalTarget : null;
}

export function getActivePortal(hostname = window.location.hostname): ActivePortal {
  return portalLabel(hostname) ?? 'development';
}

export function hasDedicatedPortalHost(hostname = window.location.hostname): boolean {
  return portalLabel(hostname) !== null;
}

export function getPortalHref(target: PortalTarget, location = window.location): string {
  const labels = location.hostname.toLowerCase().replace(/\.$/, '').split('.');
  if (portalLabel(location.hostname)) {
    labels[0] = target;
    return `${location.protocol}//${labels.join('.')}${location.port ? `:${location.port}` : ''}/`;
  }

  // A path fallback keeps each portal exercisable in the single-host Replit preview.
  if (target === 'drivers') return '/driver';
  if (target === 'customers') return '/portal';
  return '/';
}

export function getDriverCutoverHref(location = window.location): string | null {
  const rootDomain = import.meta.env.VITE_PORTAL_ROOT_DOMAIN?.trim().replace(/^\.+|\.+$/g, '');
  if (rootDomain) {
    const target = new URL(`${location.protocol}//drivers.${rootDomain}${location.port ? `:${location.port}` : ''}/`);
    if (target.origin !== location.origin) return target.href;
  }

  const fallback = new URL(getPortalHref('drivers', location), location.href);
  return fallback.origin !== location.origin ? fallback.href : null;
}

export function getRoleLandingHref(role: string | undefined, location = window.location): string {
  return getPortalHref(role === 'driver' ? 'drivers' : 'app', location);
}
