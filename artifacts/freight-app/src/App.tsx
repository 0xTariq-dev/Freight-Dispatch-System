import { createContext, createElement, lazy, Suspense, useCallback, useContext, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import { QueryClient, QueryClientProvider, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { Link, Route, Router as WouterRouter, Switch, useLocation, useParams } from 'wouter';
import { useAuth } from '@workspace/replit-auth-web';
import { CompanyLogo } from '@/components/CompanyLogo';
import { DeliveryOperationsPanel } from '@/components/deliveries/DeliveryOperationsPanel';
import {
  ArrowDownLeft, ArrowLeft, ArrowRight, Box, CalendarDays, ChevronDown, ClipboardList,
  CircleAlert, Download, FileSpreadsheet, FileText, TrendingUp, Trash2,
  Eye, LayoutDashboard, Menu, Package, Plus, ReceiptText, RotateCcw, Search, Tag, Truck, Users, X,
  Scale, ShieldCheck,
} from 'lucide-react';
import { Toaster as SonnerToaster, toast } from 'sonner';
import { useAskoloTheme } from '@workspace/askolo-design-system/theme';
import {
  getGetDashboardStatsQueryKey, getGetDeliveryQueryKey, getListClientsQueryKey,
  getListDeliveryReturnsQueryKey, getListDeliveriesQueryKey, getListItemsQueryKey, getListItemCategoriesQueryKey, getListReceiptReturnsQueryKey, getListReceiptsQueryKey,
  getListEligibleDriversQueryKey,
  useCancelDelivery, useCreateClient, useCreateDelivery, useCreateDeliveryReturn, useCreateItem, useCreateItemCategory, useCreateReceipt, useCreateReceiptRefund, useDeleteClient,
  useDeleteItem, useReviewShipmentReturnCondition,
  useAssignDeliveryDriver, useListEligibleDrivers,
  useGetClient, useGetDashboardStats, useGetDelivery, useGetItem, useGetRecentDeliveries,
  useGetReceipt, useListClients, useListDeliveryReturns, useListDeliveries, useListItems, useListItemCategories,
  useListReceiptReturns, useListReceipts, useMarkReceiptPaid, useUpdateClient, useUpdateDelivery, useUpdateDeliveryStatus, useUpdateItem,
} from '@workspace/api-client-react';
import type { AuthUser, Delivery, DeliveryStatus, Item, ItemCategory, Receipt, ReceiptReturn, ShipmentReturn } from '@workspace/api-client-react';
import { Alert, AlertDescription, AlertTitle } from '@workspace/askolo-design-system/components/reui/alert';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogMedia,
  AlertDialogTitle,
} from '@workspace/askolo-design-system/components/reui/ui/alert-dialog';
import { Badge } from '@workspace/askolo-design-system/components/reui/badge';
import { DataGridColumnHeader } from '@workspace/askolo-design-system/components/reui/data-grid/data-grid-column-header';
import {
  FrameDescription,
  FrameHeader,
  FrameTitle,
} from '@workspace/askolo-design-system/components/reui/frame';
import { Button } from '@workspace/askolo-design-system/components/reui/ui/button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@workspace/askolo-design-system/components/reui/ui/dialog';
import { Input } from '@workspace/askolo-design-system/components/reui/ui/input';
import { Label } from '@workspace/askolo-design-system/components/reui/ui/label';
import { Textarea } from '@workspace/askolo-design-system/components/reui/ui/textarea';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@workspace/askolo-design-system/components/reui/ui/dropdown-menu';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/reui/ui/popover';
import { C1Sidebar } from '@/components/examples/c-sidebar-1';
import { C5Breadcrumb, type BreadcrumbSegment } from '@/components/examples/c-breadcrumb-5';
import { getDeliveryStatusNames } from '@/lib/delivery-status';
import { InlineEditField } from '@/components/examples/c-label-12';
import { AlignedSelect, type SelectOption } from '@/components/AlignedSelect';
import { CardFrame as Frame, CardFramePanel as FramePanel } from '@/components/CardSurfaces';
import { ReUiDataGrid } from '@/components/ReUiDataGrid';
import { ThemeToggleButton } from '@/components/ThemeToggleButton';
import { LanguageSwitcher } from '@/components/LanguageSwitcher';
import { LanguageProvider, LocalizedTree, formatDate, formatMoney, translateText, useLanguage } from '@/i18n';
import { getActivePortal, getPortalHref, getRoleLandingHref } from '@/lib/portal-routing';
import NotFound from '@/pages/not-found';
const ReportsPage = lazy(() => import('@/pages/ReportsPage'));
const AuditHistoryPage = lazy(() => import('@/pages/AuditHistoryPage'));
const AccessControlPage = lazy(() => import('@/pages/AccessControlPage'));
const ReconciliationPage = lazy(() => import('@/pages/ReconciliationPage'));
const ExceptionsPage = lazy(() => import('@/pages/ExceptionsPage'));
const DashboardWidgets = lazy(() => import('@/components/dashboard/DashboardWidgets'));
const ReceiptIssueDialog = lazy(() => import('@/components/receipts/ReceiptIssueDialog').then(({ ReceiptIssueDialog }) => ({ default: ReceiptIssueDialog })));
const ReceiptStatusBoard = lazy(() => import('@/components/receipts/ReceiptStatusBoard').then(({ ReceiptStatusBoard }) => ({ default: ReceiptStatusBoard })));
const CustomerPortalPage = lazy(() => import('@/pages/CustomerPortalPage'));
const CustomerAccessPage = lazy(() => import('@/pages/CustomerAccessPage'));
const DriverWorkspacePage = lazy(() => import('@/pages/DriverWorkspacePage'));
const CustomerShipmentRequestsPage = lazy(() => import('@/pages/CustomerShipmentRequestsPage'));
function SuspendedCustomerPortalPage() { return <Suspense fallback={<LoadingBlock/>}><CustomerPortalPage/></Suspense>; }
function SuspendedCustomerAccessPage() { return <Suspense fallback={<LoadingBlock/>}><CustomerAccessPage/></Suspense>; }
function SuspendedDriverWorkspacePage({ offlineOnly = false }: { offlineOnly?: boolean }) { return <Suspense fallback={<LoadingBlock/>}><DriverWorkspacePage offlineOnly={offlineOnly}/></Suspense>; }
function SuspendedCustomerShipmentRequestsPage() { return <Suspense fallback={<LoadingBlock/>}><CustomerShipmentRequestsPage/></Suspense>; }
function SuspendedReportsPage() {
  return <Suspense fallback={<LoadingBlock />}><ReportsPage /></Suspense>;
}
function SuspendedExceptionsPage() {
  return <Suspense fallback={<LoadingBlock />}><ExceptionsPage /></Suspense>;
}
function AdminAuditHistoryRoute() {
  const auth = useAuth();
  const { locale } = useLanguage();
  if (auth.user?.role !== 'admin') {
    return <div className="page-enter audit-access-denied" role="alert">
      {locale === 'ar' ? 'ليس لديك صلاحية لعرض سجل التدقيق.' : 'You do not have permission to view the audit history.'}
    </div>;
  }
  return <Suspense fallback={<LoadingBlock />}><AuditHistoryPage /></Suspense>;
}
function AdminAccessControlRoute() {
  const auth = useAuth();
  const { locale } = useLanguage();
  if (auth.user?.role !== 'admin') {
    return <div className="page-enter audit-access-denied" role="alert">{locale === 'ar' ? 'إدارة الحسابات متاحة للمسؤولين فقط.' : 'Only administrators can manage roles and accounts.'}</div>;
  }
  return <Suspense fallback={<LoadingBlock />}><AccessControlPage /></Suspense>;
}
function ReconciliationRoute() {
  const auth = useAuth();
  const { locale } = useLanguage();
  const permitted = auth.user?.role === 'admin' || Boolean(auth.user?.permissions?.reconciliation?.some((action) => action === 'view' || action === 'manage'));
  if (!permitted) {
    return <div className="page-enter audit-access-denied" role="alert">{locale === 'ar' ? 'ليس لديك صلاحية لعرض التسوية المالية.' : 'You do not have permission to view financial reconciliation.'}</div>;
  }
  return <Suspense fallback={<LoadingBlock />}><ReconciliationPage /></Suspense>;
}

const queryClient = new QueryClient();
type DataGridFeatures = import('@workspace/askolo-design-system/components/reui/data-grid/data-grid').DataGridFeatures;
type ClientRecord = { id:number; name:string; email:string; phone:string; address:string; company?:string|null; notes?:string|null };
type PageKey = 'dashboard' | 'clients' | 'items' | 'deliveries' | 'exceptions' | 'receipts' | 'reports' | 'audit' | 'roles' | 'reconciliation' | 'driver' | 'customer-access' | 'customer-requests';
type NoticeAction = { label: string; onClick: () => void };
type Notice = { message: string; error?: boolean; info?: boolean; action?: NoticeAction } | null;
const getStatusNames = getDeliveryStatusNames;
function getStatusFromLabel(label: string | null, names: Record<DeliveryStatus, string>): DeliveryStatus | null {
  if (!label) return null;
  return (Object.entries(names).find(([, name]) => name === label)?.[0] as DeliveryStatus | undefined) ?? null;
}
const statusBadgeStyles = {
  pending: { variant: 'warning', className: 'status-pill-label' },
  in_transit: { variant: 'info', className: 'status-pill-label' },
  delivered: { variant: 'success', className: 'status-pill-label' },
  cancelled: { variant: 'destructive', className: 'status-pill-label' },
} as const;
const money = (n?: number, includeCurrency = false) => formatMoney(n, undefined, includeCurrency);
const date = (value?: string) => formatDate(value);
const getRoutes = (locale: 'ar'|'en', user: AuthUser | null): { key: PageKey; path: string; label: string; icon: typeof LayoutDashboard }[] => {
  const canView = (module: string) => user?.role === 'admin' || Boolean(user?.permissions?.[module]?.some((action) => action === 'view' || action === 'manage'));
  return ([
    { key: 'dashboard', path: '/', label: translateText('نظرة عامة', locale), icon: LayoutDashboard },
    { key: 'deliveries', path: '/deliveries', label: translateText('الشحنات', locale), icon: Truck },
    { key: 'exceptions', path: '/exceptions', label: locale === 'ar' ? 'مركز الاستثناءات' : 'Exceptions', icon: CircleAlert },
    { key: 'clients', path: '/clients', label: translateText('العملاء', locale), icon: Users },
    { key: 'items', path: '/items', label: translateText('المخزون', locale), icon: Package },
    { key: 'receipts', path: '/receipts', label: translateText('الإيصالات', locale), icon: ReceiptText },
    { key: 'reports', path: '/reports', label: translateText('التقارير', locale), icon: FileSpreadsheet },
    ...(canView('reconciliation') ? [{ key: 'reconciliation' as const, path: '/reconciliation', label: locale === 'ar' ? 'التسوية المالية' : 'Reconciliation', icon: Scale }] : []),
    ...((user?.role === 'admin' || user?.permissions?.deliveries?.some((action) => action === 'edit' || action === 'manage')) ? [{ key: 'customer-requests' as const, path: '/customer-requests', label: locale === 'ar' ? 'طلبات العملاء' : 'Customer requests', icon: ClipboardList }] : []),
    ...(user?.role === 'admin' ? [
      { key: 'audit' as const, path: '/audit', label: locale === 'ar' ? 'سجل التدقيق' : 'Audit history', icon: ClipboardList },
      { key: 'roles' as const, path: '/roles', label: locale === 'ar' ? 'إدارة الصلاحيات' : 'Access control', icon: ShieldCheck },
      { key: 'customer-access' as const, path: '/customer-access', label: locale === 'ar' ? 'وصول العملاء' : 'Customer access', icon: ShieldCheck },
    ] : []),
  ].filter((route) => route.key === 'audit' || route.key === 'roles' || route.key === 'customer-access' || route.key === 'driver' || route.key === 'customer-requests' || canView(route.key === 'items' ? 'inventory' : route.key === 'exceptions' ? 'deliveries' : route.key))) as { key: PageKey; path: string; label: string; icon: typeof LayoutDashboard }[];
};

type BreadcrumbRegistration = {
  pathname: string;
  segments: BreadcrumbSegment[];
};
type RegisterBreadcrumbs = (pathname: string, segments: BreadcrumbSegment[] | null) => void;
const BreadcrumbRegistrationContext = createContext<RegisterBreadcrumbs | null>(null);

function usePageBreadcrumbs(segments: BreadcrumbSegment[] | null) {
  const register = useContext(BreadcrumbRegistrationContext);
  const [pathname] = useLocation();
  const serializedSegments = JSON.stringify(segments);

  useEffect(() => {
    if (!register || serializedSegments === 'null') return;
    const parsedSegments = JSON.parse(serializedSegments) as BreadcrumbSegment[];
    register(pathname, parsedSegments);
    return () => register(pathname, null);
  }, [register, pathname, serializedSegments]);
}

function App() {
  return <LanguageProvider><QueryClientProvider client={queryClient}>
    <AppToastHost/>
    <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, '')}>
      <PortalRoutes />
    </WouterRouter>
  </QueryClientProvider></LanguageProvider>;
}

function PortalRoutes() {
  const portal = getActivePortal();
  if (portal === 'customers') {
    return <Switch>
      <Route path="/">{() => <SuspendedCustomerPortalPage/>}</Route>
      <Route component={NotFound}/>
    </Switch>;
  }
  if (portal === 'drivers') {
    return <Switch>
      <Route path="/login" component={LoginPage}/>
      <Route path="/">{() => <DriverPortalEntry/>}</Route>
      <Route component={NotFound}/>
    </Switch>;
  }
  return <Switch>
    <Route path="/login" component={LoginPage} />
    {portal === 'development' && <Route path="/portal" component={SuspendedCustomerPortalPage} />}
    <Route><AuthenticatedRoutes /></Route>
  </Switch>;
}

function DriverPortalEntry() {
  const auth = useAuth();
  const { direction, locale } = useLanguage();
  if (auth.isLoading) {
    return <LocalizedTree><div className="auth-loading" dir={direction}><div className="load-mark"><CompanyLogo resolution={96} className="company-logo-image"/></div><span>{locale === 'ar' ? 'جارٍ تهيئة مساحة السائق' : 'Preparing the driver workspace'}</span></div></LocalizedTree>;
  }
  if (!auth.isAuthenticated) return <SuspendedDriverWorkspacePage offlineOnly/>;
  if (auth.user?.role !== 'driver' && auth.user?.role !== 'admin') {
    return <LocalizedTree><main className="driver-app driver-portal-denied" dir={direction} role="alert">
      <h1>{locale === 'ar' ? 'هذا الحساب لا يملك وصول السائق' : 'This account cannot access the driver portal'}</h1>
      <p>{locale === 'ar' ? 'استخدم حساب سائق، أو ارجع إلى تطبيق الموظفين.' : 'Sign in with a driver account, or return to the staff app.'}</p>
      <a className="driver-primary" href={getPortalHref('app')}>{locale === 'ar' ? 'العودة إلى تطبيق الموظفين' : 'Open staff app'}<ArrowRight size={16}/></a>
    </main></LocalizedTree>;
  }
  return <SuspendedDriverWorkspacePage/>;
}

function AuthenticatedRoutes() {
  const { direction } = useLanguage();
  const auth = useAuth();
  const [location, navigate] = useLocation();
  const portal = getActivePortal();
  const devDriverPath = portal === 'development' && location === '/driver';
  const shouldSendDriverToPortal = auth.isAuthenticated && auth.user?.role === 'driver'
    && portal !== 'drivers' && !devDriverPath;
  useEffect(() => {
    if (shouldSendDriverToPortal) window.location.assign(getRoleLandingHref(auth.user?.role));
  }, [auth.user?.role, shouldSendDriverToPortal]);
  if (auth.isLoading) return <LocalizedTree><div className="auth-loading" dir={direction}><div className="load-mark"><CompanyLogo resolution={96} className="company-logo-image"/></div><span>جارٍ تهيئة مساحة العمل</span></div></LocalizedTree>;
  if (devDriverPath && !auth.isAuthenticated) return <SuspendedDriverWorkspacePage offlineOnly />;
  if (!auth.isAuthenticated) return <LoginPage />;
  if (shouldSendDriverToPortal) return <LocalizedTree><div className="auth-loading" dir={direction}><div className="load-mark"><CompanyLogo resolution={96} className="company-logo-image"/></div><span>{direction === 'rtl' ? 'جارٍ فتح مساحة السائق' : 'Opening the driver portal'}</span></div></LocalizedTree>;
  if (devDriverPath) return <DriverPortalEntry/>;
  if (auth.user?.role === 'driver') {
    return <LocalizedTree><div className="page-enter audit-access-denied" dir={direction} role="alert">
      <p>{direction === 'rtl' ? 'حساب السائق متاح من بوابة السائق فقط.' : 'Driver accounts can only use the driver portal.'}</p>
      <Button type="button" variant="outline" onClick={() => navigate(getPortalHref('drivers'))}>{direction === 'rtl' ? 'فتح بوابة السائق' : 'Open driver portal'}</Button>
    </div></LocalizedTree>;
  }
  const hasModuleAccess = auth.user?.role === 'admin' || auth.user?.role === 'driver' || Object.values(auth.user?.permissions ?? {}).some((actions) => actions.includes('view') || actions.includes('manage')) || Boolean(auth.user?.permissions?.deliveries?.includes('edit'));
  if (!hasModuleAccess) return <LocalizedTree><div className="page-enter audit-access-denied" dir={direction} role="alert">
    <p>{direction === 'rtl' ? 'لم يتم تعيين وحدات لهذا الحساب بعد. اطلب من المسؤول تفعيل الوحدات المناسبة.' : 'No modules have been assigned to this account yet. Ask an administrator to enable the appropriate modules.'}</p>
    <Button type="button" variant="outline" onClick={() => void auth.logout()}>{direction === 'rtl' ? 'تسجيل الخروج' : 'Sign out'}</Button>
  </div></LocalizedTree>;
  return <Shell user={auth.user} logout={auth.logout}>
    <Switch>
      <Route path="/" component={DashboardPage}/>
      <Route path="/clients" component={ClientsPage}/>
      <Route path="/clients/:id" component={ClientDetailPage}/>
      <Route path="/items" component={ItemsPage}/>
      <Route path="/items/:id" component={ItemDetailPage}/>
      <Route path="/deliveries" component={DeliveriesPage}/>
      <Route path="/deliveries/:id" component={DeliveryDetailPage}/>
      <Route path="/exceptions" component={SuspendedExceptionsPage}/>
      <Route path="/receipts" component={ReceiptsPage}/>
      <Route path="/receipts/:id" component={ReceiptDetailPage}/>
      <Route path="/audit" component={AdminAuditHistoryRoute}/>
      <Route path="/roles" component={AdminAccessControlRoute}/>
      <Route path="/reconciliation" component={ReconciliationRoute}/>
      <Route path="/customer-access" component={SuspendedCustomerAccessPage}/>
      <Route path="/customer-requests" component={SuspendedCustomerShipmentRequestsPage}/>
      <Route path="/reports" component={SuspendedReportsPage}/>
      <Route component={NotFound}/>
    </Switch>
  </Shell>;
}

