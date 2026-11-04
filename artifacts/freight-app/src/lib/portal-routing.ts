export type PortalTarget = 'app' | 'drivers' | 'customers';
export type ActivePortal = PortalTarget;

function appPath(path: string): string {
  const basePath = import.meta.env.BASE_URL.replace(/\/+$/, '');
  return `${basePath}${path}` || '/';
}

export function getActivePortal(pathname = window.location.pathname): ActivePortal {
  const basePath = import.meta.env.BASE_URL.replace(/\/+$/, '');
  const path = basePath && (pathname === basePath || pathname.startsWith(`${basePath}/`))
    ? pathname.slice(basePath.length) || '/'
    : pathname;
  if (path === '/driver' || path.startsWith('/driver/')) return 'drivers';
  if (path === '/portal' || path.startsWith('/portal/')) return 'customers';
  return 'app';
}

export function getPortalHref(target: PortalTarget): string {
  if (target === 'drivers') return appPath('/driver');
  if (target === 'customers') return appPath('/portal');
  return appPath('/');
}

export function getDriverCutoverHref(location = window.location): string | null {
  const canonicalHost = import.meta.env.VITE_PORTAL_CANONICAL_HOST?.trim().replace(/^\.+|\.+$/g, '');
  if (!canonicalHost) return null;
  const target = new URL(`${location.protocol}//${canonicalHost}${location.port ? `:${location.port}` : ''}${getPortalHref('drivers')}`);
  return target.origin === location.origin ? null : target.href;
}

export function getRoleLandingHref(role: string | undefined): string {
  return getPortalHref(role === 'driver' ? 'drivers' : 'app');
}
