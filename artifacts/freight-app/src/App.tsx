import { createContext, createElement, lazy, Suspense, useCallback, useContext, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import { QueryClient, QueryClientProvider, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { Link, Route, Router as WouterRouter, Switch, useLocation, useParams } from 'wouter';
import { AuthProvider, useAuth } from '@workspace/replit-auth-web';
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
const ClientsListPage = lazy(() => import('@/pages/ClientsPages').then(m => ({ default: m.ClientsPage })));
const ClientDetailPage = lazy(() => import('@/pages/ClientsPages').then(m => ({ default: m.ClientDetailPage })));
const ItemsListPage = lazy(() => import('@/pages/ItemsPages').then(m => ({ default: m.ItemsPage })));
const ItemDetailPage = lazy(() => import('@/pages/ItemsPages').then(m => ({ default: m.ItemDetailPage })));
const DeliveriesListPage = lazy(() => import('@/pages/DeliveriesPages').then(m => ({ default: m.DeliveriesPage })));
const DeliveryDetailPage = lazy(() => import('@/pages/DeliveriesPages').then(m => ({ default: m.DeliveryDetailPage })));
const ReceiptsListPage = lazy(() => import('@/pages/ReceiptsPages').then(m => ({ default: m.ReceiptsPage })));
const ReceiptDetailPage = lazy(() => import('@/pages/ReceiptsPages').then(m => ({ default: m.ReceiptDetailPage })));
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

function ClientsRoute() { return <Suspense fallback={<LoadingBlock/>}><ClientsListPage/></Suspense>; }
function ClientDetailRoute() { return <Suspense fallback={<LoadingBlock/>}><ClientDetailPage/></Suspense>; }
function ItemsRoute() { return <Suspense fallback={<LoadingBlock/>}><ItemsListPage/></Suspense>; }
function ItemDetailRoute() { return <Suspense fallback={<LoadingBlock/>}><ItemDetailPage/></Suspense>; }
function DeliveriesRoute() { return <Suspense fallback={<LoadingBlock/>}><DeliveriesListPage/></Suspense>; }
function DeliveryDetailRoute() { return <Suspense fallback={<LoadingBlock/>}><DeliveryDetailPage/></Suspense>; }
function ReceiptsRoute() { return <Suspense fallback={<LoadingBlock/>}><ReceiptsListPage/></Suspense>; }
function ReceiptDetailRoute() { return <Suspense fallback={<LoadingBlock/>}><ReceiptDetailPage/></Suspense>; }

const queryClient = new QueryClient();
export type DataGridFeatures = import('@workspace/askolo-design-system/components/reui/data-grid/data-grid').DataGridFeatures;
export type ClientRecord = { id:number; name:string; email:string; phone:string; address:string; company?:string|null; notes?:string|null };
type PageKey = 'dashboard' | 'clients' | 'items' | 'deliveries' | 'exceptions' | 'receipts' | 'reports' | 'audit' | 'roles' | 'reconciliation' | 'driver' | 'customer-access' | 'customer-requests';
type NoticeAction = { label: string; onClick: () => void };
export type Notice = { message: string; error?: boolean; info?: boolean; action?: NoticeAction } | null;
export const getStatusNames = getDeliveryStatusNames;
export function getStatusFromLabel(label: string | null, names: Record<DeliveryStatus, string>): DeliveryStatus | null {
  if (!label) return null;
  return (Object.entries(names).find(([, name]) => name === label)?.[0] as DeliveryStatus | undefined) ?? null;
}
const statusBadgeStyles = {
  pending: { variant: 'warning', className: 'status-pill-label' },
  in_transit: { variant: 'info', className: 'status-pill-label' },
  delivered: { variant: 'success', className: 'status-pill-label' },
  cancelled: { variant: 'destructive', className: 'status-pill-label' },
} as const;
export const money = (n?: number, includeCurrency = false) => formatMoney(n, undefined, includeCurrency);
export const date = (value?: string) => formatDate(value);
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

export function usePageBreadcrumbs(segments: BreadcrumbSegment[] | null) {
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
  const [location] = useLocation();
  const portal = getActivePortal(location);
  if (portal === 'customers') {
    return <Switch>
      <Route path="/portal">{() => <SuspendedCustomerPortalPage/>}</Route>
      <Route component={NotFound}/>
    </Switch>;
  }
  return <AuthProvider><AuthenticatedPortalRoutes portal={portal}/></AuthProvider>;
}

function AuthenticatedPortalRoutes({ portal }: { portal: ReturnType<typeof getActivePortal> }) {
  if (portal === 'drivers') {
    return <Switch>
      <Route path="/login" component={LoginPage}/>
      <Route path="/driver">{() => <DriverPortalEntry/>}</Route>
      <Route component={NotFound}/>
    </Switch>;
  }
  return <Switch>
    <Route path="/login" component={LoginPage} />
    <Route path="/driver">{() => <DriverPortalEntry/>}</Route>
    <Route path="/portal" component={SuspendedCustomerPortalPage} />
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
  const shouldSendDriverToPortal = auth.isAuthenticated && auth.user?.role === 'driver'
    && location !== '/driver';
  useEffect(() => {
    if (shouldSendDriverToPortal) window.location.assign(getRoleLandingHref(auth.user?.role));
  }, [auth.user?.role, shouldSendDriverToPortal]);
  if (auth.isLoading) return <LocalizedTree><div className="auth-loading" dir={direction}><div className="load-mark"><CompanyLogo resolution={96} className="company-logo-image"/></div><span>جارٍ تهيئة مساحة العمل</span></div></LocalizedTree>;
  if (!auth.isAuthenticated) return <LoginPage />;
  if (shouldSendDriverToPortal) return <LocalizedTree><div className="auth-loading" dir={direction}><div className="load-mark"><CompanyLogo resolution={96} className="company-logo-image"/></div><span>{direction === 'rtl' ? 'جارٍ فتح مساحة السائق' : 'Opening the driver portal'}</span></div></LocalizedTree>;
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
      <Route path="/clients" component={ClientsRoute}/>
      <Route path="/clients/:id" component={ClientDetailRoute}/>
      <Route path="/items" component={ItemsRoute}/>
      <Route path="/items/:id" component={ItemDetailRoute}/>
      <Route path="/deliveries" component={DeliveriesRoute}/>
      <Route path="/deliveries/:id" component={DeliveryDetailRoute}/>
      <Route path="/exceptions" component={SuspendedExceptionsPage}/>
      <Route path="/receipts" component={ReceiptsRoute}/>
      <Route path="/receipts/:id" component={ReceiptDetailRoute}/>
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
  const [, setLocation] = useLocation();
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
      const payload = await response.json() as { user?: AuthUser };
      if (!payload.user) throw new Error('The sign-in response did not include a user account.');
      auth.authenticate(payload.user);
      setLocation(getRoleLandingHref(payload.user.role));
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

export function PageHeading({ title, action }: { eyebrow?: string; title: string; description?: string; action?: ReactNode }) {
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
export function NoticeToast({ notice, close }: { notice: Notice; close: () => void }) {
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
export function ConfirmDeleteDialog({ open, title, description, onCancel, onConfirm }: {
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
export function LoadingBlock() { const { locale } = useLanguage(); return <div className="loading-block" aria-label={translateText('جارٍ التحميل', locale)}><i/><i/><i/></div>; }
export function isRecordNotFound(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'status' in error && error.status === 404;
}
export function retryRecordLookup(failureCount: number, error: unknown): boolean {
  return !isRecordNotFound(error) && failureCount < 3;
}
export function MissingRecordState({ backHref, backLabel }: { backHref: string; backLabel: string }) {
  const { locale } = useLanguage();
  return <div className="page-enter record-missing-state">
    <Alert className="query-alert">
      <CircleAlert aria-hidden="true"/>
      <AlertTitle>{locale === 'ar' ? 'هذا السجل لم يعد متاحًا' : 'This record is no longer available'}</AlertTitle>
      <AlertDescription>{locale === 'ar' ? 'ربما تم حذف السجل أو لم تعد تملك صلاحية الوصول إليه.' : 'It may have been deleted or you may no longer have access.'}</AlertDescription>
      <Link href={backHref} className="subtle-link">{backLabel}</Link>
    </Alert>
  </div>;
}
export function QueryState({ loading, error, retry, empty, children }: { loading:boolean; error:boolean; retry:()=>void; empty?:boolean; children?:ReactNode }) {
  const { locale } = useLanguage();
  if (loading) return <LoadingBlock/>;
  if (error) return <Alert variant="destructive" className="query-alert"><CircleAlert aria-hidden="true"/><AlertTitle>{translateText('تعذر تحميل البيانات', locale)}</AlertTitle><AlertDescription>{translateText('تحقق من الاتصال ثم حاول مرة أخرى.', locale)}</AlertDescription><Button type="button" variant="outline" onClick={retry}>{translateText('إعادة المحاولة', locale)}</Button></Alert>;
  if (empty) return <Frame spacing="sm" className="empty-frame"><FramePanel><div className="state-panel"><Box aria-hidden="true"/><strong>{translateText('لا توجد بيانات بعد', locale)}</strong><span>{translateText('ستظهر السجلات هنا عند إضافتها إلى النظام.', locale)}</span></div></FramePanel></Frame>;
  return <>{children}</>;
}
export function StatusPill({ status }: { status: DeliveryStatus }) {
  const { locale } = useLanguage();
  const style = statusBadgeStyles[status];
  return <Badge variant={style.variant} className={style.className} radius="full">{getStatusNames(locale)[status]}</Badge>;
}
export function ReceiptStatusPill({ status }: { status: Receipt['status'] }) {
  const { locale } = useLanguage();
  const labels: Record<Receipt['status'], string> = {
    issued: locale === 'ar' ? 'صادر' : 'Issued',
    paid: locale === 'ar' ? 'مدفوع' : 'Paid',
    refund_partial: locale === 'ar' ? 'مسترد جزئياً' : 'Refund (Partial)',
    refund_full: locale === 'ar' ? 'مسترد بالكامل' : 'Refund (Full)',
  };
  return <Badge variant="outline" radius="full" className={`receipt-status-pill receipt-status-${status}`}>{labels[status]}</Badge>;
}
export function ConfirmFinancialActionDialog({ open, title, description, confirmLabel, destructive = false, busy = false, onCancel, onConfirm }: {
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
export type LineItemRow={itemId:number;itemName:string;quantity:number;unitPrice:number;total:number;sourceDeliveryId?:number;sourceLineItemIndex?:number};
export function LineItemsGrid({title,lines,wrapFrame=true,onLineSelect}:{title:string;lines:LineItemRow[];wrapFrame?:boolean;onLineSelect?:(line:LineItemRow)=>void}) {
  const { locale } = useLanguage();
  const columns=useMemo<ColumnDef<DataGridFeatures,LineItemRow>[]>(()=>[
    {accessorKey:'itemName',header:({column})=><DataGridColumnHeader column={column} title={translateText('الصنف', locale)}/>,cell:({row})=>onLineSelect?<button type="button" className="detail-link line-item-view-button" aria-label={locale==='ar'?`عرض تفاصيل ${row.original.itemName}`:`View ${row.original.itemName} details`} onClick={()=>onLineSelect(row.original)}>{row.original.itemName}</button>:<Link href={`/items/${row.original.itemId}`} className="detail-link">{row.original.itemName}</Link>},
    {accessorKey:'quantity',header:({column})=><DataGridColumnHeader column={column} title={translateText('الكمية', locale)}/>},
    {accessorKey:'unitPrice',header:({column})=><DataGridColumnHeader column={column} title={translateText('سعر الوحدة', locale)}/>,cell:({row})=>money(row.original.unitPrice)},
    {accessorKey:'total',header:({column})=><DataGridColumnHeader column={column} title={translateText('الإجمالي', locale)}/>,cell:({row})=><span className="numeric">{money(row.original.total)}</span>},
  ],[locale,onLineSelect]);
  return <ReUiDataGrid title={title} data={lines} columns={columns} emptyMessage={translateText('لا توجد أصناف.', locale)} className="line-items-grid" wrapFrame={wrapFrame} getRowActions={onLineSelect?(line)=>({onView:()=>onLineSelect(line)}):(line)=>({href:`/items/${line.itemId}`})}/>;
}
export function SearchBox({ value, onChange, placeholder='ابحث بالاسم أو الرقم' }: { value:string; onChange:(v:string)=>void; placeholder?:string }) {
  const { locale } = useLanguage();
  return <div className="search-box" role="search"><Search size={17}/><Input className="search-input" aria-label={translateText(placeholder, locale)} value={value} onChange={e=>onChange(e.target.value)} placeholder={translateText(placeholder, locale)}/>{value && <Button type="button" variant="ghost" size="icon-xs" aria-label={translateText('مسح البحث', locale)} onClick={()=>onChange('')}><X size={15}/></Button>}</div>;
}
export function Modal({ title, onClose, children }: { title:string; onClose:()=>void; children:ReactNode }) {
  const { locale } = useLanguage();
  return <Dialog open onOpenChange={open=>{if(!open)onClose();}}><DialogContent className="modal" showCloseButton={false}><DialogHeader className="modal-header"><div><span className="eyebrow">{translateText('بيانات السجل', locale)}</span><DialogTitle className="modal-title">{title}</DialogTitle></div><DialogClose aria-label={translateText('إغلاق', locale)} render={<Button variant="ghost" size="icon-sm" className="icon-button"/>}><X size={19}/><span className="sr-only">{translateText('إغلاق', locale)}</span></DialogClose></DialogHeader>{children}</DialogContent></Dialog>;
}
export function ShipmentDetailsDialog({ deliveryId, onClose }: { deliveryId: number; onClose: () => void }) {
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
export function Field({ label, children, wide=false, value, inlineEdit=false }: {
  label:string;
  children:ReactNode;
  wide?:boolean;
  value?:ReactNode;
  inlineEdit?:boolean;
}) {
  return <InlineEditField label={label} value={value} inlineEditing={inlineEdit} className={`field ${wide?'field-wide':''}`}>{children}</InlineEditField>;
}
export function SelectField({ label, value, onValueChange, options, placeholder, wide=false, required=false }: {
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
export function StatCard({title,value,icon:Icon,detail,accent}:{title:string;value?:string|number;icon?:typeof Users;detail:string;accent:string}) {
  return <Frame spacing="sm" className={`stat-card stat-${accent}`}><FramePanel className="stat-card-panel"><div className="stat-top"><FrameTitle>{title}</FrameTitle>{Icon&&<span className="stat-icon"><Icon aria-hidden="true" size={19}/></span>}</div><strong className="stat-value">{value===undefined?<span className="skeleton-number"/>:value}</strong><FrameDescription className="stat-detail">{detail}</FrameDescription></FramePanel></Frame>;
}
function RetryInline({onClick}:{onClick:()=>void}) { const { locale } = useLanguage(); return <div className="compact-empty">{translateText('تعذر التحميل.', locale)} <Button type="button" variant="link" onClick={onClick}>{translateText('إعادة المحاولة', locale)}</Button></div>; }

export function ClientPopover({clientId,name,company,email,phone,address}:{clientId?:number;name:string;company?:string|null;email?:string|null;phone?:string|null;address?:string|null}) {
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




export function LineItemDetailDialog({source,reference,line,onClose}:{source:'receipt'|'shipment';reference:string;line:LineItemRow;onClose:()=>void}) {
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

export function ReturnConditionPill({ status, locale }: { status: ShipmentReturn['conditionStatus']; locale: 'ar' | 'en' }) {
  const text = status === 'approved'
    ? locale === 'ar' ? 'معتمد' : 'Approved'
    : status === 'rejected'
      ? locale === 'ar' ? 'مرفوض' : 'Rejected'
      : locale === 'ar' ? 'بانتظار الفحص' : 'Pending inspection';
  return <Badge variant="outline" className={`return-condition-pill return-condition-${status}`}>{text}</Badge>;
}

export function ReturnConditionReviewDialog({ deliveryId, record, receiptId, onClose, onReviewed }: {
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

export function InfoLine({label,value,mono=false}:{label:string;value:string;mono?:boolean}){return <div className="info-line"><span>{label}</span><strong className={mono?'mono':''}><bdi dir={mono?'ltr':'auto'}>{value}</bdi></strong></div>}


export default App;