function LoginPage() {
  const { direction, locale } = useLanguage();
  const auth = useAuth();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); setError(''); setBusy(true);
    try {
      const response = await fetch('/api/auth/local/login', {
        method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: username, password }),
      });
      if (!response.ok) {
        let message = 'تعذر تسجيل الدخول. راجع البيانات وحاول مجدداً.';
        try { const body = await response.json(); message = body.error || message; } catch { /* API returned no message */ }
        throw new Error(message);
      }
      const payload = await response.json() as { user?: { role?: string } };
      window.location.assign(getRoleLandingHref(payload.user?.role));
    } catch (err) { setError(err instanceof Error ? err.message : 'حدث خطأ غير متوقع'); setBusy(false); }
  }
  return <LocalizedTree><main className="login-page" dir={direction}>
    <section className="login-art" aria-label="مساحة عمليات Global Express">
      <div className="login-brand"><div className="login-brand-name"><div className="brand-symbol"><CompanyLogo resolution={96} className="company-logo-image"/></div><span>Global Express</span></div><div className="login-actions"><LanguageSwitcher/><ThemeToggleButton/></div></div>
      <div className="login-art-copy"><span className="eyebrow">كل يوم، على المسار</span><h1>عملياتك.<br/><em>تحت السيطرة.</em></h1><p>من أول طلب شحن وحتى إثبات التسليم، مساحة واحدة واضحة لفريقك.</p></div>
      <div className="route-lines" aria-hidden="true"><span/><span/><span/><i/><i/></div>
      <div className="art-foot"><span>إدارة الشحن بوضوح</span><span>01 — 06</span></div>
    </section>
    <section className="login-panel">
      <Frame spacing="lg" className="login-form-frame"><FramePanel><div className="login-form-wrap"><span className="eyebrow">مرحباً بعودتك</span><h2>تسجيل الدخول</h2><p className="muted">أدخل بيانات حسابك للوصول إلى مساحة العمليات.</p>
        <form onSubmit={submit} className="form-stack">
          <label>{locale === 'ar' ? 'اسم المستخدم أو البريد الإلكتروني' : 'Username or email'}<Input autoComplete="username" required value={username} onChange={e=>setUsername(e.target.value)} placeholder={locale === 'ar' ? 'اسم المستخدم أو البريد الإلكتروني' : 'Username or email'} data-testid="input-username"/></label>
          <label>كلمة المرور<Input autoComplete="current-password" type="password" required value={password} onChange={e=>setPassword(e.target.value)} placeholder="كلمة المرور" data-testid="input-password"/></label>
          {error && <Alert variant="destructive"><CircleAlert aria-hidden="true"/><AlertTitle>{error}</AlertTitle></Alert>}
          <Button type="submit" className="button-wide" disabled={busy} data-testid="button-local-login">{busy ? 'جارٍ تسجيل الدخول…' : 'دخول إلى مساحة العمل'}{locale === 'ar' ? <ArrowLeft aria-hidden="true"/> : <ArrowRight aria-hidden="true"/>}</Button>
        </form>
        <div className="login-divider"><span>أو</span></div>
        <Button type="button" variant="outline" className="button-wide" onClick={auth.login} data-testid="button-provider-login"><span className="provider-mark">R</span>الدخول عبر حساب Replit</Button>
        <p className="login-secure"><span/> جلسة آمنة ومحمية</p>
      </div></FramePanel></Frame>
      <div className="login-footer">Global Express <span>•</span> إدارة يومك من نقطة واحدة</div>
    </section>
  </main></LocalizedTree>;
}

function Shell({ children, logout, user }: { children: ReactNode; logout: () => void; user: AuthUser | null }) {
  const { direction, locale } = useLanguage();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [breadcrumbRegistration, setBreadcrumbRegistration] = useState<BreadcrumbRegistration | null>(null);
  const contentRef = useRef<HTMLElement | null>(null);
  const [contentScroll, setContentScroll] = useState({ overflow: false, scrolled: false, canScrollMore: false });
  const [sidebarPinned, setSidebarPinned] = useState(() => {
    try {
      return window.localStorage.getItem('freight-sidebar-pinned') !== 'false';
    } catch {
      return true;
    }
  });
  const [location, navigate] = useLocation();
  const routes = getRoutes(locale, user);
  const requiredModule = location === '/' ? 'dashboard'
    : location.startsWith('/deliveries') ? 'deliveries'
      : location.startsWith('/exceptions') ? 'deliveries'
      : location.startsWith('/clients') ? 'clients'
        : location.startsWith('/items') ? 'inventory'
          : location.startsWith('/receipts') ? 'receipts'
            : location.startsWith('/reports') ? 'reports'
        : location.startsWith('/reconciliation') ? 'reconciliation'
          : location.startsWith('/driver') ? 'deliveries'
            : location.startsWith('/customer-access') ? 'customer-access'
              : location.startsWith('/customer-requests') ? 'customer-requests'
                : location.startsWith('/audit') ? 'audit'
                  : location.startsWith('/roles') ? 'roles' : null;
  const isAdminOnlyPath = requiredModule === 'audit' || requiredModule === 'roles' || requiredModule === 'customer-access';
  const canOpenCurrentPath = requiredModule === null ||
    (requiredModule === 'deliveries' && location.startsWith('/driver') && (user?.role === 'driver' || user?.role === 'admin' || user?.permissions?.deliveries?.some((action) => action === 'edit' || action === 'manage'))) ||
    (requiredModule === 'customer-requests' && (user?.role === 'admin' || Boolean(user?.permissions?.deliveries?.some((action) => action === 'edit' || action === 'manage')))) ||
    (isAdminOnlyPath ? user?.role === 'admin' : user?.role === 'admin' ||
      Boolean(user?.permissions?.[requiredModule]?.some((action) => action === 'view' || action === 'manage')));
  const currentRoute = routes.find(r =>
    r.path === location || (r.path !== '/' && location.startsWith(`${r.path}/`)),
  ) || routes[0] || { key: 'dashboard' as const, path: '/', label: translateText('نظرة عامة', locale), icon: LayoutDashboard };
  const isDetailPath = currentRoute.path !== location;
  const registeredSegments = breadcrumbRegistration?.pathname === location
    ? breadcrumbRegistration.segments
    : null;
  const breadcrumbSegments: BreadcrumbSegment[] = [
    {
      label: currentRoute.label,
      icon: currentRoute.icon,
      ...(isDetailPath ? { href: currentRoute.path } : {}),
    },
    ...(registeredSegments ?? (isDetailPath
      ? [{ label: translateText('جارٍ التحميل', locale) }]
      : [])),
  ];
  const registerBreadcrumbs = useCallback<RegisterBreadcrumbs>((pathname, segments) => {
    setBreadcrumbRegistration((current) => {
      if (!segments) return current?.pathname === pathname ? null : current;
      return { pathname, segments };
    });
  }, []);
  const current = currentRoute?.label || translateText('مساحة العمل', locale);
  const updateContentScroll = useCallback(() => {
    const element = contentRef.current;
    if (!element) return;
    const overflow = element.scrollHeight > element.clientHeight + 1;
    const scrolled = element.scrollTop > 1;
    const canScrollMore = element.scrollTop + element.clientHeight < element.scrollHeight - 1;
    setContentScroll(previous =>
      previous.overflow === overflow && previous.scrolled === scrolled && previous.canScrollMore === canScrollMore
        ? previous
        : { overflow, scrolled, canScrollMore },
    );
  }, []);
  useLayoutEffect(() => {
    const element = contentRef.current;
    if (!element) return;
    const onScroll = () => updateContentScroll();
    element.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', updateContentScroll);
    const resizeObserver = new ResizeObserver(updateContentScroll);
    resizeObserver.observe(element);
    if (element.firstElementChild) resizeObserver.observe(element.firstElementChild);
    const mutationObserver = new MutationObserver(updateContentScroll);
    mutationObserver.observe(element, { childList: true, subtree: true, characterData: true });
    updateContentScroll();
    return () => {
      element.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', updateContentScroll);
      resizeObserver.disconnect();
      mutationObserver.disconnect();
    };
  }, [location, updateContentScroll]);
  useEffect(() => {
    try {
      window.localStorage.setItem('freight-sidebar-pinned', String(sidebarPinned));
    } catch {
      // Keep the current in-memory preference when storage is unavailable.
    }
  }, [sidebarPinned]);
  return <LocalizedTree><BreadcrumbRegistrationContext.Provider value={registerBreadcrumbs}><div className={`app-shell ${sidebarPinned ? 'sidebar-pinned' : 'sidebar-unpinned'} ${locale === 'en' ? 'is-ltr' : ''}`} dir={direction} data-direction={direction}>
    <C1Sidebar routes={routes} current={current} mobileOpen={mobileOpen} pinned={sidebarPinned} user={user} logout={logout} onNavigate={()=>setMobileOpen(false)} onTogglePinned={()=>setSidebarPinned(pinned => !pinned)} direction={direction}/>
    {mobileOpen && <Button variant="ghost" size="icon" className="mobile-scrim" aria-label={translateText('إغلاق القائمة الجانبية', locale)} onClick={()=>setMobileOpen(false)}/>}
    <div className="workspace" dir={direction}>
      <header className="topbar">
        <Button variant="ghost" size="icon" className="icon-button mobile-menu" aria-label={translateText('فتح القائمة', locale)} aria-expanded={mobileOpen} aria-controls="primary-navigation" onClick={()=>setMobileOpen(!mobileOpen)}><Menu size={20}/></Button>
        <C5Breadcrumb rootLabel={translateText('مساحة العمل', locale)} segments={breadcrumbSegments} direction={direction}/>
        <div className="topbar-end">
          {user?.role === 'admin' && <a className="portal-switch-link" href={getPortalHref('drivers')}><Truck size={15}/><span>{locale === 'ar' ? 'بوابة السائق' : 'Driver portal'}</span></a>}
          <span className="today"><CalendarDays size={16}/>{new Intl.DateTimeFormat(locale === 'ar' ? 'ar-EG' : 'en-US',{dateStyle:'full'}).format(new Date())}</span><LanguageSwitcher/><ThemeToggleButton/>
        </div>
      </header>
      <div
        className="content-viewport"
        data-scrollable={contentScroll.overflow}
        data-scrolled={contentScroll.scrolled}
        data-can-scroll-more={contentScroll.canScrollMore}
      >
        <main ref={contentRef} className="content" dir={direction}>
          {canOpenCurrentPath ? children : <div className="page-enter audit-access-denied" role="alert">
            <p>{locale === 'ar' ? 'ليس لديك صلاحية لعرض هذه الوحدة.' : 'You do not have access to this module.'}</p>
            <Button type="button" variant="outline" onClick={() => navigate(routes[0]?.path ?? '/')}>{locale === 'ar' ? 'العودة إلى الوحدة المتاحة' : 'Go to an available module'}</Button>
          </div>}
        </main>
        <div className="content-scroll-blur content-scroll-blur-top" aria-hidden="true" />
        <div className="content-scroll-blur content-scroll-blur-bottom" aria-hidden="true" />
      </div>
    </div>
  </div></BreadcrumbRegistrationContext.Provider></LocalizedTree>;
}

function PageHeading({ title, action }: { eyebrow?: string; title: string; description?: string; action?: ReactNode }) {
  return <div className="page-heading"><h1>{title}</h1>{action && <div className="heading-actions">{action}</div>}</div>;
}
function AppToastHost() {
  const { direction, locale } = useLanguage();
  const { preferences } = useAskoloTheme();
  return <SonnerToaster
    className="freight-sonner"
    position={direction === 'rtl' ? 'bottom-left' : 'bottom-right'}
    dir={direction}
    theme={preferences.mode}
    richColors
    closeButton={false}
    visibleToasts={4}
    offset={20}
    mobileOffset={12}
    toastOptions={{ closeButtonAriaLabel: locale === 'ar' ? 'إغلاق الإشعار' : 'Dismiss notification' }}
    containerAriaLabel={locale === 'ar' ? 'إشعارات التطبيق' : 'App notifications'}
  />;
}
function NoticeToast({ notice, close }: { notice: Notice; close: () => void }) {
  const { locale } = useLanguage();
  const clearRef = useRef(close);
  const shownRef = useRef<Notice>(null);
  clearRef.current = close;
  useEffect(() => {
    if (!notice) {
      shownRef.current = null;
      return;
    }
    if (shownRef.current === notice) return;
    shownRef.current = notice;
    const action = notice.action
      ? { label: translateText(notice.action.label, locale), onClick: notice.action.onClick }
      : undefined;
    const options = {
      duration: notice.error ? 9000 : notice.action ? 6500 : 3600,
      closeButton: Boolean(notice.error || notice.action),
      ...(action ? { action } : {}),
    };
    const message = translateText(notice.message, locale);
    if (notice.error) toast.error(message, options);
    else if (notice.info) toast.info(message, options);
    else toast.success(message, options);
    clearRef.current();
  }, [notice, locale]);
  return null;
}
function ConfirmDeleteDialog({ open, title, description, onCancel, onConfirm }: {
  open:boolean;
  title:string;
  description:string;
  onCancel:()=>void;
  onConfirm:()=>void;
}) {
  const { locale } = useLanguage();
  return <AlertDialog open={open} onOpenChange={(next)=>{if(!next)onCancel();}}>
    <AlertDialogContent size="sm">
      <AlertDialogHeader>
        <AlertDialogMedia className="bg-destructive/10 text-destructive">
          <Trash2 aria-hidden="true"/>
        </AlertDialogMedia>
        <AlertDialogTitle>{title}</AlertDialogTitle>
        <AlertDialogDescription>{description}</AlertDialogDescription>
      </AlertDialogHeader>
      <AlertDialogFooter>
        <AlertDialogCancel variant="outline" onClick={onCancel}>{translateText('إلغاء', locale)}</AlertDialogCancel>
        <AlertDialogAction variant="destructive" onClick={onConfirm}>{translateText('حذف', locale)}</AlertDialogAction>
      </AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialog>;
}
function LoadingBlock() { const { locale } = useLanguage(); return <div className="loading-block" aria-label={translateText('جارٍ التحميل', locale)}><i/><i/><i/></div>; }
function QueryState({ loading, error, retry, empty, children }: { loading:boolean; error:boolean; retry:()=>void; empty?:boolean; children?:ReactNode }) {
  const { locale } = useLanguage();
  if (loading) return <LoadingBlock/>;
  if (error) return <Alert variant="destructive" className="query-alert"><CircleAlert aria-hidden="true"/><AlertTitle>{translateText('تعذر تحميل البيانات', locale)}</AlertTitle><AlertDescription>{translateText('تحقق من الاتصال ثم حاول مرة أخرى.', locale)}</AlertDescription><Button type="button" variant="outline" onClick={retry}>{translateText('إعادة المحاولة', locale)}</Button></Alert>;
  if (empty) return <Frame spacing="sm" className="empty-frame"><FramePanel><div className="state-panel"><Box aria-hidden="true"/><strong>{translateText('لا توجد بيانات بعد', locale)}</strong><span>{translateText('ستظهر السجلات هنا عند إضافتها إلى النظام.', locale)}</span></div></FramePanel></Frame>;
  return <>{children}</>;
}
function StatusPill({ status }: { status: DeliveryStatus }) {
  const { locale } = useLanguage();
  const style = statusBadgeStyles[status];
  return <Badge variant={style.variant} className={style.className} radius="full">{getStatusNames(locale)[status]}</Badge>;
}
function ReceiptStatusPill({ status }: { status: Receipt['status'] }) {
  const { locale } = useLanguage();
  const labels: Record<Receipt['status'], string> = {
    issued: locale === 'ar' ? 'صادر' : 'Issued',
    paid: locale === 'ar' ? 'مدفوع' : 'Paid',
    refund_partial: locale === 'ar' ? 'مسترد جزئياً' : 'Refund (Partial)',
    refund_full: locale === 'ar' ? 'مسترد بالكامل' : 'Refund (Full)',
  };
  return <Badge variant="outline" radius="full" className={`receipt-status-pill receipt-status-${status}`}>{labels[status]}</Badge>;
}
function ConfirmFinancialActionDialog({ open, title, description, confirmLabel, destructive = false, busy = false, onCancel, onConfirm }: {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  destructive?: boolean;
  busy?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const { locale } = useLanguage();
  return <AlertDialog open={open} onOpenChange={(next) => { if (!next) onCancel(); }}>
    <AlertDialogContent size="sm">
      <AlertDialogHeader>
        <AlertDialogMedia className={destructive ? 'bg-destructive/10 text-destructive' : 'bg-primary/10 text-primary'}>
          {destructive ? <RotateCcw aria-hidden="true"/> : <ReceiptText aria-hidden="true"/>}
        </AlertDialogMedia>
        <AlertDialogTitle>{title}</AlertDialogTitle>
        <AlertDialogDescription>{description}</AlertDialogDescription>
      </AlertDialogHeader>
      <AlertDialogFooter>
        <AlertDialogCancel variant="outline" onClick={onCancel}>{locale === 'ar' ? 'إلغاء' : 'Cancel'}</AlertDialogCancel>
        <AlertDialogAction variant={destructive ? 'destructive' : 'default'} disabled={busy} onClick={onConfirm}>{confirmLabel}</AlertDialogAction>
      </AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialog>;
}
type LineItemRow={itemId:number;itemName:string;quantity:number;unitPrice:number;total:number;sourceDeliveryId?:number;sourceLineItemIndex?:number};
function LineItemsGrid({title,lines,wrapFrame=true,onLineSelect}:{title:string;lines:LineItemRow[];wrapFrame?:boolean;onLineSelect?:(line:LineItemRow)=>void}) {
  const { locale } = useLanguage();
  const columns=useMemo<ColumnDef<DataGridFeatures,LineItemRow>[]>(()=>[
    {accessorKey:'itemName',header:({column})=><DataGridColumnHeader column={column} title={translateText('الصنف', locale)}/>,cell:({row})=>onLineSelect?<button type="button" className="detail-link line-item-view-button" aria-label={locale==='ar'?`عرض تفاصيل ${row.original.itemName}`:`View ${row.original.itemName} details`} onClick={()=>onLineSelect(row.original)}>{row.original.itemName}</button>:<Link href={`/items/${row.original.itemId}`} className="detail-link">{row.original.itemName}</Link>},
    {accessorKey:'quantity',header:({column})=><DataGridColumnHeader column={column} title={translateText('الكمية', locale)}/>},
    {accessorKey:'unitPrice',header:({column})=><DataGridColumnHeader column={column} title={translateText('سعر الوحدة', locale)}/>,cell:({row})=>money(row.original.unitPrice)},
    {accessorKey:'total',header:({column})=><DataGridColumnHeader column={column} title={translateText('الإجمالي', locale)}/>,cell:({row})=><span className="numeric">{money(row.original.total)}</span>},
  ],[locale,onLineSelect]);
  return <ReUiDataGrid title={title} data={lines} columns={columns} emptyMessage={translateText('لا توجد أصناف.', locale)} className="line-items-grid" wrapFrame={wrapFrame} getRowActions={onLineSelect?(line)=>({onView:()=>onLineSelect(line)}):(line)=>({href:`/items/${line.itemId}`})}/>;
}
function SearchBox({ value, onChange, placeholder='ابحث بالاسم أو الرقم' }: { value:string; onChange:(v:string)=>void; placeholder?:string }) {
  const { locale } = useLanguage();
  return <div className="search-box" role="search"><Search size={17}/><Input className="search-input" aria-label={translateText(placeholder, locale)} value={value} onChange={e=>onChange(e.target.value)} placeholder={translateText(placeholder, locale)}/>{value && <Button type="button" variant="ghost" size="icon-xs" aria-label={translateText('مسح البحث', locale)} onClick={()=>onChange('')}><X size={15}/></Button>}</div>;
}
function Modal({ title, onClose, children }: { title:string; onClose:()=>void; children:ReactNode }) {
  const { locale } = useLanguage();
  return <Dialog open onOpenChange={open=>{if(!open)onClose();}}><DialogContent className="modal" showCloseButton={false}><DialogHeader className="modal-header"><div><span className="eyebrow">{translateText('بيانات السجل', locale)}</span><DialogTitle className="modal-title">{title}</DialogTitle></div><DialogClose aria-label={translateText('إغلاق', locale)} render={<Button variant="ghost" size="icon-sm" className="icon-button"/>}><X size={19}/><span className="sr-only">{translateText('إغلاق', locale)}</span></DialogClose></DialogHeader>{children}</DialogContent></Dialog>;
}
function ShipmentDetailsDialog({ deliveryId, onClose }: { deliveryId: number; onClose: () => void }) {
  const { locale, direction } = useLanguage();
  const query = useGetDelivery(deliveryId);
  const [selectedLine, setSelectedLine] = useState<LineItemRow | null>(null);
  const delivery = query.data;
  usePageBreadcrumbs(delivery ? [{ label: delivery.trackingNumber }] : null);
  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="shipment-detail-dialog" showCloseButton={false}>
        <DialogHeader className="modal-header">
          <div>
            <span className="eyebrow">{translateText('بيانات الشحنة', locale)}</span>
            <DialogTitle className="modal-title">
              {delivery ? `${translateText('رقم التتبع', locale)} · ${delivery.trackingNumber}` : translateText('تفاصيل الشحنة', locale)}
            </DialogTitle>
          </div>
          <DialogClose aria-label={translateText('إغلاق', locale)} render={<Button variant="ghost" size="icon-sm" className="icon-button"/>}>
            <X size={19}/><span className="sr-only">{translateText('إغلاق', locale)}</span>
          </DialogClose>
        </DialogHeader>
        {query.isLoading ? <LoadingBlock/> :
          query.isError || !delivery ? (
            <Alert variant="destructive" className="query-alert" role="alert">
              <CircleAlert aria-hidden="true"/>
              <AlertTitle>{translateText('تعذر تحميل البيانات', locale)}</AlertTitle>
              <AlertDescription>{translateText('تحقق من الاتصال ثم حاول مرة أخرى.', locale)}</AlertDescription>
              <Button type="button" variant="outline" onClick={()=>void query.refetch()}>{translateText('إعادة المحاولة', locale)}</Button>
            </Alert>
          ) : (
            <div className="shipment-dialog-body" dir={direction}>
              <div className="shipment-dialog-status">
                <StatusPill status={delivery.status}/>
                <span>{translateText('موعد التسليم المتوقع', locale)}: {date(delivery.scheduledDate)}</span>
              </div>
              <div className="shipment-dialog-info">
                <InfoLine label={translateText('العميل', locale)} value={delivery.clientName}/>
                <InfoLine label={translateText('نقطة الانطلاق', locale)} value={delivery.originAddress}/>
                <InfoLine label={translateText('الوجهة', locale)} value={delivery.destinationAddress}/>
                <InfoLine label={translateText('تاريخ التسليم الفعلي', locale)} value={date(delivery.deliveredAt || undefined)}/>
                {delivery.notes && <InfoLine label={translateText('ملاحظات', locale)} value={delivery.notes}/>}
              </div>
              <LineItemsGrid title={translateText('الأصناف المشحونة', locale)} lines={delivery.lineItems} onLineSelect={setSelectedLine}/>
              <div className="total-line"><span>{translateText('إجمالي الشحنة', locale)}</span><strong>{money(delivery.totalAmount)}</strong></div>
              <div className="modal-actions">
                <Button type="button" variant="outline" onClick={onClose}>{translateText('إغلاق', locale)}</Button>
                <Button nativeButton={false} render={<Link href={`/deliveries/${delivery.id}`}/>} onClick={onClose}>
                  {translateText('فتح التفاصيل الكاملة', locale)}
                </Button>
              </div>
            </div>
          )}
      </DialogContent>
      {delivery && selectedLine && <LineItemDetailDialog source="shipment" reference={delivery.trackingNumber} line={selectedLine} onClose={()=>setSelectedLine(null)}/>}
    </Dialog>
  );
}
function Field({ label, children, wide=false, value, inlineEdit=false }: {
  label:string;
  children:ReactNode;
  wide?:boolean;
  value?:ReactNode;
  inlineEdit?:boolean;
}) {
  return <InlineEditField label={label} value={value} inlineEditing={inlineEdit} className={`field ${wide?'field-wide':''}`}>{children}</InlineEditField>;
}
function SelectField({ label, value, onValueChange, options, placeholder, wide=false, required=false }: {
  label:string;
  value:string|null;
  onValueChange:(value:string|null)=>void;
  options:SelectOption[];
  placeholder:string;
  wide?:boolean;
  required?:boolean;
}) {
  const labelId=useId();
  return <div className={`field ${wide?'field-wide':''}`}><Label id={labelId} className="field-label">{label}</Label><AlignedSelect value={value} onValueChange={onValueChange} options={options} placeholder={placeholder} ariaLabelledBy={labelId} required={required}/></div>;
}

function DashboardPage() {
  const { locale, direction } = useLanguage();
  const auth = useAuth();
  const [, setLocation] = useLocation();
  const ViewAllArrow = direction === 'rtl' ? ArrowLeft : ArrowRight;
  const stats=useGetDashboardStats(), recent=useGetRecentDeliveries();
  const formatShipmentCount=(value:number)=>new Intl.NumberFormat(locale==='ar'?'ar-EG':'en-US').format(value);
  const [selectedDeliveryId, setSelectedDeliveryId] = useState<number | null>(null);
  const stat=stats.data;
  const recentRows=useMemo(()=>recent.data||[],[recent.data]);
  const recentColumns=useMemo<ColumnDef<DataGridFeatures,(typeof recentRows)[number]>[]>(()=>[
    {accessorKey:'trackingNumber',header:({column})=><DataGridColumnHeader column={column} title={translateText('رقم التتبع', locale)}/>,cell:({row})=><button type="button" className="tracking-link tracking-button" onClick={()=>setSelectedDeliveryId(row.original.id)}>{row.original.trackingNumber}</button>},
    {accessorKey:'clientName',header:({column})=><DataGridColumnHeader column={column} title={translateText('العميل', locale)}/>},
    {accessorKey:'destinationAddress',header:({column})=><DataGridColumnHeader column={column} title={translateText('الوجهة', locale)}/>},
    {accessorKey:'status',header:({column})=><DataGridColumnHeader column={column} title={translateText('الحالة', locale)}/>,cell:({row})=><StatusPill status={row.original.status}/>},
    {accessorKey:'totalAmount',header:({column})=><DataGridColumnHeader column={column} title={translateText('القيمة', locale)}/>,cell:({row})=><span className="numeric">{money(row.original.totalAmount)}</span>},
    {accessorKey:'scheduledDate',header:({column})=><DataGridColumnHeader column={column} title={translateText('التاريخ', locale)}/>,cell:({row})=>date(row.original.scheduledDate)},
  ],[locale]);
  return <LocalizedTree><div className="page-enter">
    <h1 className="sr-only">{translateText('نظرة عامة', locale)}</h1>
    {stats.isError&&<div role="alert" className="notice notice-error"><CircleAlert size={17}/>تعذر تحميل مؤشرات الأعمال.<Button type="button" variant="outline" size="sm" onClick={()=>stats.refetch()}>إعادة المحاولة</Button></div>}
    <div className="stats-grid">
      <StatCard title="إجمالي العملاء" value={stat ? formatShipmentCount(stat.totalClients) : undefined} icon={Users} detail="قاعدة العملاء" accent="teal"/>
      <StatCard title="إجمالي الشحنات" value={stat ? formatShipmentCount(stat.totalDeliveries) : undefined} icon={Truck} detail={`${stat ? formatShipmentCount(stat.activeDeliveries) : '—'} شحنة نشطة`} accent="gold"/>
      <StatCard title="إيراد هذا الشهر" value={stat?money(stat.monthlyRevenue,true):undefined} icon={TrendingUp} detail="من الشحنات المسلّمة" accent="coral"/>
      <StatCard title="إيرادات كلية" value={stat?money(stat.totalRevenue,true):undefined} icon={ArrowDownLeft} detail="إجمالي الإيرادات المسجلة" accent="blue"/>
    </div>
    <Suspense fallback={<LoadingBlock />}><DashboardWidgets
      onOpenDelivery={setSelectedDeliveryId}
      onOpenReceipt={id=>setLocation(`/receipts/${id}`)}
      onReviewReturn={id=>setLocation(`/deliveries/${id}`)}
      canReviewReturns={auth.user?.role === 'admin'}
    /></Suspense>
    <section className="recent-section"><div className="panel-heading"><div><span className="eyebrow">آخر التحديثات</span><h2>أحدث الشحنات</h2></div><Button variant="ghost" nativeButton={false} render={<Link href="/deliveries"/>}>كل الشحنات <ViewAllArrow size={15}/></Button></div>
      <QueryState loading={recent.isLoading} error={recent.isError} retry={()=>recent.refetch()} empty={!recent.isLoading&&!!recent.data&&recent.data.length===0}>
        <ReUiDataGrid title="الشحنات الأخيرة" data={recentRows} columns={recentColumns} emptyMessage="لا توجد شحنات حديثة." getRowActions={(delivery)=>({onView:()=>setSelectedDeliveryId(delivery.id)})}/>
      </QueryState>
    </section>
    {selectedDeliveryId !== null && <ShipmentDetailsDialog deliveryId={selectedDeliveryId} onClose={()=>setSelectedDeliveryId(null)}/>}
  </div></LocalizedTree>;
}
function StatCard({title,value,icon:Icon,detail,accent}:{title:string;value?:string|number;icon?:typeof Users;detail:string;accent:string}) {
  return <Frame spacing="sm" className={`stat-card stat-${accent}`}><FramePanel className="stat-card-panel"><div className="stat-top"><FrameTitle>{title}</FrameTitle>{Icon&&<span className="stat-icon"><Icon aria-hidden="true" size={19}/></span>}</div><strong className="stat-value">{value===undefined?<span className="skeleton-number"/>:value}</strong><FrameDescription className="stat-detail">{detail}</FrameDescription></FramePanel></Frame>;
}
function RetryInline({onClick}:{onClick:()=>void}) { const { locale } = useLanguage(); return <div className="compact-empty">{translateText('تعذر التحميل.', locale)} <Button type="button" variant="link" onClick={onClick}>{translateText('إعادة المحاولة', locale)}</Button></div>; }

type ClientForm={name:string;email:string;phone:string;address:string;company:string;notes:string};
const emptyClient:ClientForm={name:'',email:'',phone:'',address:'',company:'',notes:''};
function ClientsPage() {
  const { locale } = useLanguage();
  const query=useListClients(), qc=useQueryClient(), create=useCreateClient(), update=useUpdateClient(), remove=useDeleteClient();
  const [search,setSearch]=useState(''), [editing,setEditing]=useState<number|null>(null), [viewing,setViewing]=useState<ClientRecord|null>(null), [form,setForm]=useState<ClientForm>(emptyClient), [notice,setNotice]=useState<Notice>(null);
  const clientDetail=useGetClient(editing&&editing>0?editing:0);
  const clients=query.data||[];
  const filtered=useMemo(()=>clients.filter(c=>`${c.name} ${c.company||''} ${c.phone} ${c.email}`.toLowerCase().includes(search.toLowerCase())),[clients,search]);
  const refresh=useCallback(()=>qc.invalidateQueries({queryKey:getListClientsQueryKey()}),[qc]);
  const openForm=useCallback((client?:ClientRecord)=>{setEditing(client?.id??0);setForm(client?{name:client.name,email:client.email,phone:client.phone,address:client.address,company:client.company||'',notes:client.notes||''}:emptyClient);},[]);
  function submit(e:FormEvent) {e.preventDefault();const data={...form};const finish=()=>{setEditing(null);setNotice({message:editing?'تم تحديث بيانات العميل':'تمت إضافة العميل'});refresh();}; if(editing){update.mutate({id:editing,data},{onSuccess:finish,onError:()=>setNotice({message:'تعذر حفظ بيانات العميل',error:true})});}else{create.mutate({data},{onSuccess:finish,onError:()=>setNotice({message:'تعذر إضافة العميل',error:true})});}}
  const [deleteTarget,setDeleteTarget]=useState<{id:number;name:string}|null>(null);
  const del=useCallback((id:number,name:string)=>setDeleteTarget({id,name}),[]);
  const confirmDelete=useCallback(()=>{if(!deleteTarget)return;const {id}=deleteTarget;setDeleteTarget(null);remove.mutate({id},{onSuccess:()=>{setNotice({message:'تم حذف العميل'});refresh()},onError:()=>setNotice({message:'تعذر حذف العميل',error:true})});},[deleteTarget,remove,refresh]);
  const columns=useMemo<ColumnDef<DataGridFeatures,ClientRecord>[]>(()=>[
    {accessorKey:'name',header:({column})=><DataGridColumnHeader column={column} title={translateText('العميل', locale)}/>,cell:({row})=><button type="button" className="entity-name detail-link client-name-button" onClick={()=>setViewing(row.original)}><span className="initial-avatar">{row.original.name.slice(0,1)}</span><strong>{row.original.name}</strong></button>},
    {accessorKey:'company',header:({column})=><DataGridColumnHeader column={column} title={translateText('الشركة', locale)}/>,cell:({row})=>row.original.company||'—'},
    {accessorKey:'phone',header:({column})=><DataGridColumnHeader column={column} title={translateText('الهاتف', locale)}/>,cell:({row})=><span dir="ltr" className="numeric">{row.original.phone}</span>},
    {accessorKey:'email',header:({column})=><DataGridColumnHeader column={column} title={translateText('البريد الإلكتروني', locale)}/>,cell:({row})=><span className="email-cell" title={row.original.email} aria-label={row.original.email} tabIndex={0}>{row.original.email}</span>},
    {accessorKey:'address',header:({column})=><DataGridColumnHeader column={column} title={translateText('العنوان', locale)}/>,cell:({row})=><span className="address-cell" title={row.original.address}>{row.original.address}</span>},
  ],[locale]);
  return <LocalizedTree><div className="page-enter"><NoticeToast notice={notice} close={()=>setNotice(null)}/>
    <div className="toolbar"><SearchBox value={search} onChange={setSearch} placeholder="ابحث باسم العميل أو الشركة أو الهاتف"/><div className="toolbar-actions"><Button type="button" onClick={()=>openForm()}><Plus size={17}/> إضافة عميل</Button></div></div>
    <QueryState loading={query.isLoading} error={query.isError} retry={()=>query.refetch()} empty={!query.isLoading&&clients.length===0}>
       <ReUiDataGrid title="دليل العملاء" description="انقر بزر الفأرة الأيمن على أي صف لعرض إجراءاته." data={filtered} columns={columns} emptyMessage="لا توجد نتائج مطابقة." getRowActions={(client)=>({onView:()=>setViewing(client),onEdit:()=>openForm(client),onDelete:()=>del(client.id,client.name)})}/>
    </QueryState>
    {editing!==null&&<Modal title={editing?'تعديل بيانات العميل':'إضافة عميل جديد'} onClose={()=>setEditing(null)}>{editing>0&&clientDetail.isLoading&&<p className="muted">جارٍ تحميل أحدث بيانات العميل…</p>}<form className="form-grid" onSubmit={submit} key={editing}>
      <Field label="اسم العميل" value={form.name} inlineEdit={editing>0}><Input required value={form.name} onChange={e=>setForm({...form,name:e.target.value})}/></Field><Field label="الشركة" value={form.company} inlineEdit={editing>0}><Input value={form.company} onChange={e=>setForm({...form,company:e.target.value})}/></Field>
      <Field label="البريد الإلكتروني" value={form.email} inlineEdit={editing>0}><Input type="email" value={form.email} onChange={e=>setForm({...form,email:e.target.value})}/></Field><Field label="رقم الهاتف" value={form.phone} inlineEdit={editing>0}><Input required value={form.phone} onChange={e=>setForm({...form,phone:e.target.value})}/></Field>
      <Field label="العنوان" value={form.address} inlineEdit={editing>0} wide><Input required value={form.address} onChange={e=>setForm({...form,address:e.target.value})}/></Field><Field label="ملاحظات" value={form.notes} inlineEdit={editing>0} wide><Textarea rows={3} value={form.notes} onChange={e=>setForm({...form,notes:e.target.value})}/></Field>
      <div className="modal-actions"><Button type="button" variant="outline" onClick={()=>setEditing(null)}>إلغاء</Button><Button type="submit" disabled={create.isPending||update.isPending}>{create.isPending||update.isPending?'جارٍ الحفظ…':'حفظ بيانات العميل'}</Button></div>
    </form></Modal>}
    {viewing&&<ClientDetailsDialog client={viewing} onClose={()=>setViewing(null)}/>}
    <ConfirmDeleteDialog open={Boolean(deleteTarget)} title="حذف العميل؟" description={deleteTarget?`سيتم حذف العميل «${deleteTarget.name}». لا يمكن التراجع عن هذا الإجراء.`:''} onCancel={()=>setDeleteTarget(null)} onConfirm={confirmDelete}/>
  </div></LocalizedTree>;
}

function ClientDetailPage() {
  const params=useParams<{id:string}>(), id=Number(params.id);
  if(!Number.isSafeInteger(id)||id<1)return <NotFound/>;
  return <ClientDetailRecord clientId={id}/>;
}
function ClientDetailRecord({clientId}:{clientId:number}) {
  const { locale } = useLanguage();
  const query=useGetClient(clientId);
  const deliveriesQuery=useListDeliveries({clientId}),receiptsQuery=useListReceipts({clientId});
  const [selectedDeliveryId,setSelectedDeliveryId]=useState<number|null>(null);
  usePageBreadcrumbs(query.data ? [{ label: query.data.name }] : null);
  const clientDeliveries=deliveriesQuery.data||[];
  const clientReceipts=receiptsQuery.data||[];
  const netDeliveredRevenue=Math.max(0,
    clientDeliveries.filter(delivery=>delivery.status==='delivered').reduce((sum,delivery)=>sum+delivery.totalAmount,0)
      - clientReceipts.reduce((sum,receipt)=>sum+receipt.refundedAmount,0),
  );
  const shipmentColumns=useMemo<ColumnDef<DataGridFeatures,Delivery>[]>(()=>[
    {accessorKey:'trackingNumber',header:({column})=><DataGridColumnHeader column={column} title={translateText('رقم التتبع',locale)}/>,cell:({row})=><button type="button" className="tracking-link tracking-button" onClick={()=>setSelectedDeliveryId(row.original.id)}>{row.original.trackingNumber}</button>},
    {accessorKey:'status',header:({column})=><DataGridColumnHeader column={column} title={translateText('الحالة',locale)}/>,cell:({row})=><StatusPill status={row.original.status}/>},
    {accessorKey:'scheduledDate',header:({column})=><DataGridColumnHeader column={column} title={translateText('موعد التسليم',locale)}/>,cell:({row})=>date(row.original.scheduledDate)},
    {accessorKey:'totalAmount',header:({column})=><DataGridColumnHeader column={column} title={translateText('القيمة',locale)}/>,cell:({row})=><span className="numeric">{money(row.original.totalAmount)}</span>},
  ],[locale]);
  const activity=useMemo(()=>{
    const now=new Date();
    return Array.from({length:12},(_,index)=>{
      const monthDate=new Date(now.getFullYear(),now.getMonth()-(11-index),1);
      const count=clientDeliveries.filter((delivery)=>{const created=new Date(delivery.createdAt);return created.getFullYear()===monthDate.getFullYear()&&created.getMonth()===monthDate.getMonth()}).length;
      return {key:`${monthDate.getFullYear()}-${monthDate.getMonth()}`,label:monthDate.toLocaleDateString(locale==='ar'?'ar-EG':'en-US',{month:'short'}),count};
    });
  },[clientDeliveries,locale]);
  if(query.isLoading||deliveriesQuery.isLoading||receiptsQuery.isLoading)return <LoadingBlock/>;
  if(query.isError||deliveriesQuery.isError||receiptsQuery.isError||!query.data)return <QueryState loading={false} error retry={()=>{void query.refetch();void deliveriesQuery.refetch();void receiptsQuery.refetch();}}/>;
  const client=query.data;
  return <LocalizedTree><div className="page-enter">
    <div className="back-line"><Link href="/clients" className="subtle-link"><ArrowLeft size={15}/> العودة إلى العملاء</Link></div>
    <PageHeading eyebrow="ملف العميل" title={client.name} description={client.company||'تفاصيل التواصل والعنوان المسجل.'}/>
     <div className="client-metric-grid">
       <StatCard title={locale==='ar'?'إجمالي الشحنات':'Total shipments'} value={clientDeliveries.length} icon={Truck} detail={locale==='ar'?'كل الشحنات المسجلة للعميل':'All shipments recorded for this client'} accent="teal"/>
       <StatCard title={locale==='ar'?'القيمة الإجمالية':'Total shipment value'} value={money(clientDeliveries.reduce((sum,delivery)=>sum+delivery.totalAmount,0),true)} icon={TrendingUp} detail={locale==='ar'?'إجمالي قيمة الشحنات':'Combined value of shipments'} accent="blue"/>
        <StatCard title={locale==='ar'?'صافي الإيراد':'Net revenue'} value={money(netDeliveredRevenue,true)} icon={ReceiptText} detail={locale==='ar'?'إيراد الشحنات المسلّمة بعد خصم المبالغ المستردة':'Delivered revenue after recorded refunds'} accent="teal"/>
     </div>
     <div className="client-detail-grid">
      <Frame spacing="sm"><FramePanel><FrameHeader><FrameTitle>معلومات التواصل</FrameTitle><FrameDescription>بيانات العميل المسجلة في النظام.</FrameDescription></FrameHeader><InfoLine label="الشركة" value={client.company||'—'}/><InfoLine label="رقم الهاتف" value={client.phone}/><InfoLine label="البريد الإلكتروني" value={client.email||'—'}/></FramePanel></Frame>
      <Frame spacing="sm"><FramePanel><FrameHeader><FrameTitle>العنوان والملاحظات</FrameTitle><FrameDescription>معلومات مرتبطة بالتعاملات.</FrameDescription></FrameHeader><InfoLine label="العنوان" value={client.address}/><InfoLine label="ملاحظات" value={client.notes||'لا توجد ملاحظات'}/></FramePanel></Frame>
    </div>
     {!deliveriesQuery.isError&&<Frame spacing="sm" className="client-activity-card"><FramePanel><FrameHeader><FrameTitle>{locale==='ar'?'نشاط العميل':'Client activity'}</FrameTitle><FrameDescription>{locale==='ar'?'عدد الشحنات خلال آخر 12 شهراً':'Monthly shipment activity over the last 12 months'}</FrameDescription></FrameHeader><div className="activity-heatmap" role="list" aria-label={locale==='ar'?'نشاط العميل خلال 12 شهراً':'Client activity for the last 12 months'}>{activity.map((month)=>{const intensity=month.count===0?0:Math.min(4,Math.ceil(month.count/2));return <div className="activity-heatmap-month" role="listitem" key={month.key}><span>{month.label}</span><i className={`heat-level-${intensity}`} title={`${month.count} ${locale==='ar'?'شحنة':'shipments'}`} aria-label={`${month.label}: ${month.count} ${locale==='ar'?'شحنة':'shipments'}`}/><small>{month.count}</small></div>})}</div></FramePanel></Frame>}
     <QueryState loading={deliveriesQuery.isLoading} error={deliveriesQuery.isError} retry={()=>deliveriesQuery.refetch()} empty={!deliveriesQuery.isLoading&&clientDeliveries.length===0}>
       <ReUiDataGrid title={locale==='ar'?'شحنات العميل':'Client shipments'} data={clientDeliveries} columns={shipmentColumns} emptyMessage={locale==='ar'?'لا توجد شحنات لهذا العميل.':'This client has no shipments.'} getRowActions={(delivery)=>({onView:()=>setSelectedDeliveryId(delivery.id)})}/>
     </QueryState>
     {selectedDeliveryId!==null&&<ShipmentDetailsDialog deliveryId={selectedDeliveryId} onClose={()=>setSelectedDeliveryId(null)}/>}
  </div></LocalizedTree>;
}

function ClientDetailsDialog({client,onClose}:{client:ClientRecord;onClose:()=>void}) {
  const {locale}=useLanguage();
  return <Modal title={locale==='ar'?'تفاصيل العميل':'Client details'} onClose={onClose}>
    <div className="client-dialog-profile">
      <span className="initial-avatar">{client.name.slice(0,1)}</span>
      <div><strong>{client.name}</strong><span>{client.company||'—'}</span></div>
    </div>
    <div className="client-dialog-details">
      <InfoLine label={locale==='ar'?'البريد الإلكتروني':'Email'} value={client.email||'—'}/>
      <InfoLine label={locale==='ar'?'رقم الهاتف':'Phone'} value={client.phone||'—'}/>
      <InfoLine label={locale==='ar'?'العنوان':'Address'} value={client.address||'—'}/>
      {client.notes&&<InfoLine label={locale==='ar'?'ملاحظات':'Notes'} value={client.notes}/>}
    </div>
    <div className="modal-actions">
      <Button type="button" variant="outline" onClick={onClose}>{locale==='ar'?'إغلاق':'Close'}</Button>
      <Button nativeButton={false} render={<Link href={`/clients/${client.id}`} onClick={onClose}/>}>{locale==='ar'?'الملف الكامل':'Full client page'}</Button>
    </div>
  </Modal>;
}

function ClientPopover({clientId,name,company,email,phone,address}:{clientId?:number;name:string;company?:string|null;email?:string|null;phone?:string|null;address?:string|null}) {
  const {locale,direction}=useLanguage();
  const contactLabel=locale==='ar'?'بيانات العميل':'Client contact';
  return <Popover>
    <PopoverTrigger render={<button type="button" className="client-popover-trigger" aria-label={`${contactLabel}: ${name}`} title={contactLabel}>{name}</button>}/>
    <PopoverContent align="start" dir={direction} className="client-popover-content">
      <div className="client-popover-heading"><span className="initial-avatar">{name.slice(0,1)}</span><div><strong>{name}</strong><small>{company||contactLabel}</small></div></div>
      <div className="client-popover-fields">
        <InfoLine label={locale==='ar'?'البريد الإلكتروني':'Email'} value={email||'—'}/>
        <InfoLine label={locale==='ar'?'رقم الهاتف':'Phone'} value={phone||'—'}/>
        {address&&<InfoLine label={locale==='ar'?'العنوان':'Address'} value={address}/>}
      </div>
      {clientId&&<Button variant="outline" size="sm" nativeButton={false} render={<Link href={`/clients/${clientId}`}/>}>{locale==='ar'?'الملف الكامل':'Full client page'}</Button>}
    </PopoverContent>
  </Popover>;
}

type ItemForm={name:string;code:string;description:string;category:string;unitPrice:string;unit:string;weight:string;dimensions:string};
const emptyItem:ItemForm={name:'',code:'',description:'',category:'',unitPrice:'',unit:'قطعة',weight:'',dimensions:''};
const emptyItemForLocale=(locale:'ar'|'en'):ItemForm=>({...emptyItem,unit:locale==='en'?'piece':'قطعة'});
function ItemsPage() {
  const { locale, direction } = useLanguage();
  const query=useListItems(),categoriesQuery=useListItemCategories(),qc=useQueryClient(),create=useCreateItem(),createCategory=useCreateItemCategory(),update=useUpdateItem(),remove=useDeleteItem();
  const [search,setSearch]=useState(''),[categoryFilter,setCategoryFilter]=useState(''),[unitFilter,setUnitFilter]=useState(''),[editing,setEditing]=useState<number|null>(null),[viewing,setViewing]=useState<Item|null>(null),[form,setForm]=useState<ItemForm>(()=>emptyItemForLocale(locale)),[notice,setNotice]=useState<Notice>(null);
  const [categoryDialog,setCategoryDialog]=useState(false),[categoryName,setCategoryName]=useState('');
  const itemDetail=useGetItem(editing&&editing>0?editing:0);
  const data=query.data||[];
  const categories=useMemo(()=>{
    const names=new Map<string,string>();
    for(const category of categoriesQuery.data||[])names.set(category.name.toLocaleLowerCase(),category.name);
    for(const item of data)if(!names.has(item.category.toLocaleLowerCase()))names.set(item.category.toLocaleLowerCase(),item.category);
    return [...names.values()].sort((a,b)=>a.localeCompare(b,locale));
  },[categoriesQuery.data,data,locale]);
  const units=useMemo(()=>[...new Set(data.map(item=>item.unit))].sort((a,b)=>a.localeCompare(b,locale)),[data,locale]);
  const filtered=useMemo(()=>{
    const term=search.trim().toLocaleLowerCase(locale);
    return data.filter(item=>
      (!term||`${item.name} ${item.code||''} ${item.category} ${item.description||''}`.toLocaleLowerCase(locale).includes(term))&&
      (!categoryFilter||item.category.toLocaleLowerCase()===categoryFilter.toLocaleLowerCase())&&
      (!unitFilter||item.unit===unitFilter),
    );
  },[data,search,categoryFilter,unitFilter,locale]);
  const refresh=useCallback(()=>{
    void qc.invalidateQueries({queryKey:getListItemsQueryKey()});
    void qc.invalidateQueries({queryKey:getListItemCategoriesQueryKey()});
  },[qc]);
  const openForm=useCallback((item?:Item)=>{setEditing(item?.id??0);setForm(item?{name:item.name,code:item.code||'',description:item.description||'',category:item.category,unitPrice:String(item.unitPrice),unit:item.unit,weight:item.weight?String(item.weight):'',dimensions:item.dimensions||''}:emptyItemForLocale(locale));},[locale]);
  function submit(e:FormEvent){e.preventDefault();const data={name:form.name,code:form.code.trim()||null,description:form.description,category:form.category,unitPrice:Number(form.unitPrice),unit:form.unit,...(form.weight?{weight:Number(form.weight)}:{}),...(form.dimensions?{dimensions:form.dimensions}:{})};const done=()=>{setEditing(null);setNotice({message:editing?'تم تحديث الصنف':'تمت إضافة الصنف'});refresh();};if(editing)update.mutate({id:editing,data},{onSuccess:done,onError:()=>setNotice({message:'تعذر حفظ الصنف أو أن الرمز مستخدم بالفعل',error:true})});else create.mutate({data},{onSuccess:done,onError:()=>setNotice({message:'تعذر إضافة الصنف أو أن الرمز مستخدم بالفعل',error:true})});}
  function submitCategory(e:FormEvent){
    e.preventDefault();
    const name=categoryName.trim();
    if(!name)return;
    createCategory.mutate({data:{name}},{onSuccess:category=>{
      qc.setQueryData<ItemCategory[]>(getListItemCategoriesQueryKey(),current=>
        [...(current||[]).filter(entry=>entry.name.toLocaleLowerCase()!==category.name.toLocaleLowerCase()),category]
          .sort((a,b)=>a.name.localeCompare(b.name,locale)),
      );
      setCategoryDialog(false);
      setCategoryName('');
      setNotice({message:locale==='ar'?'تمت إضافة الفئة':'Category added'});
    },onError:()=>setNotice({message:locale==='ar'?'تعذر إضافة الفئة. قد تكون موجودة بالفعل.':'Could not add category. It may already exist.',error:true})});
  }
  const [deleteTarget,setDeleteTarget]=useState<Item|null>(null);
  const del=useCallback((item:Item)=>setDeleteTarget(item),[]);
  const confirmDelete=useCallback(()=>{if(!deleteTarget)return;const {id}=deleteTarget;setDeleteTarget(null);remove.mutate({id},{onSuccess:()=>{setNotice({message:'تم حذف الصنف'});refresh()},onError:()=>setNotice({message:'تعذر حذف الصنف',error:true})});},[deleteTarget,remove,refresh]);
  const columns=useMemo<ColumnDef<DataGridFeatures,Item>[]>(()=>[
    {accessorKey:'name',header:({column})=><DataGridColumnHeader column={column} title={translateText('الصنف', locale)}/>,cell:({row})=><button type="button" className="entity-name detail-link item-name-button" onClick={()=>setViewing(row.original)}><span className="item-icon"><Package aria-hidden="true" size={17}/></span><strong>{row.original.name}</strong></button>},
    {accessorKey:'code',header:({column})=><DataGridColumnHeader column={column} title={locale==='ar'?'الرمز':'Code'}/>,cell:({row})=><span className="item-code-cell mono" dir="ltr" title={row.original.code||undefined}>{row.original.code||'—'}</span>},
    {accessorKey:'category',header:({column})=><DataGridColumnHeader column={column} title={translateText('الفئة', locale)}/>,cell:({row})=><Badge variant="outline" title={row.original.category}>{row.original.category}</Badge>},
    {accessorKey:'description',header:({column})=><DataGridColumnHeader column={column} title={translateText('الوصف', locale)}/>,cell:({row})=><span className="item-description-cell" title={row.original.description||undefined}>{row.original.description||'—'}</span>},
    {accessorKey:'unitPrice',header:({column})=><DataGridColumnHeader column={column} title={translateText('سعر الوحدة', locale)}/>,meta:{headerClassName:'text-end [&>div]:justify-end',cellClassName:'text-end tabular-nums'},cell:({row})=><span className="numeric">{money(row.original.unitPrice)}</span>},
    {accessorKey:'unit',header:({column})=><DataGridColumnHeader column={column} title={translateText('الوحدة', locale)}/>},
    {accessorKey:'weight',header:({column})=><DataGridColumnHeader column={column} title={translateText('الوزن', locale)}/>,cell:({row})=>row.original.weight?`${row.original.weight} ${translateText('كجم',locale)}`:'—'},
  ],[locale]);
  return <LocalizedTree><div className="page-enter"><NoticeToast notice={notice} close={()=>setNotice(null)}/>
    <div className="toolbar inventory-toolbar">
      <SearchBox value={search} onChange={setSearch} placeholder="ابحث عن صنف أو فئة"/>
      <div className="inventory-filters">
        <div className="filter-select"><span>{locale==='ar'?'الفئة':'Category'}</span><AlignedSelect value={categoryFilter||null} onValueChange={value=>setCategoryFilter(value||'')} placeholder={locale==='ar'?'كل الفئات':'All categories'} ariaLabel={locale==='ar'?'تصفية حسب الفئة':'Filter by category'} className="filter-trigger" size="sm" options={categories.map(name=>({value:name,label:name}))}/></div>
        <div className="filter-select"><span>{locale==='ar'?'الوحدة':'Unit'}</span><AlignedSelect value={unitFilter||null} onValueChange={value=>setUnitFilter(value||'')} placeholder={locale==='ar'?'كل الوحدات':'All units'} ariaLabel={locale==='ar'?'تصفية حسب وحدة القياس':'Filter by unit'} className="filter-trigger" size="sm" options={units.map(unit=>({value:unit,label:unit}))}/></div>
      </div>
      <div className="toolbar-actions">
        <DropdownMenu>
          <DropdownMenuTrigger render={<Button type="button"><Plus size={17}/>{locale==='ar'?'إجراءات':'Actions'}<ChevronDown size={15}/></Button>}/>
          <DropdownMenuContent align={direction==='rtl'?'end':'start'} dir={direction}>
            <DropdownMenuItem onClick={()=>openForm()}><Package size={16}/>{locale==='ar'?'إضافة صنف':'Add item'}</DropdownMenuItem>
            <DropdownMenuItem onClick={()=>{setCategoryName('');setCategoryDialog(true);}}><Tag size={16}/>{locale==='ar'?'إضافة فئة':'Add category'}</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </div>
    <QueryState loading={query.isLoading} error={query.isError} retry={()=>query.refetch()} empty={!query.isLoading&&data.length===0}>
       <ReUiDataGrid title="أصناف المخزون" description="انقر بزر الفأرة الأيمن على أي صف لعرض إجراءاته." data={filtered} columns={columns} emptyMessage="لا توجد أصناف مطابقة." getRowActions={(item)=>({onView:()=>setViewing(item),onEdit:()=>openForm(item),onDelete:()=>del(item)})}/>
    </QueryState>
    {editing!==null&&<Modal title={editing?'تعديل بيانات الصنف':'إضافة صنف للمخزون'} onClose={()=>setEditing(null)}>{editing>0&&itemDetail.isLoading&&<p className="muted">جارٍ تحميل أحدث بيانات الصنف…</p>}<form className="form-grid" onSubmit={submit} key={editing}>
       <Field label={locale==='ar'?'اسم الصنف':'Item name'} value={form.name} inlineEdit={editing>0}><Input required value={form.name} onChange={e=>setForm({...form,name:e.target.value})}/></Field><Field label={locale==='ar'?'الرمز':'Code'} value={form.code} inlineEdit={editing>0}><Input dir="ltr" maxLength={64} pattern="[A-Za-z0-9._-]*" value={form.code} onChange={e=>setForm({...form,code:e.target.value.toUpperCase()})}/></Field>
       <Field label={locale==='ar'?'الفئة':'Category'} value={form.category} inlineEdit={editing>0}><AlignedSelect value={form.category||null} onValueChange={value=>setForm({...form,category:value||''})} placeholder={locale==='ar'?'اختر فئة':'Select a category'} ariaLabel={locale==='ar'?'فئة الصنف':'Item category'} required options={categories.map(name=>({value:name,label:name}))}/></Field>
      <Field label={locale==='ar'?'سعر الوحدة':'Unit price'} value={form.unitPrice} inlineEdit={editing>0}><Input required type="number" min="0" step="0.01" value={form.unitPrice} onChange={e=>setForm({...form,unitPrice:e.target.value})}/></Field><Field label={locale==='ar'?'وحدة القياس':'Unit'} value={form.unit} inlineEdit={editing>0}><Input required value={form.unit} onChange={e=>setForm({...form,unit:e.target.value})}/></Field>
      <Field label="الوزن (كجم)" value={form.weight} inlineEdit={editing>0}><Input type="number" min="0" step="0.1" value={form.weight} onChange={e=>setForm({...form,weight:e.target.value})}/></Field><Field label="الأبعاد" value={form.dimensions} inlineEdit={editing>0}><Input value={form.dimensions} onChange={e=>setForm({...form,dimensions:e.target.value})}/></Field>
      <Field label="الوصف" value={form.description} inlineEdit={editing>0} wide><Textarea rows={3} value={form.description} onChange={e=>setForm({...form,description:e.target.value})}/></Field>
      <div className="modal-actions"><Button type="button" variant="outline" onClick={()=>setEditing(null)}>إلغاء</Button><Button type="submit" disabled={create.isPending||update.isPending}>حفظ الصنف</Button></div>
    </form></Modal>}
    {viewing&&<ItemDetailsDialog item={viewing} onClose={()=>setViewing(null)}/>}
    {categoryDialog&&<Modal title={locale==='ar'?'إضافة فئة للمخزون':'Add inventory category'} onClose={()=>setCategoryDialog(false)}><form className="form-grid category-form" onSubmit={submitCategory}>
      <Field label={locale==='ar'?'اسم الفئة':'Category name'} wide><Input required maxLength={80} autoFocus value={categoryName} onChange={e=>setCategoryName(e.target.value)} placeholder={locale==='ar'?'مثال: مواد تغليف':'e.g. Packaging materials'}/></Field>
      <div className="modal-actions field-wide"><Button type="button" variant="outline" onClick={()=>setCategoryDialog(false)}>{locale==='ar'?'إلغاء':'Cancel'}</Button><Button type="submit" disabled={createCategory.isPending||!categoryName.trim()}>{locale==='ar'?'حفظ الفئة':'Save category'}</Button></div>
    </form></Modal>}
    <ConfirmDeleteDialog open={Boolean(deleteTarget)} title="حذف الصنف؟" description={deleteTarget?`سيتم حذف الصنف «${deleteTarget.name}». لا يمكن التراجع عن هذا الإجراء.`:''} onCancel={()=>setDeleteTarget(null)} onConfirm={confirmDelete}/>
  </div></LocalizedTree>;
}

function ItemDetailPage() {
  const params=useParams<{id:string}>(), id=Number(params.id);
  if(!Number.isSafeInteger(id)||id<1)return <NotFound/>;
  return <ItemDetailRecord itemId={id}/>;
}
function ItemDetailRecord({itemId}:{itemId:number}) {
  const { locale } = useLanguage();
  const query=useGetItem(itemId);
  const deliveryQuery=useListDeliveries();
  usePageBreadcrumbs(query.data ? [{ label: query.data.name }] : null);
  if(query.isLoading||deliveryQuery.isLoading)return <LoadingBlock/>;
  if(query.isError||!query.data)return <QueryState loading={false} error retry={()=>query.refetch()}/>;
  const item=query.data;
  const matchingLines=(deliveryQuery.data||[]).flatMap((delivery)=>delivery.lineItems.filter((line)=>line.itemId===item.id).map((line)=>({delivery,line})));
  const totalQuantity=matchingLines.reduce((sum,{line})=>sum+line.quantity,0);
  const totalValue=matchingLines.reduce((sum,{line})=>sum+line.total,0);
  return <LocalizedTree><div className="page-enter">
    <div className="back-line"><Link href="/items" className="subtle-link"><ArrowLeft size={15}/> العودة إلى المخزون</Link></div>
    <PageHeading eyebrow="تفاصيل المخزون" title={item.name} description={item.category}/>
    <div className="client-detail-grid">
      <Frame spacing="sm"><FramePanel><FrameHeader><FrameTitle>بيانات الصنف</FrameTitle><FrameDescription>الوصف والتصنيف المسجلان.</FrameDescription></FrameHeader><InfoLine label={locale==='ar'?'الرمز':'Code'} value={item.code||'—'} mono/><InfoLine label="الفئة" value={item.category}/><InfoLine label="الوحدة" value={item.unit}/><InfoLine label="الوصف" value={item.description||'لا يوجد وصف'}/></FramePanel></Frame>
      <Frame spacing="sm"><FramePanel><FrameHeader><FrameTitle>التسعير والمقاييس</FrameTitle><FrameDescription>القيم المستخدمة عند إنشاء الشحنات.</FrameDescription></FrameHeader><InfoLine label="سعر الوحدة" value={money(item.unitPrice)}/><InfoLine label="الوزن" value={item.weight?`${item.weight} ${translateText('كجم', locale)}`:'—'}/><InfoLine label="الأبعاد" value={item.dimensions||'—'}/></FramePanel></Frame>
    </div>
    {deliveryQuery.isError?<div role="alert" className="notice notice-error"><CircleAlert aria-hidden="true"/><span>{locale==='ar'?'تعذر تحميل مقاييس الصنف.':'Could not load item metrics.'}</span><Button type="button" variant="outline" size="sm" onClick={()=>deliveryQuery.refetch()}>{locale==='ar'?'إعادة المحاولة':'Retry'}</Button></div>:<div className="client-metric-grid">
      <StatCard title={locale==='ar'?'عدد الشحنات':'Shipments'} value={new Set(matchingLines.map(({delivery})=>delivery.id)).size} icon={Truck} detail={locale==='ar'?'الشحنات التي تحتوي على هذا الصنف':'Shipments containing this item'} accent="teal"/>
      <StatCard title={locale==='ar'?'إجمالي الكمية':'Total quantity'} value={totalQuantity} icon={Package} detail={locale==='ar'?'الوحدات المشحونة':'Units shipped'} accent="gold"/>
      <StatCard title={locale==='ar'?'قيمة الشحنات':'Shipment value'} value={money(totalValue,true)} icon={TrendingUp} detail={locale==='ar'?'إجمالي قيمة هذا الصنف':'Total value of this item in shipments'} accent="blue"/>
    </div>}
  </div></LocalizedTree>;
}

function ItemDetailsDialog({item,onClose}:{item:Item;onClose:()=>void}) {
  const {locale}=useLanguage();
  return <Modal title={locale==='ar'?'تفاصيل الصنف':'Item details'} onClose={onClose}>
    <div className="client-dialog-profile"><span className="item-icon"><Package size={17}/></span><div><strong>{item.name}</strong><span>{item.code||'—'} · {item.category}</span></div></div>
    <div className="client-dialog-details">
      <InfoLine label={locale==='ar'?'الوصف':'Description'} value={item.description||'—'}/>
      <InfoLine label={locale==='ar'?'سعر الوحدة':'Unit price'} value={money(item.unitPrice)}/>
      <InfoLine label={locale==='ar'?'الوحدة':'Unit'} value={item.unit}/>
      <InfoLine label={locale==='ar'?'الوزن':'Weight'} value={item.weight?`${item.weight} ${translateText('كجم',locale)}`:'—'}/>
      <InfoLine label={locale==='ar'?'الأبعاد':'Dimensions'} value={item.dimensions||'—'}/>
    </div>
    <div className="modal-actions"><Button type="button" variant="outline" onClick={onClose}>{locale==='ar'?'إغلاق':'Close'}</Button><Button nativeButton={false} render={<Link href={`/items/${item.id}`} onClick={onClose}/>}>{locale==='ar'?'الصفحة الكاملة':'Full item page'}</Button></div>
  </Modal>;
}

type DeliveryForm={clientId:string;originAddress:string;destinationAddress:string;scheduledDate:string;notes:string;itemId:string;quantity:string;issueReceipt:boolean};
const emptyDelivery:DeliveryForm={clientId:'',originAddress:'',destinationAddress:'',scheduledDate:new Date().toISOString().slice(0,10),notes:'',itemId:'',quantity:'1',issueReceipt:false};
function DeliveriesPage() {
  const { locale } = useLanguage();
  const statusNames = getStatusNames(locale);
  const allStatusesLabel = translateText('كل الحالات', locale);
  const [search,setSearch]=useState(''),[filter,setFilter]=useState<DeliveryStatus | ''>(''),[open,setOpen]=useState(false),[form,setForm]=useState<DeliveryForm>(emptyDelivery),[notice,setNotice]=useState<Notice>(null),[selectedDeliveryId,setSelectedDeliveryId]=useState<number|null>(null);
  const query=useListDeliveries(),receipts=useListReceipts(),clients=useListClients(),items=useListItems(),qc=useQueryClient(),create=useCreateDelivery(),updateStatus=useUpdateDeliveryStatus(),cancel=useCancelDelivery();
  const list=query.data||[], filtered=useMemo(()=>list.filter(d=>(!filter||d.status===filter)&&`${d.trackingNumber} ${d.clientName} ${d.originAddress} ${d.destinationAddress}`.toLowerCase().includes(search.toLowerCase())),[list,filter,search]);
  const receiptDeliveryIds=useMemo(()=>new Set((receipts.data||[]).flatMap(receipt=>receipt.deliveryIds?.length?receipt.deliveryIds:[receipt.deliveryId])),[receipts.data]);
  const refresh=useCallback(()=>qc.invalidateQueries({queryKey:getListDeliveriesQueryKey()}),[qc]);
  function submit(e:FormEvent){e.preventDefault();const client=clients.data?.find(c=>c.id===Number(form.clientId));if(!client){setNotice({message:'اختر عميلاً صالحاً للشحنة',error:true});return;}const item=items.data?.find(i=>i.id===Number(form.itemId));if(!item){setNotice({message:'اختر صنفاً صالحاً للشحنة',error:true});return;}create.mutate({data:{clientId:client.id,originAddress:form.originAddress,destinationAddress:form.destinationAddress,scheduledDate:new Date(form.scheduledDate).toISOString(),notes:form.notes,issueReceipt:form.issueReceipt,lineItems:[{itemId:item.id,quantity:Number(form.quantity),unitPrice:item.unitPrice}]}},{onSuccess:d=>{setOpen(false);setForm(emptyDelivery);setNotice({message:form.issueReceipt?'تم إنشاء الشحنة وإصدار الإيصال':'تم إنشاء الشحنة',action:{label:form.issueReceipt?'عرض الإيصال':'عرض الشحنة',onClick:()=>form.issueReceipt&&d.receiptId?window.location.assign(`/receipts/${d.receiptId}`):setSelectedDeliveryId(d.id)}});refresh();if(d.receiptId)qc.invalidateQueries({queryKey:getListReceiptsQueryKey()});},onError:()=>setNotice({message:'تعذر إنشاء الشحنة',error:true})});}
   const status=useCallback((d:Delivery,next:DeliveryStatus)=>{updateStatus.mutate({id:d.id,data:{status:next}},{onSuccess:()=>{setNotice({message:`تم تحديث الحالة إلى ${statusNames[next]}`});refresh();qc.invalidateQueries({queryKey:getGetDeliveryQueryKey(d.id)});},onError:()=>setNotice({message:next==='delivered'?translateText('إذا كان إثبات التسليم غير مسجل، أضفه من تفاصيل الشحنة ثم أعد المحاولة.',locale):'تعذر تحديث حالة الشحنة',error:true,...(next==='delivered'?{action:{label:translateText('عرض الشحنة',locale),onClick:()=>setSelectedDeliveryId(d.id)}}:{})})});},[locale,qc,refresh,statusNames,updateStatus]);
  const [cancelTarget,setCancelTarget]=useState<Delivery|null>(null);
  const confirmCancel=useCallback(()=>{if(!cancelTarget)return;const {id}=cancelTarget;setCancelTarget(null);cancel.mutate({id},{onSuccess:()=>{setNotice({message:locale==='ar'?'تم إلغاء الشحنة مع الاحتفاظ بسجلها':'Shipment cancelled; its history was preserved'});refresh();void qc.invalidateQueries({queryKey:getGetDeliveryQueryKey(id)});void qc.invalidateQueries({queryKey:getGetDashboardStatsQueryKey()});},onError:()=>setNotice({message:locale==='ar'?'تعذر إلغاء الشحنة. قد تكون قد أُصدرت لها إيصالات أو لم تعد قابلة للإلغاء.':'Could not cancel shipment. It may have a receipt or no longer be eligible.',error:true})});},[cancel,cancelTarget,locale,qc,refresh]);
  const columns=useMemo<ColumnDef<DataGridFeatures,Delivery>[]>(()=>[
    {accessorKey:'trackingNumber',header:({column})=><DataGridColumnHeader column={column} title={translateText('رقم التتبع', locale)}/>,cell:({row})=><button type="button" className="tracking-link tracking-button" onClick={()=>setSelectedDeliveryId(row.original.id)}>{row.original.trackingNumber}</button>},
    {accessorKey:'clientName',header:({column})=><DataGridColumnHeader column={column} title={translateText('العميل', locale)}/>,cell:({row})=>{const client=clients.data?.find((entry)=>entry.id===row.original.clientId);return <ClientPopover clientId={row.original.clientId} name={row.original.clientName} company={client?.company} email={client?.email} phone={client?.phone} address={client?.address}/>}},
    {accessorKey:'originAddress',header:({column})=><DataGridColumnHeader column={column} title={translateText('من', locale)}/>,cell:({row})=><span className="address-cell">{row.original.originAddress}</span>},
    {accessorKey:'destinationAddress',header:({column})=><DataGridColumnHeader column={column} title={translateText('إلى', locale)}/>,cell:({row})=><span className="address-cell">{row.original.destinationAddress}</span>},
    {accessorKey:'scheduledDate',header:({column})=><DataGridColumnHeader column={column} title={translateText('موعد التسليم', locale)}/>,cell:({row})=>date(row.original.scheduledDate)},
    {accessorKey:'status',header:({column})=><DataGridColumnHeader column={column} title={translateText('الحالة', locale)}/>,cell:({row})=>row.original.status==='cancelled'?<StatusPill status="cancelled"/>:<div className="status-select"><AlignedSelect value={statusNames[row.original.status]} disabled={row.original.status==='delivered'} onValueChange={value=>{const next=getStatusFromLabel(value,statusNames);if(next&&next!=='cancelled')status(row.original,next)}} ariaLabel={`${translateText('حالة الشحنة', locale)} ${row.original.trackingNumber}`} className="status-select-trigger" size="sm" options={Object.entries(statusNames).filter(([key])=>key!=='cancelled').map(([,label])=>({value:label,label}))}/></div>},
    {accessorKey:'totalAmount',header:({column})=><DataGridColumnHeader column={column} title={translateText('الإجمالي', locale)}/>,meta:{headerClassName:'text-end [&>div]:justify-end',cellClassName:'text-end tabular-nums'},cell:({row})=><span className="numeric">{money(row.original.totalAmount)}</span>},
  ],[clients.data,locale,status]);
  return <LocalizedTree><div className="page-enter"><NoticeToast notice={notice} close={()=>setNotice(null)}/>
    <div className="toolbar"><SearchBox value={search} onChange={setSearch} placeholder="رقم التتبع أو العميل أو العنوان"/><div className="filter-select"><span>الحالة</span><AlignedSelect value={filter ? statusNames[filter] : allStatusesLabel} onValueChange={value=>{if(value===allStatusesLabel){setFilter('');return;}const next=getStatusFromLabel(value,statusNames);if(next)setFilter(next)}} ariaLabel="تصفية الشحنات حسب الحالة" className="filter-trigger" size="sm" options={[{value:allStatusesLabel,label:allStatusesLabel},...Object.values(statusNames).map(label=>({value:label,label}))]}/></div><div className="toolbar-actions"><Button type="button" onClick={()=>setOpen(true)}><Plus size={17}/> إنشاء شحنة</Button></div></div>
    <QueryState loading={query.isLoading} error={query.isError} retry={()=>query.refetch()} empty={!query.isLoading&&list.length===0}>
       <ReUiDataGrid title="سجل الشحنات" description="انقر بزر الفأرة الأيمن على أي صف لعرض إجراءاته." data={filtered} columns={columns} emptyMessage="لا توجد شحنات مطابقة." getRowActions={(delivery)=>({onView:()=>setSelectedDeliveryId(delivery.id),...((delivery.status==='pending'||delivery.status==='in_transit')&&!receiptDeliveryIds.has(delivery.id)?{onCancel:()=>setCancelTarget(delivery),cancelLabel:locale==='ar'?'إلغاء الشحنة':'Cancel shipment'}:{})})}/>
    </QueryState>
    {open&&<Modal title="إنشاء شحنة جديدة" onClose={()=>setOpen(false)}><form className="form-grid" onSubmit={submit}>
      <SelectField label="العميل" value={form.clientId||null} onValueChange={value=>setForm({...form,clientId:value||''})} placeholder="اختر العميل" required options={(clients.data||[]).map(c=>({value:String(c.id),label:c.name}))}/>
      <SelectField label="الصنف" value={form.itemId||null} onValueChange={value=>setForm({...form,itemId:value||''})} placeholder="اختر الصنف" required options={(items.data||[]).map(i=>({value:String(i.id),label:`${i.name} — ${money(i.unitPrice)}`}))}/>
      <Field label="عنوان الانطلاق"><Input required value={form.originAddress} onChange={e=>setForm({...form,originAddress:e.target.value})}/></Field><Field label="عنوان الوجهة"><Input required value={form.destinationAddress} onChange={e=>setForm({...form,destinationAddress:e.target.value})}/></Field>
      <Field label="موعد التسليم"><Input required type="date" value={form.scheduledDate} onChange={e=>setForm({...form,scheduledDate:e.target.value})}/></Field><Field label="الكمية"><Input required type="number" min="1" value={form.quantity} onChange={e=>setForm({...form,quantity:e.target.value})}/></Field>
      <Field label="ملاحظات" wide><Textarea rows={3} value={form.notes} onChange={e=>setForm({...form,notes:e.target.value})}/></Field>
       <label className="receipt-option field-wide"><input type="checkbox" checked={form.issueReceipt} onChange={e=>setForm({...form,issueReceipt:e.target.checked})}/><span><strong>{locale==='ar'?'إصدار الإيصال فور حفظ الشحنة':'Issue a receipt when saving this shipment'}</strong><small>{locale==='ar'?'سيتم إنشاء الشحنة والإيصال معاً':'The shipment and receipt are saved together'}</small></span></label>
      <div className="modal-actions"><Button type="button" variant="outline" onClick={()=>setOpen(false)}>إلغاء</Button><Button type="submit" disabled={create.isPending}>{create.isPending?'جارٍ الإنشاء…':'إنشاء الشحنة'}</Button></div>
    </form></Modal>}
    {selectedDeliveryId !== null && <ShipmentDetailsDialog deliveryId={selectedDeliveryId} onClose={()=>setSelectedDeliveryId(null)}/>}
    <ConfirmFinancialActionDialog open={Boolean(cancelTarget)} busy={cancel.isPending} destructive title={locale==='ar'?'إلغاء الشحنة؟':'Cancel shipment?'} description={cancelTarget?(locale==='ar'?`سيتم تغيير حالة ${cancelTarget.trackingNumber} إلى ملغاة مع الاحتفاظ بسجلها. لا يمكن إلغاء شحنة عليها إيصال.`:`${cancelTarget.trackingNumber} will be marked cancelled and its history preserved. Shipments with receipts cannot be cancelled.`):''} confirmLabel={locale==='ar'?'تأكيد الإلغاء':'Confirm cancellation'} onCancel={()=>setCancelTarget(null)} onConfirm={confirmCancel}/>
  </div></LocalizedTree>;
}

function ShipmentReturnDialog({ delivery, returns, onClose, onCreated }: {
  delivery: Delivery;
  returns: ShipmentReturn[];
  onClose: () => void;
  onCreated: () => void;
}) {
  const { locale } = useLanguage();
  const qc = useQueryClient();
  const create = useCreateDeliveryReturn();
  const [lineIndex, setLineIndex] = useState('');
  const [notes, setNotes] = useState('');
  const availableLines = useMemo(() => delivery.lineItems.flatMap((line, index) => {
    const alreadyReturned = returns
      .filter((record) => record.lineItemIndex === index)
      .reduce((total, record) => total + record.quantity, 0);
    const remaining = Math.max(0, line.quantity - alreadyReturned);
    return remaining > 0.000001 ? [{ line, index, remaining }] : [];
  }), [delivery.lineItems, returns]);
  const selected = availableLines.find((entry) => String(entry.index) === lineIndex);

  function chooseLine(value: string | null) {
    setLineIndex(value ?? '');
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!selected || create.isPending) return;
    create.mutate({
      id: delivery.id,
      data: { lineItemIndex: selected.index, notes: notes.trim() || undefined },
    }, {
      onSuccess: () => {
        qc.invalidateQueries({ queryKey: getListDeliveryReturnsQueryKey(delivery.id) });
        qc.invalidateQueries({ queryKey: getGetDeliveryQueryKey(delivery.id) });
        onCreated();
        onClose();
      },
    });
  }

  return <Modal title={locale === 'ar' ? 'تسجيل مرتجع صنف' : 'Record item return'} onClose={onClose}>
    <form className="form-grid" onSubmit={submit}>
      {availableLines.length ? <>
        <Field label={locale === 'ar' ? 'الصنف' : 'Shipment item'} wide>
          <AlignedSelect value={lineIndex || null} onValueChange={chooseLine}
            placeholder={locale === 'ar' ? 'اختر الصنف' : 'Select an item'}
            ariaLabel={locale === 'ar' ? 'الصنف المرتجع' : 'Returned item'}
            options={availableLines.map(({ line, index, remaining }) => ({
              value: String(index),
              label: `${line.itemName} · ${locale === 'ar' ? 'المتبقي' : 'remaining'} ${remaining}`,
            }))}/>
        </Field>
        <Field label={locale === 'ar' ? 'الكمية المرتجعة كاملة' : 'Full remaining quantity'}>
          <Input readOnly value={selected ? new Intl.NumberFormat(locale==='ar'?'ar-EG':'en-US',{maximumFractionDigits:3}).format(selected.remaining) : '—'}/>
        </Field>
        <Field label={locale === 'ar' ? 'سعر الوحدة' : 'Snapshot unit price'}>
          <Input readOnly value={selected ? money(selected.line.unitPrice) : '—'}/>
        </Field>
        <Field label={locale === 'ar' ? 'ملاحظات' : 'Notes'} wide>
          <Textarea rows={3} maxLength={1000} value={notes} onChange={(event) => setNotes(event.target.value)}/>
        </Field>
        {create.isError && <Alert variant="destructive" className="field-wide"><AlertTitle>{locale === 'ar' ? 'تعذر تسجيل المرتجع' : 'Could not record return'}</AlertTitle><AlertDescription>{locale === 'ar' ? 'تحقق من الكمية المتبقية ثم حاول مرة أخرى.' : 'Check the remaining quantity and try again.'}</AlertDescription></Alert>}
      </> : <div className="state-panel field-wide"><Box aria-hidden="true"/><strong>{locale === 'ar' ? 'لا توجد كميات متبقية للإرجاع' : 'No remaining quantity to return'}</strong></div>}
      <div className="modal-actions">
        <Button type="button" variant="outline" onClick={onClose}>{locale === 'ar' ? 'إلغاء' : 'Cancel'}</Button>
        <Button type="submit" disabled={!selected || create.isPending}>
          <RotateCcw aria-hidden="true"/>{create.isPending ? (locale === 'ar' ? 'جارٍ التسجيل…' : 'Recording…') : (locale === 'ar' ? 'تسجيل المرتجع' : 'Record return')}
        </Button>
      </div>
    </form>
  </Modal>;
}

function ReturnConditionPill({ status, locale }: { status: ShipmentReturn['conditionStatus']; locale: 'ar' | 'en' }) {
  const text = status === 'approved'
    ? locale === 'ar' ? 'معتمد' : 'Approved'
    : status === 'rejected'
      ? locale === 'ar' ? 'مرفوض' : 'Rejected'
      : locale === 'ar' ? 'بانتظار الفحص' : 'Pending inspection';
  return <Badge variant="outline" className={`return-condition-pill return-condition-${status}`}>{text}</Badge>;
}

function ReturnConditionReviewDialog({ deliveryId, record, receiptId, onClose, onReviewed }: {
  deliveryId: number;
  record: Pick<ShipmentReturn, 'id' | 'deliveryId' | 'itemName'>;
  receiptId?: number;
  onClose: () => void;
  onReviewed: (status: 'approved' | 'rejected') => void;
}) {
  const { locale } = useLanguage();
  const qc = useQueryClient();
  const review = useReviewShipmentReturnCondition();
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');
  const submit = (conditionStatus: 'approved' | 'rejected') => {
    setError('');
    review.mutate({
      id: deliveryId,
      returnId: record.id,
      data: { conditionStatus, conditionNotes: notes.trim() || undefined },
    }, {
      onSuccess: () => {
        void qc.invalidateQueries({ queryKey: getListDeliveryReturnsQueryKey(deliveryId) });
        void qc.invalidateQueries({ queryKey: getGetDeliveryQueryKey(deliveryId) });
        void qc.invalidateQueries({ queryKey: getListReceiptsQueryKey() });
        if (receiptId) void qc.invalidateQueries({ queryKey: getListReceiptReturnsQueryKey(receiptId) });
        onReviewed(conditionStatus);
      },
      onError: () => setError(locale === 'ar' ? 'تعذر تحديث حالة الصنف المرتجع.' : 'Could not update the returned item condition.'),
    });
  };
  return <Modal title={locale === 'ar' ? 'مراجعة حالة المرتجع' : 'Review return condition'} onClose={onClose}>
    <div className="form-grid">
      <div className="field-wide">
        <p>{locale === 'ar'
          ? `افحص الصنف «${record.itemName}». الاعتماد يسمح بتسجيل رد المبلغ، والرفض يمنع الاسترداد.`
          : `Inspect “${record.itemName}”. Approval enables a refund; rejection keeps the return non-refundable.`}</p>
        <Field label={locale === 'ar' ? 'ملاحظات الفحص' : 'Inspection notes'}>
          <Textarea rows={3} maxLength={1000} value={notes} onChange={event => setNotes(event.target.value)}/>
        </Field>
      </div>
      {error && <p className="form-error field-wide" role="alert">{error}</p>}
      <div className="modal-actions field-wide">
        <Button type="button" variant="outline" onClick={onClose} disabled={review.isPending}>{locale === 'ar' ? 'إلغاء' : 'Cancel'}</Button>
        <Button type="button" variant="destructive" onClick={() => submit('rejected')} disabled={review.isPending}>{locale === 'ar' ? 'رفض الحالة' : 'Reject condition'}</Button>
        <Button type="button" onClick={() => submit('approved')} disabled={review.isPending}>{locale === 'ar' ? 'اعتماد الحالة' : 'Approve condition'}</Button>
      </div>
    </div>
  </Modal>;
}

function ShipmentDriverAssignment({ delivery }: { delivery: Delivery }) {
  const auth = useAuth();
  const { locale } = useLanguage();
  const qc = useQueryClient();
  const canManage = auth.user?.role === 'admin' || Boolean(auth.user?.permissions?.deliveries?.includes('manage'));
  const drivers = useListEligibleDrivers({
    query: { enabled: canManage, queryKey: getListEligibleDriversQueryKey() },
  });
  const assign = useAssignDeliveryDriver();
  const [driverUserId, setDriverUserId] = useState<string | null>(delivery.assignedDriverId ?? null);
  const [notice, setNotice] = useState<Notice>(null);
  useEffect(() => setDriverUserId(delivery.assignedDriverId ?? null), [delivery.id, delivery.assignedDriverId]);
  if (!canManage) return null;

  const options: SelectOption[] = (drivers.data ?? []).map((driver) => ({
    value: driver.id,
    label: driver.name,
  }));
  if (delivery.assignedDriverId && !options.some((option) => option.value === delivery.assignedDriverId)) {
    options.unshift({
      value: delivery.assignedDriverId,
      label: `${locale === 'ar' ? 'السائق المعيّن' : 'Assigned driver'} · ${delivery.assignedDriverId}`,
    });
  }
  const saveAssignment = async () => {
    try {
      await assign.mutateAsync({ data: { deliveryId: delivery.id, driverUserId } });
      setNotice({ message: locale === 'ar' ? 'تم حفظ تعيين السائق' : 'Driver assignment saved' });
      await Promise.all([
        qc.invalidateQueries({ queryKey: getGetDeliveryQueryKey(delivery.id) }),
        qc.invalidateQueries({ queryKey: getListDeliveriesQueryKey() }),
      ]);
    } catch {
      setNotice({ message: locale === 'ar' ? 'تعذر حفظ تعيين السائق' : 'Could not save the driver assignment', error: true });
    }
  };
  return <Frame spacing="sm" className="shipment-driver-assignment"><FramePanel>
    <FrameHeader>
      <FrameTitle>{locale === 'ar' ? 'تعيين السائق' : 'Driver assignment'}</FrameTitle>
      <FrameDescription>{locale === 'ar' ? 'إدارة التعيين من مساحة الموظفين.' : 'Manage this shipment assignment from the staff workspace.'}</FrameDescription>
    </FrameHeader>
    <div className="shipment-driver-assignment-controls">
      <label htmlFor={`shipment-driver-${delivery.id}`}>{locale === 'ar' ? 'السائق المسؤول' : 'Assigned driver'}</label>
      <AlignedSelect
        id={`shipment-driver-${delivery.id}`}
        value={driverUserId}
        onValueChange={setDriverUserId}
        ariaLabel={locale === 'ar' ? 'السائق المسؤول عن الشحنة' : 'Driver assigned to shipment'}
        placeholder={locale === 'ar' ? 'لا يوجد سائق معيّن' : 'No driver assigned'}
        disabled={drivers.isLoading || drivers.isError || delivery.status === 'delivered' || delivery.status === 'cancelled'}
        options={options}
      />
      <Button type="button" onClick={() => void saveAssignment()} disabled={assign.isPending || drivers.isLoading || drivers.isError || delivery.status === 'delivered' || delivery.status === 'cancelled'}>
        {assign.isPending ? (locale === 'ar' ? 'جارٍ الحفظ…' : 'Saving…') : (locale === 'ar' ? 'حفظ التعيين' : 'Save assignment')}
      </Button>
    </div>
    {drivers.isError && <p className="muted" role="alert">{locale === 'ar' ? 'تعذر تحميل حسابات السائقين.' : 'Could not load driver accounts.'}</p>}
    {delivery.status === 'delivered' || delivery.status === 'cancelled'
      ? <p className="muted">{locale === 'ar' ? 'لا يمكن تعديل التعيين بعد إغلاق الشحنة.' : 'Assignments cannot be changed after a shipment is closed.'}</p>
      : null}
    <NoticeToast notice={notice} close={() => setNotice(null)}/>
  </FramePanel></Frame>;
}

function DeliveryDetailPage() {
  const { locale } = useLanguage();
  const auth=useAuth();
  const statusNames = getStatusNames(locale);
  const params=useParams<{id:string}>(), id=Number(params.id), query=useGetDelivery(id),existingReceipts=useListReceipts({deliveryId:id}),returnQuery=useListDeliveryReturns(id),qc=useQueryClient();
   const update=useUpdateDelivery(),statusMut=useUpdateDeliveryStatus(),receiptCreate=useCreateReceipt(),cancelShipment=useCancelDelivery(),[notice,setNotice]=useState<Notice>(null),[edit,setEdit]=useState(false),[selectedLine,setSelectedLine]=useState<LineItemRow|null>(null),[returnDialogOpen,setReturnDialogOpen]=useState(false),[returnReviewTarget,setReturnReviewTarget]=useState<ShipmentReturn|null>(null),[cancelOpen,setCancelOpen]=useState(false),[proofDialogOpen,setProofDialogOpen]=useState(false),[proofAvailable,setProofAvailable]=useState<boolean|null>(null),[pendingDeliveredStatus,setPendingDeliveredStatus]=useState(false),[form,setForm]=useState({originAddress:'',destinationAddress:'',scheduledDate:'',notes:''});
  const d=query.data;
  const returnColumns=useMemo<ColumnDef<DataGridFeatures,ShipmentReturn>[]>(()=>[
    {accessorKey:'itemName',header:({column})=><DataGridColumnHeader column={column} title={locale==='ar'?'الصنف المرتجع':'Returned item'}/>},
    {accessorKey:'quantity',header:({column})=><DataGridColumnHeader column={column} title={locale==='ar'?'الكمية':'Quantity'}/>,cell:({row})=><span className="numeric">{new Intl.NumberFormat(locale==='ar'?'ar-EG':'en-US',{maximumFractionDigits:3}).format(row.original.quantity)}</span>},
    {accessorKey:'subtotal',header:({column})=><DataGridColumnHeader column={column} title={locale==='ar'?'قيمة المرتجع':'Return value'}/>,cell:({row})=><span className="numeric">{money(row.original.subtotal)}</span>},
    {accessorKey:'conditionStatus',header:({column})=><DataGridColumnHeader column={column} title={locale==='ar'?'حالة الفحص':'Condition'}/>,cell:({row})=><div className="return-condition-cell"><ReturnConditionPill status={row.original.conditionStatus} locale={locale}/>{auth.user?.role==='admin'&&row.original.conditionStatus==='pending_inspection'&&<Button type="button" size="sm" variant="outline" onClick={()=>setReturnReviewTarget(row.original)}>{locale==='ar'?'مراجعة':'Review'}</Button>}</div>},
    {accessorKey:'createdAt',header:({column})=><DataGridColumnHeader column={column} title={locale==='ar'?'تاريخ الإرجاع':'Returned on'}/>,cell:({row})=>date(row.original.createdAt)},
  ],[locale,auth.user?.role]);
  const hasReturnableQuantity=Boolean(d?.lineItems.some((line,index)=>{
    const returned=(returnQuery.data||[]).filter(record=>record.lineItemIndex===index).reduce((total,record)=>total+record.quantity,0);
    return line.quantity-returned>0.000001;
  }));
  const existingReceipt=existingReceipts.data?.find((receipt)=>receipt.deliveryId===id||receipt.deliveryIds?.includes(id));
  usePageBreadcrumbs(d ? [{ label: d.trackingNumber }] : null);
  const canEditDetails = d?.status === 'pending';
  const isTerminalStatus = d?.status === 'delivered' || d?.status === 'cancelled';
  function editStart(){if(!d||!canEditDetails)return;setForm({originAddress:d.originAddress,destinationAddress:d.destinationAddress,scheduledDate:d.scheduledDate.slice(0,10),notes:d.notes||''});setEdit(true);}
  function save(e:FormEvent){e.preventDefault();if(!d||d.status!=='pending'){setEdit(false);return;}update.mutate({id:d.id,data:{originAddress:form.originAddress,destinationAddress:form.destinationAddress,scheduledDate:new Date(form.scheduledDate).toISOString(),notes:form.notes}},{onSuccess:()=>{setEdit(false);setNotice({message:'تم تحديث تفاصيل الشحنة'});qc.invalidateQueries({queryKey:getGetDeliveryQueryKey(d.id)});qc.invalidateQueries({queryKey:getListDeliveriesQueryKey()});},onError:()=>setNotice({message:'تعذر تحديث الشحنة',error:true})});}
  function makeReceipt(){if(!d)return;receiptCreate.mutate({data:{deliveryId:d.id}},{onSuccess:r=>{setNotice({message:'تم إصدار الإيصال'});qc.invalidateQueries({queryKey:getListReceiptsQueryKey()});window.location.assign(`/receipts/${r.id}`);},onError:()=>setNotice({message:'تعذر إصدار الإيصال',error:true})});}
  function confirmCancelShipment(){if(!d)return;cancelShipment.mutate({id:d.id},{onSuccess:()=>{setCancelOpen(false);setNotice({message:locale==='ar'?'تم إلغاء الشحنة مع الاحتفاظ بسجلها':'Shipment cancelled; its history was preserved'});void qc.invalidateQueries({queryKey:getGetDeliveryQueryKey(d.id)});void qc.invalidateQueries({queryKey:getListDeliveriesQueryKey()});void qc.invalidateQueries({queryKey:getGetDashboardStatsQueryKey()});},onError:()=>setNotice({message:locale==='ar'?'تعذر إلغاء الشحنة':'Could not cancel shipment',error:true})});}
   const saveStatus=useCallback((next:DeliveryStatus)=>{if(!d)return;statusMut.mutate({id:d.id,data:{status:next}},{onSuccess:()=>{setNotice({message:'تم تحديث الحالة'});void qc.invalidateQueries({queryKey:getGetDeliveryQueryKey(d.id)});void qc.invalidateQueries({queryKey:getListDeliveriesQueryKey()});},onError:()=>{setNotice({message:next==='delivered'?translateText('تعذر اعتماد التسليم. تحقق من إثبات التسليم ثم أعد المحاولة.',locale):translateText('تعذر تحديث الحالة.',locale),error:true});if(next==='delivered')setProofDialogOpen(true);}});},[d,locale,qc,statusMut]);
   useEffect(()=>{if(!pendingDeliveredStatus||proofAvailable!==true)return;setPendingDeliveredStatus(false);setProofDialogOpen(false);saveStatus('delivered');},[pendingDeliveredStatus,proofAvailable,saveStatus]);
   const handleDetailStatusChange=useCallback((value:string)=>{const next=getStatusFromLabel(value,statusNames);if(!next||next==='cancelled')return;if(next==='delivered'&&proofAvailable!==true){setPendingDeliveredStatus(true);setProofDialogOpen(true);return;}setPendingDeliveredStatus(false);saveStatus(next);},[proofAvailable,saveStatus,statusNames]);
  if(query.isLoading)return <LoadingBlock/>;if(query.isError||!d)return <QueryState loading={false} error retry={()=>query.refetch()}/>;
  return <LocalizedTree><div className="page-enter">
    <div className="back-line"><Link href="/deliveries" className="subtle-link"><ArrowLeft size={15}/> العودة إلى الشحنات</Link></div>
      <PageHeading eyebrow={`رقم التتبع · ${d.trackingNumber}`} title="تفاصيل الشحنة" description={`أُنشئت في ${date(d.createdAt)}`} action={<>{d.status==='delivered'&&<Button type="button" variant="outline" onClick={()=>setReturnDialogOpen(true)} disabled={!hasReturnableQuantity||returnQuery.isLoading}><RotateCcw aria-hidden="true"/>{locale==='ar'?'تسجيل مرتجع':'Record return'}</Button>}{(d.status==='pending'||d.status==='in_transit')&&!existingReceipt&&<Button type="button" variant="destructive" onClick={()=>setCancelOpen(true)} disabled={existingReceipts.isLoading}><X aria-hidden="true"/>{locale==='ar'?'إلغاء الشحنة':'Cancel shipment'}</Button>}<Button type="button" variant="outline" onClick={editStart} disabled={!canEditDetails} title={!canEditDetails ? (locale === 'ar' ? 'لا يمكن تعديل التفاصيل بعد إرسال الشحنة' : 'Details cannot be edited after dispatch') : undefined}>تعديل التفاصيل</Button>{existingReceipt?<Button nativeButton={false} render={<Link href={`/receipts/${existingReceipt.id}`}/>}><Eye aria-hidden="true"/>{locale==='ar'?'عرض الإيصال':'View receipt'}</Button>:<Button type="button" onClick={makeReceipt} disabled={receiptCreate.isPending||existingReceipts.isLoading}><ReceiptText aria-hidden="true"/>{receiptCreate.isPending?'جارٍ الإصدار…':'إصدار إيصال'}</Button>}</>}/>
    <NoticeToast notice={notice} close={()=>setNotice(null)}/>
    <div className="detail-grid">
      <Frame spacing="sm"><FramePanel><FrameHeader><FrameTitle>مسار الشحنة</FrameTitle><FrameDescription>حالة الرحلة وعناوين الاستلام والتسليم.</FrameDescription></FrameHeader>
        <div className="detail-status"><div><span className="eyebrow">حالة الشحنة</span><StatusPill status={d.status}/></div>{d.status==='cancelled'?null:<div className="filter-select"><span>تحديث الحالة</span><AlignedSelect value={statusNames[d.status]} disabled={isTerminalStatus||statusMut.isPending} onValueChange={handleDetailStatusChange} ariaLabel="تحديث حالة الشحنة" className="filter-trigger" size="sm" options={Object.entries(statusNames).filter(([key])=>key!=='cancelled').map(([,label])=>({value:label,label}))}/></div>}</div>
        <div className="route-detail"><div className="route-point"><span className="route-circle origin" aria-hidden="true"/><div><small>نقطة الانطلاق</small><strong>{d.originAddress}</strong></div></div><div className="route-connector" aria-hidden="true"><i/></div><div className="route-point"><span className="route-circle destination" aria-hidden="true"/><div><small>الوجهة</small><strong>{d.destinationAddress}</strong></div></div></div>
      </FramePanel></Frame>
      <ShipmentDriverAssignment delivery={d}/>
      <DeliveryOperationsPanel deliveryId={d.id} status={d.status} proofDialogOpen={proofDialogOpen} onProofDialogOpenChange={open=>{setProofDialogOpen(open);if(!open)setPendingDeliveredStatus(false);}} onProofStatusChange={setProofAvailable} onChanged={() => {
        void query.refetch();
        void qc.invalidateQueries({ queryKey: getGetDeliveryQueryKey(d.id) });
        void qc.invalidateQueries({ queryKey: getListDeliveriesQueryKey() });
      }}/>
      <Frame spacing="sm"><FramePanel><FrameHeader><FrameTitle>معلومات أساسية</FrameTitle><FrameDescription>ملخص الشحنة والتواريخ.</FrameDescription></FrameHeader><InfoLine label="العميل" value={d.clientName}/><InfoLine label="رقم التتبع" value={d.trackingNumber} mono/><InfoLine label="تاريخ التسليم المتوقع" value={date(d.scheduledDate)}/><InfoLine label="تاريخ التسليم الفعلي" value={date(d.deliveredAt||undefined)}/><InfoLine label="ملاحظات" value={d.notes||'لا توجد ملاحظات'}/></FramePanel></Frame>
    </div>
     <LineItemsGrid title="الأصناف المشحونة" lines={d.lineItems} onLineSelect={setSelectedLine}/>
      {d.status==='delivered'&&<Frame spacing="sm" className="shipment-returns-frame"><FramePanel><FrameHeader><FrameTitle>{locale==='ar'?'المرتجعات المسجلة':'Recorded returns'}</FrameTitle><FrameDescription>{locale==='ar'?'كل سجل مرتبط بصنف وكمية محددة من الشحنة.':'Each record is tied to a specific shipment item and quantity.'}</FrameDescription></FrameHeader><QueryState loading={returnQuery.isLoading} error={returnQuery.isError} retry={()=>returnQuery.refetch()} empty={!returnQuery.isLoading&&!returnQuery.isError&&!(returnQuery.data||[]).length}>{createElement(ReUiDataGrid<ShipmentReturn>,{title:locale==='ar'?'المرتجعات المسجلة':'Recorded returns',columns:returnColumns,data:returnQuery.data||[]})}</QueryState></FramePanel></Frame>}
    <div className="total-line"><span>إجمالي الشحنة</span><strong>{money(d.totalAmount)}</strong></div>
      {edit&&canEditDetails&&<Modal title="تعديل تفاصيل الشحنة" onClose={()=>setEdit(false)}><form className="form-grid" onSubmit={save}><Field label="عنوان الانطلاق" value={form.originAddress} inlineEdit><Input required value={form.originAddress} onChange={e=>setForm({...form,originAddress:e.target.value})}/></Field><Field label="عنوان الوجهة" value={form.destinationAddress} inlineEdit><Input required value={form.destinationAddress} onChange={e=>setForm({...form,destinationAddress:e.target.value})}/></Field><Field label="موعد التسليم" value={form.scheduledDate} inlineEdit><Input type="date" required value={form.scheduledDate} onChange={e=>setForm({...form,scheduledDate:e.target.value})}/></Field><Field label="ملاحظات" value={form.notes} inlineEdit wide><Textarea value={form.notes} onChange={e=>setForm({...form,notes:e.target.value})}/></Field><div className="modal-actions"><Button type="button" variant="outline" onClick={()=>setEdit(false)}>إلغاء</Button><Button type="submit" disabled={update.isPending}>حفظ التغييرات</Button></div></form></Modal>}
      {selectedLine&&<LineItemDetailDialog source="shipment" reference={d.trackingNumber} line={selectedLine} onClose={()=>setSelectedLine(null)}/>}
      {returnDialogOpen&&<ShipmentReturnDialog delivery={d} returns={returnQuery.data||[]} onClose={()=>setReturnDialogOpen(false)} onCreated={()=>{setNotice({message:locale==='ar'?'تم تسجيل مرتجع الصنف':'Item return recorded'});for(const receipt of existingReceipts.data||[])void qc.invalidateQueries({queryKey:getListReceiptReturnsQueryKey(receipt.id)});}}/>}
       {returnReviewTarget&&<ReturnConditionReviewDialog deliveryId={d.id} record={returnReviewTarget} receiptId={existingReceipt?.id} onClose={()=>setReturnReviewTarget(null)} onReviewed={status=>{setReturnReviewTarget(null);setNotice({message:locale==='ar'?(status==='approved'?'تم اعتماد حالة المرتجع':'تم رفض حالة المرتجع'):(status==='approved'?'Return condition approved':'Return condition rejected')});}}/>}
       <ConfirmFinancialActionDialog open={cancelOpen} busy={cancelShipment.isPending} destructive title={locale==='ar'?'إلغاء الشحنة؟':'Cancel shipment?'} description={locale==='ar'?'سيتم تغيير الحالة إلى ملغاة مع الاحتفاظ بسجل الشحنة. لا يمكن إلغاء الشحنات التي لها إيصال.':'The shipment will be marked cancelled while preserving its history. Shipments with receipts cannot be cancelled.'} confirmLabel={locale==='ar'?'تأكيد الإلغاء':'Confirm cancellation'} onCancel={()=>setCancelOpen(false)} onConfirm={confirmCancelShipment}/>
  </div></LocalizedTree>;
}
function InfoLine({label,value,mono=false}:{label:string;value:string;mono?:boolean}){return <div className="info-line"><span>{label}</span><strong className={mono?'mono':''}><bdi dir={mono?'ltr':'auto'}>{value}</bdi></strong></div>}

function ReceiptsPage() {
  const { locale } = useLanguage();
  const query=useListReceipts(),deliveries=useListDeliveries(),clients=useListClients(),qc=useQueryClient(),listPaid=useMarkReceiptPaid();
  const [,setLocation]=useLocation();
  const [notice,setNotice]=useState<Notice>(null),[search,setSearch]=useState(''),[receiptDialogOpen,setReceiptDialogOpen]=useState(false),[markPaidTarget,setMarkPaidTarget]=useState<Receipt|null>(null),[view,setView]=useState<'list'|'board'>('list');
  const list=query.data||[],filtered=useMemo(()=>list.filter(r=>`${r.receiptNumber} ${r.clientName} ${r.trackingNumber||''}`.toLowerCase().includes(search.toLowerCase())),[list,search]);
  const issuedDeliveryIds=new Set(list.flatMap((receipt)=>receipt.deliveryIds?.length?receipt.deliveryIds:[receipt.deliveryId]));
  const availableDeliveries=(deliveries.data||[]).filter((delivery)=>delivery.status!=='cancelled'&&!issuedDeliveryIds.has(delivery.id));
  function confirmListPayment() {
    if (!markPaidTarget) return;
    const receipt = markPaidTarget;
    listPaid.mutate({ id: receipt.id }, {
      onSuccess: () => {
        setMarkPaidTarget(null);
        setNotice({ message: locale === 'ar' ? `تم تسجيل الإيصال ${receipt.receiptNumber} كمدفوع` : `Receipt ${receipt.receiptNumber} marked as paid` });
        void qc.invalidateQueries({ queryKey: getListReceiptsQueryKey() });
      },
      onError: () => setNotice({ message: locale === 'ar' ? 'تعذر تسجيل السداد' : 'Could not record payment', error: true }),
    });
  }
  function issuedReceipts(result: import('@workspace/api-client-react').BulkReceiptResult) {
    const count=result.receipts.length,skipped=result.skippedDeliveryIds.length;
    setNotice({
      message:locale==='ar'?`تم إصدار ${count} إيصال${skipped?`، وتخطي ${skipped} شحنة لديها إيصال بالفعل`:''}`:`Issued ${count} receipt${count===1?'':'s'}${skipped?`; skipped ${skipped} shipment${skipped===1?'':'s'} that already had receipts`:''}`,
      ...(result.receipts[0]?{action:{label:locale==='ar'?'عرض أول إيصال':'View first receipt',onClick:()=>setLocation(`/receipts/${result.receipts[0]!.id}`)}}:{}),
      ...(count===0?{error:true}:{}),
    });
  }
  const columns=useMemo<ColumnDef<DataGridFeatures,Receipt>[]>(()=>[
    {accessorKey:'receiptNumber',header:({column})=><DataGridColumnHeader column={column} title={translateText('رقم الإيصال', locale)}/>,cell:({row})=><Link href={`/receipts/${row.original.id}`} className="tracking-link">{row.original.receiptNumber}</Link>},
    {accessorKey:'trackingNumber',header:({column})=><DataGridColumnHeader column={column} title={translateText('رقم التتبع', locale)}/>,cell:({row})=>row.original.trackingNumber||'—'},
    {accessorKey:'clientName',header:({column})=><DataGridColumnHeader column={column} title={translateText('العميل', locale)}/>,cell:({row})=>{const client=clients.data?.find((entry)=>entry.id===row.original.clientId);return <ClientPopover clientId={row.original.clientId} name={row.original.clientName} company={client?.company} email={row.original.clientEmail||client?.email} phone={row.original.clientPhone||client?.phone} address={row.original.clientAddress||client?.address}/>}},
    {accessorKey:'issuedAt',header:({column})=><DataGridColumnHeader column={column} title={translateText('تاريخ الإصدار', locale)}/>,cell:({row})=>date(row.original.issuedAt)},
    {accessorKey:'totalAmount',header:({column})=><DataGridColumnHeader column={column} title={translateText('الإجمالي', locale)}/>,meta:{headerClassName:'text-end [&>div]:justify-end',cellClassName:'text-end tabular-nums'},cell:({row})=><span className="numeric">{money(row.original.totalAmount)}</span>},
    {accessorKey:'refundedAmount',header:({column})=><DataGridColumnHeader column={column} title={locale==='ar'?'المبلغ المسترد':'Refunded'}/>,cell:({row})=><span className="numeric">{money(row.original.refundedAmount)}</span>},
    {accessorKey:'netAmount',header:({column})=><DataGridColumnHeader column={column} title={locale==='ar'?'صافي الإيراد':'Net revenue'}/>,cell:({row})=><span className="numeric">{money(row.original.netAmount)}</span>},
    {accessorKey:'status',header:({column})=><DataGridColumnHeader column={column} title={locale==='ar'?'حالة الإيصال':'Receipt status'}/>,cell:({row})=><div className="receipt-list-status"><ReceiptStatusPill status={row.original.status}/>{row.original.status==='issued'&&<Button type="button" size="sm" variant="outline" onClick={()=>setMarkPaidTarget(row.original)} data-testid={`button-list-mark-paid-${row.original.id}`}>{locale==='ar'?'تسجيل السداد':'Mark paid'}</Button>}</div>},
  ],[locale,clients.data]);
  return <LocalizedTree><div className="page-enter"><NoticeToast notice={notice} close={()=>setNotice(null)}/>
      <div className="toolbar">
        <SearchBox value={search} onChange={setSearch} placeholder={locale==='ar'?'ابحث برقم الإيصال أو العميل':'Search by receipt number or client'}/>
        <div className="receipt-view-switch" role="group" aria-label={locale==='ar'?'طريقة عرض الإيصالات':'Receipt view'}>
          <Button type="button" size="sm" variant={view==='list'?'default':'outline'} aria-pressed={view==='list'} onClick={()=>setView('list')} data-testid="button-receipt-list-view">{locale==='ar'?'قائمة':'List'}</Button>
          <Button type="button" size="sm" variant={view==='board'?'default':'outline'} aria-pressed={view==='board'} onClick={()=>setView('board')} data-testid="button-receipt-board-view">{locale==='ar'?'لوحة الحالات':'Status board'}</Button>
        </div>
        <div className="toolbar-actions"><Button type="button" onClick={()=>setReceiptDialogOpen(true)} disabled={deliveries.isLoading||clients.isLoading}><Plus size={16}/>{locale==='ar'?'إصدار إيصالات':'Issue receipts'}</Button></div>
      </div>
    <QueryState loading={query.isLoading} error={query.isError} retry={()=>query.refetch()} empty={!query.isLoading&&list.length===0}>
      {view==='list'
        ? <ReUiDataGrid title={locale==='ar'?'سجل الإيصالات':'Receipt register'} description={locale==='ar'?'افتح الإيصال لمراجعة تفاصيله وحركاته المالية.':'Open a receipt to review its details and financial activity.'} data={filtered} columns={columns} emptyMessage={locale==='ar'?'لا توجد إيصالات مطابقة.':'No matching receipts.'} getRowActions={(receipt)=>({href:`/receipts/${receipt.id}`})}/>
        : <Suspense fallback={<LoadingBlock/>}><ReceiptStatusBoard receipts={filtered} onOpenReceipt={receipt=>setLocation(`/receipts/${receipt.id}`)}/></Suspense>}
    </QueryState>
     <Suspense fallback={null}><ReceiptIssueDialog open={receiptDialogOpen} onOpenChange={setReceiptDialogOpen} eligibleDeliveries={availableDeliveries} clients={clients.data||[]} onIssued={issuedReceipts}/></Suspense>
    <ConfirmFinancialActionDialog open={Boolean(markPaidTarget)} busy={listPaid.isPending} title={locale==='ar'?'تسجيل الإيصال كمدفوع؟':'Mark receipt as paid?'} description={markPaidTarget?(locale==='ar'?`سيتم تسجيل الإيصال ${markPaidTarget.receiptNumber} كمدفوع يدوياً. لن تتم معالجة أي دفعة.`:`Receipt ${markPaidTarget.receiptNumber} will be marked paid manually. No payment will be processed.`):''} confirmLabel={locale==='ar'?'تأكيد تسجيل السداد':'Confirm payment record'} onCancel={()=>setMarkPaidTarget(null)} onConfirm={confirmListPayment}/>
  </div></LocalizedTree>;
}
function LineItemDetailDialog({source,reference,line,onClose}:{source:'receipt'|'shipment';reference:string;line:LineItemRow;onClose:()=>void}) {
  const { locale, direction } = useLanguage();
  const itemQuery=useGetItem(line.itemId);
  const item=itemQuery.data;
  const copy = source === 'receipt'
    ? {
        title: locale === 'ar' ? 'تفاصيل الصنف في الإيصال' : 'Receipt item details',
        section: locale === 'ar' ? 'بيانات الصنف في هذا الإيصال' : 'Receipt line details',
        reference: translateText('رقم الإيصال', locale),
        unitPrice: locale === 'ar' ? 'سعر الوحدة في الإيصال' : 'Receipt unit price',
        total: locale === 'ar' ? 'إجمالي الصنف في الإيصال' : 'Receipt line total',
      }
    : {
        title: locale === 'ar' ? 'تفاصيل الصنف في الشحنة' : 'Shipment item details',
        section: locale === 'ar' ? 'بيانات الصنف في هذه الشحنة' : 'Shipment line details',
        reference: translateText('رقم التتبع', locale),
        unitPrice: locale === 'ar' ? 'سعر الوحدة في الشحنة' : 'Shipment unit price',
        total: locale === 'ar' ? 'إجمالي الصنف في الشحنة' : 'Shipment line total',
      };
  return <Modal title={copy.title} onClose={onClose}>
    <div className="receipt-item-detail-sections" dir={direction}>
      <section className="receipt-item-detail-section" aria-labelledby="line-context-detail-heading">
        <h3 id="line-context-detail-heading">{copy.section}</h3>
        <InfoLine label={copy.reference} value={reference} mono/>
        <InfoLine label={translateText('الصنف',locale)} value={line.itemName}/>
        <InfoLine label={translateText('الكمية',locale)} value={line.quantity.toLocaleString(locale==='ar'?'ar-EG':'en-US')}/>
        <InfoLine label={copy.unitPrice} value={money(line.unitPrice)}/>
        <div className="total-line"><span>{copy.total}</span><strong>{money(line.total)}</strong></div>
      </section>
      <section className="receipt-item-detail-section" aria-labelledby="inventory-item-detail-heading">
        <h3 id="inventory-item-detail-heading">{locale==='ar'?'بيانات الصنف في المخزون':'Inventory item details'}</h3>
        <QueryState loading={itemQuery.isLoading} error={itemQuery.isError} retry={()=>void itemQuery.refetch()}>
          {item&&<>
            <InfoLine label={locale==='ar'?'الفئة':'Category'} value={item.category}/>
            <InfoLine label={locale==='ar'?'الوحدة':'Unit'} value={item.unit}/>
            <InfoLine label={locale==='ar'?'الوصف':'Description'} value={item.description||'—'}/>
            <InfoLine label={locale==='ar'?'سعر الوحدة الحالي في المخزون':'Current inventory unit price'} value={money(item.unitPrice)}/>
            <InfoLine label={locale==='ar'?'الوزن':'Weight'} value={item.weight!=null?`${item.weight} ${translateText('كجم',locale)}`:'—'}/>
            <InfoLine label={locale==='ar'?'الأبعاد':'Dimensions'} value={item.dimensions||'—'}/>
          </>}
        </QueryState>
      </section>
    </div>
  </Modal>;
}
function ReceiptDetailPage() {
  const { locale, direction } = useLanguage();
  const auth=useAuth();
  const params=useParams<{id:string}>(),id=Number(params.id),query=useGetReceipt(id),returnQuery=useListReceiptReturns(id),deliveriesQuery=useListDeliveries(),qc=useQueryClient();
  const [selectedLine,setSelectedLine]=useState<LineItemRow|null>(null);
  const [markPaidOpen,setMarkPaidOpen]=useState(false),[refundTarget,setRefundTarget]=useState<ReceiptReturn|null>(null),[returnReviewTarget,setReturnReviewTarget]=useState<ReceiptReturn|null>(null),[notice,setNotice]=useState<Notice>(null);
  const markPaid=useMarkReceiptPaid(),createRefund=useCreateReceiptRefund();
  const receipt=query.data;
  usePageBreadcrumbs(receipt ? [{ label: receipt.receiptNumber }] : null);
  const returnColumns=useMemo<ColumnDef<DataGridFeatures,ReceiptReturn>[]>(()=>[
    {accessorKey:'trackingNumber',header:({column})=><DataGridColumnHeader column={column} title={locale==='ar'?'رقم التتبع':'Shipment'}/>,cell:({row})=><span className="mono">{row.original.trackingNumber}</span>},
    {accessorKey:'itemName',header:({column})=><DataGridColumnHeader column={column} title={locale==='ar'?'الصنف المرتجع':'Returned item'}/>,cell:({row})=><button type="button" className="detail-link line-item-view-button" onClick={()=>setSelectedLine({itemId:row.original.itemId,itemName:row.original.itemName,quantity:row.original.quantity,unitPrice:row.original.unitPrice,total:row.original.subtotal})}>{row.original.itemName}</button>},
    {accessorKey:'quantity',header:({column})=><DataGridColumnHeader column={column} title={locale==='ar'?'الكمية':'Quantity'}/>,cell:({row})=><span className="numeric">{new Intl.NumberFormat(locale==='ar'?'ar-EG':'en-US',{maximumFractionDigits:3}).format(row.original.quantity)}</span>},
    {accessorKey:'createdAt',header:({column})=><DataGridColumnHeader column={column} title={locale==='ar'?'تاريخ الإرجاع':'Returned on'}/>,cell:({row})=>date(row.original.createdAt)},
    {accessorKey:'conditionStatus',header:({column})=><DataGridColumnHeader column={column} title={locale==='ar'?'حالة الفحص':'Condition'}/>,cell:({row})=><div className="return-condition-cell"><ReturnConditionPill status={row.original.conditionStatus} locale={locale}/>{auth.user?.role==='admin'&&row.original.conditionStatus==='pending_inspection'&&<Button type="button" size="sm" variant="outline" onClick={()=>setReturnReviewTarget(row.original)}>{locale==='ar'?'مراجعة':'Review'}</Button>}</div>},
    {accessorKey:'refundableAmount',header:({column})=><DataGridColumnHeader column={column} title={locale==='ar'?'المبلغ المسترد':'Refund'}/>,cell:({row})=>{
      const entry=row.original;
      if(entry.refund)return <span className="receipt-refund-recorded">{locale==='ar'?'تم الرد':'Refunded'} · {money(entry.refund.amount)}</span>;
      if(entry.conditionStatus!=='approved')return <span className="muted">{entry.conditionStatus==='rejected'?(locale==='ar'?'غير مؤهل للاسترداد':'Not refundable'):(locale==='ar'?'بانتظار اعتماد الحالة':'Awaiting condition approval')}</span>;
      if(receipt?.status==='paid'||receipt?.status==='refund_partial'){
        if(entry.refundableAmount===null)return <span title={locale==='ar'?'تعذر مطابقة هذا المرتجع مع بنود الإيصال':'This return could not be matched to a receipt line'}>—</span>;
        return <Button type="button" size="sm" variant="outline" onClick={()=>setRefundTarget(entry)}>{locale==='ar'?'رد':'Refund'} · {money(entry.refundableAmount)}</Button>;
      }
      return entry.refundableAmount===null?'—':<span className="numeric">{money(entry.refundableAmount)}</span>;
    }},
  ],[auth.user?.role,locale,receipt?.status]);
  if(query.isLoading)return <LoadingBlock/>;if(query.isError||!query.data)return <QueryState loading={false} error retry={()=>query.refetch()}/>;
  const r:Receipt=query.data;
  const receiptReturns=returnQuery.data||[];
  const shipmentIds=[...new Set(r.deliveryIds?.length?r.deliveryIds:[r.deliveryId])];
  const linkedShipments=shipmentIds.map(shipmentId=>({
    id:shipmentId,
    trackingNumber:deliveriesQuery.data?.find(delivery=>delivery.id===shipmentId)?.trackingNumber,
  }));
  function confirmMarkPaid(){
    markPaid.mutate({id:r.id},{onSuccess:()=>{
      setMarkPaidOpen(false);setNotice({message:locale==='ar'?'تم تحديث الإيصال إلى مدفوع':'Receipt marked as paid'});
      qc.invalidateQueries({queryKey:query.queryKey});qc.invalidateQueries({queryKey:getListReceiptsQueryKey()});
    },onError:()=>setNotice({message:locale==='ar'?'تعذر تحديث حالة الإيصال':'Could not update receipt status',error:true})});
  }
  function confirmRefund(){
    if(!refundTarget)return;
    createRefund.mutate({id:r.id,data:{returnId:refundTarget.id}},{onSuccess:()=>{
      setRefundTarget(null);setNotice({message:locale==='ar'?'تم تسجيل رد المبلغ':'Refund recorded'});
      qc.invalidateQueries({queryKey:query.queryKey});qc.invalidateQueries({queryKey:returnQuery.queryKey});qc.invalidateQueries({queryKey:getListReceiptsQueryKey()});
    },onError:()=>setNotice({message:locale==='ar'?'تعذر تسجيل رد المبلغ':'Could not record refund',error:true})});
  }
  return <LocalizedTree><div className="page-enter receipt-detail-page">
    <div className="back-line"><Link href="/receipts" className="subtle-link"><ArrowLeft size={15}/> العودة إلى الإيصالات</Link></div>
    <NoticeToast notice={notice} close={()=>setNotice(null)}/>
    <PageHeading eyebrow={`إيصال رقم ${r.receiptNumber}`} title="تفاصيل الإيصال" description={`صدر في ${date(r.issuedAt)}`} action={<>{r.status==='issued'&&<Button type="button" onClick={()=>setMarkPaidOpen(true)} disabled={markPaid.isPending}><ReceiptText aria-hidden="true"/>{locale==='ar'?'تسجيل الدفع':'Mark as paid'}</Button>}<Button type="button" variant="outline" onClick={()=>window.print()}><FileText aria-hidden="true"/> طباعة</Button></>}/>
    <Frame spacing="sm" className="receipt-paper"><FramePanel>
      <FrameHeader><FrameTitle>إيصال استلام</FrameTitle><FrameDescription>مستند مالي صادر بتاريخ {date(r.issuedAt)}.</FrameDescription></FrameHeader>
      <div className="receipt-head"><div className="brand-symbol"><CompanyLogo resolution={120} className="company-logo-image" alt="Global Express"/></div><div><span className="eyebrow">مستند مالي</span><strong className="receipt-no">{r.receiptNumber}</strong><ReceiptStatusPill status={r.status}/></div></div>
       <div className="receipt-client"><div><small>العميل</small><strong>{r.clientName}</strong><span>{r.clientEmail||'—'}</span></div><div><small>{locale==='ar'?'الشحنة أو الشحنات':'Shipment(s)'}</small><div className="receipt-shipment-links">{linkedShipments.map(shipment=><Link key={shipment.id} href={`/deliveries/${shipment.id}`} className="tracking-link mono">{shipment.trackingNumber||`#${shipment.id}`}</Link>)}</div><span>{date(r.issuedAt)}</span></div></div>
       <LineItemsGrid title="تفاصيل الأصناف" lines={r.lineItems} wrapFrame={false} onLineSelect={setSelectedLine}/>
      <div className="receipt-totals"><InfoLine label="المجموع الفرعي" value={money(r.subtotal)}/><InfoLine label="الضريبة" value={money(r.tax)}/><InfoLine label={locale==='ar'?'المبلغ المسترد':'Refunded amount'} value={money(r.refundedAmount)}/><div className="receipt-grand"><span>{locale==='ar'?'الإجمالي الأصلي':'Original total'}</span><strong>{money(r.totalAmount)}</strong></div><div className="receipt-grand receipt-net-total"><span>{locale==='ar'?'صافي الإيراد':'Net revenue'}</span><strong>{money(r.netAmount)}</strong></div></div>
      {r.notes&&<p className="receipt-note">{r.notes}</p>}
     </FramePanel></Frame>
     <Frame spacing="sm" className="receipt-returns-frame"><FramePanel><FrameHeader><FrameTitle>{locale==='ar'?'المرتجعات والاستردادات':'Returns and refunds'}</FrameTitle><FrameDescription>{locale==='ar'?'تُسجل المبالغ المستردة بشكل منفصل لكل مرتجع مسجل.':'Refunds are recorded individually against shipment returns.'}</FrameDescription></FrameHeader><QueryState loading={returnQuery.isLoading} error={returnQuery.isError} retry={()=>returnQuery.refetch()} empty={!returnQuery.isLoading&&!returnQuery.isError&&!receiptReturns.length}>{createElement(ReUiDataGrid<ReceiptReturn>,{title:locale==='ar'?'المرتجعات والاستردادات':'Returns and refunds',columns:returnColumns,data:receiptReturns})}</QueryState></FramePanel></Frame>
      {selectedLine&&<LineItemDetailDialog source="receipt" reference={r.receiptNumber} line={selectedLine} onClose={()=>setSelectedLine(null)}/>}
       {returnReviewTarget&&<ReturnConditionReviewDialog deliveryId={returnReviewTarget.deliveryId} record={returnReviewTarget} receiptId={r.id} onClose={()=>setReturnReviewTarget(null)} onReviewed={status=>{setReturnReviewTarget(null);setNotice({message:locale==='ar'?(status==='approved'?'تم اعتماد حالة المرتجع':'تم رفض حالة المرتجع'):(status==='approved'?'Return condition approved':'Return condition rejected')});}}/>}
       <ConfirmFinancialActionDialog open={markPaidOpen} busy={markPaid.isPending} title={locale==='ar'?'تسجيل الإيصال كمدفوع؟':'Mark receipt as paid?'} description={locale==='ar'?'سيتم تسجيل الدفع يدوياً دون معالجة أي عملية دفع.':'This records payment manually; no payment is processed.'} confirmLabel={locale==='ar'?'تأكيد الدفع':'Confirm payment'} onCancel={()=>setMarkPaidOpen(false)} onConfirm={confirmMarkPaid}/>
       <ConfirmFinancialActionDialog open={Boolean(refundTarget)} busy={createRefund.isPending} destructive title={locale==='ar'?'تأكيد رد المبلغ؟':'Confirm refund?'} description={refundTarget?`${locale==='ar'?'سيتم رد مبلغ':'This will refund'} ${money(refundTarget.refundableAmount||0)} ${locale==='ar'?'مقابل':'for'} ${refundTarget.quantity} × ${refundTarget.itemName}.`:''} confirmLabel={locale==='ar'?'تسجيل رد المبلغ':'Record refund'} onCancel={()=>setRefundTarget(null)} onConfirm={confirmRefund}/>
  </div></LocalizedTree>;
}

export default App;
