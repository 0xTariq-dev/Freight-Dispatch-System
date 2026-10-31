import { createContext, lazy, Suspense, useCallback, useContext, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import { QueryClient, QueryClientProvider, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { Link, Route, Router as WouterRouter, Switch, useLocation, useParams } from 'wouter';
import { useAuth } from '@workspace/replit-auth-web';
import { CompanyLogo } from '@/components/CompanyLogo';
import {
  ArrowDownLeft, ArrowLeft, ArrowRight, Box, CalendarDays, ChevronDown,
  CircleAlert, Download, FileSpreadsheet, FileText, TrendingUp, Trash2,
  LayoutDashboard, Menu, Package, Plus, ReceiptText, Search, Tag, Truck, Users, X,
} from 'lucide-react';
import { Toaster as SonnerToaster, toast } from 'sonner';
import { useAskoloTheme } from '@workspace/askolo-design-system/theme';
import {
  getGetDeliveryQueryKey, getListClientsQueryKey,
  getListDeliveriesQueryKey, getListItemsQueryKey, getListItemCategoriesQueryKey, getListReceiptsQueryKey,
  useCreateClient, useCreateDelivery, useCreateItem, useCreateItemCategory, useCreateReceipt, useDeleteClient,
  useDeleteDelivery, useDeleteItem, useExportClientsExcel, useExportDeliveriesExcel,
  useGetClient, useGetDashboardStats, useGetDelivery, useGetItem, useGetRecentDeliveries,
  useGetReceipt, useListClients, useListDeliveries, useListItems, useListItemCategories,
  useListReceipts, useUpdateClient, useUpdateDelivery, useUpdateDeliveryStatus, useUpdateItem,
} from '@workspace/api-client-react';
import type { AuthUser, Delivery, DeliveryStatus, Item, ItemCategory, Receipt } from '@workspace/api-client-react';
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
import NotFound from '@/pages/not-found';
const DashboardWidgets = lazy(() => import('@/components/dashboard/DashboardWidgets'));

const queryClient = new QueryClient();
type DataGridFeatures = import('@workspace/askolo-design-system/components/reui/data-grid/data-grid').DataGridFeatures;
type ClientRecord = { id:number; name:string; email:string; phone:string; address:string; company?:string|null; notes?:string|null };
type PageKey = 'dashboard' | 'clients' | 'items' | 'deliveries' | 'receipts' | 'reports';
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
const getRoutes = (locale: 'ar'|'en'): { key: PageKey; path: string; label: string; icon: typeof LayoutDashboard }[] => [
  { key: 'dashboard', path: '/', label: translateText('نظرة عامة', locale), icon: LayoutDashboard },
  { key: 'deliveries', path: '/deliveries', label: translateText('الشحنات', locale), icon: Truck },
  { key: 'clients', path: '/clients', label: translateText('العملاء', locale), icon: Users },
  { key: 'items', path: '/items', label: translateText('المخزون', locale), icon: Package },
  { key: 'receipts', path: '/receipts', label: translateText('الإيصالات', locale), icon: ReceiptText },
  { key: 'reports', path: '/reports', label: translateText('التقارير', locale), icon: FileSpreadsheet },
];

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
      <Switch>
        <Route path="/login" component={LoginPage} />
        <Route><AuthenticatedRoutes /></Route>
      </Switch>
    </WouterRouter>
  </QueryClientProvider></LanguageProvider>;
}

function AuthenticatedRoutes() {
  const { direction } = useLanguage();
  const auth = useAuth();
  if (auth.isLoading) return <LocalizedTree><div className="auth-loading" dir={direction}><div className="load-mark"><CompanyLogo resolution={96} className="company-logo-image"/></div><span>جارٍ تهيئة مساحة العمل</span></div></LocalizedTree>;
  if (!auth.isAuthenticated) return <LoginPage />;
  return <Shell user={auth.user} logout={auth.logout}>
    <Switch>
      <Route path="/" component={DashboardPage}/>
      <Route path="/clients" component={ClientsPage}/>
      <Route path="/clients/:id" component={ClientDetailPage}/>
      <Route path="/items" component={ItemsPage}/>
      <Route path="/items/:id" component={ItemDetailPage}/>
      <Route path="/deliveries" component={DeliveriesPage}/>
      <Route path="/deliveries/:id" component={DeliveryDetailPage}/>
      <Route path="/receipts" component={ReceiptsPage}/>
      <Route path="/receipts/:id" component={ReceiptDetailPage}/>
      <Route path="/reports" component={ReportsPage}/>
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
        body: JSON.stringify({ username, password }),
      });
      if (!response.ok) {
        let message = 'تعذر تسجيل الدخول. راجع البيانات وحاول مجدداً.';
        try { const body = await response.json(); message = body.error || message; } catch { /* API returned no message */ }
        throw new Error(message);
      }
      window.location.assign('/');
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
          <label>اسم المستخدم<Input autoComplete="username" required value={username} onChange={e=>setUsername(e.target.value)} placeholder="اسم المستخدم" data-testid="input-username"/></label>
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
  const [location] = useLocation();
  const routes = getRoutes(locale);
  const currentRoute = routes.find(r =>
    r.path === location || (r.path !== '/' && location.startsWith(`${r.path}/`)),
  ) || routes[0];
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
        <div className="topbar-end"><span className="today"><CalendarDays size={16}/>{new Intl.DateTimeFormat(locale === 'ar' ? 'ar-EG' : 'en-US',{dateStyle:'full'}).format(new Date())}</span><LanguageSwitcher/><ThemeToggleButton/></div>
      </header>
      <div
        className="content-viewport"
        data-scrollable={contentScroll.overflow}
        data-scrolled={contentScroll.scrolled}
        data-can-scroll-more={contentScroll.canScrollMore}
      >
        <main ref={contentRef} className="content" dir={direction}>{children}</main>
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
type LineItemRow={itemId:number;itemName:string;quantity:number;unitPrice:number;total:number};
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
  const ViewAllArrow = direction === 'rtl' ? ArrowLeft : ArrowRight;
  const stats=useGetDashboardStats(), recent=useGetRecentDeliveries();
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
      <StatCard title="إجمالي العملاء" value={stat?.totalClients} icon={Users} detail="قاعدة العملاء" accent="teal"/>
      <StatCard title="إجمالي الشحنات" value={stat?.totalDeliveries} icon={Truck} detail={`${stat?.activeDeliveries??'—'} شحنة نشطة`} accent="gold"/>
      <StatCard title="إيراد هذا الشهر" value={stat?money(stat.monthlyRevenue,true):undefined} icon={TrendingUp} detail="من الشحنات المسلّمة" accent="coral"/>
      <StatCard title="إيرادات كلية" value={stat?money(stat.totalRevenue,true):undefined} icon={ArrowDownLeft} detail="إجمالي الإيرادات المسجلة" accent="blue"/>
    </div>
    <Suspense fallback={<LoadingBlock />}><DashboardWidgets onOpenDelivery={setSelectedDeliveryId} /></Suspense>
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
  const [search,setSearch]=useState(''), [editing,setEditing]=useState<number|null>(null), [form,setForm]=useState<ClientForm>(emptyClient), [notice,setNotice]=useState<Notice>(null);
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
    {accessorKey:'name',header:({column})=><DataGridColumnHeader column={column} title={translateText('العميل', locale)}/>,cell:({row})=><Link href={`/clients/${row.original.id}`} className="entity-name detail-link"><span className="initial-avatar">{row.original.name.slice(0,1)}</span><strong>{row.original.name}</strong></Link>},
    {accessorKey:'company',header:({column})=><DataGridColumnHeader column={column} title={translateText('الشركة', locale)}/>,cell:({row})=>row.original.company||'—'},
    {accessorKey:'phone',header:({column})=><DataGridColumnHeader column={column} title={translateText('الهاتف', locale)}/>,cell:({row})=><span dir="ltr" className="numeric">{row.original.phone}</span>},
    {accessorKey:'email',header:({column})=><DataGridColumnHeader column={column} title={translateText('البريد الإلكتروني', locale)}/>,cell:({row})=><span className="email-cell">{row.original.email}</span>},
    {accessorKey:'address',header:({column})=><DataGridColumnHeader column={column} title={translateText('العنوان', locale)}/>,cell:({row})=><span className="address-cell">{row.original.address}</span>},
  ],[del,locale,openForm]);
  return <LocalizedTree><div className="page-enter"><NoticeToast notice={notice} close={()=>setNotice(null)}/>
    <div className="toolbar"><SearchBox value={search} onChange={setSearch} placeholder="ابحث باسم العميل أو الشركة أو الهاتف"/><div className="toolbar-actions"><Button type="button" onClick={()=>openForm()}><Plus size={17}/> إضافة عميل</Button></div></div>
    <QueryState loading={query.isLoading} error={query.isError} retry={()=>query.refetch()} empty={!query.isLoading&&clients.length===0}>
      <ReUiDataGrid title="دليل العملاء" description="انقر بزر الفأرة الأيمن على أي صف لعرض إجراءاته." data={filtered} columns={columns} emptyMessage="لا توجد نتائج مطابقة." getRowActions={(client)=>({href:`/clients/${client.id}`,onEdit:()=>openForm(client),onDelete:()=>del(client.id,client.name)})}/>
    </QueryState>
    {editing!==null&&<Modal title={editing?'تعديل بيانات العميل':'إضافة عميل جديد'} onClose={()=>setEditing(null)}>{editing>0&&clientDetail.isLoading&&<p className="muted">جارٍ تحميل أحدث بيانات العميل…</p>}<form className="form-grid" onSubmit={submit} key={editing}>
      <Field label="اسم العميل" value={form.name} inlineEdit={editing>0}><Input required value={form.name} onChange={e=>setForm({...form,name:e.target.value})}/></Field><Field label="الشركة" value={form.company} inlineEdit={editing>0}><Input value={form.company} onChange={e=>setForm({...form,company:e.target.value})}/></Field>
      <Field label="البريد الإلكتروني" value={form.email} inlineEdit={editing>0}><Input type="email" value={form.email} onChange={e=>setForm({...form,email:e.target.value})}/></Field><Field label="رقم الهاتف" value={form.phone} inlineEdit={editing>0}><Input required value={form.phone} onChange={e=>setForm({...form,phone:e.target.value})}/></Field>
      <Field label="العنوان" value={form.address} inlineEdit={editing>0} wide><Input required value={form.address} onChange={e=>setForm({...form,address:e.target.value})}/></Field><Field label="ملاحظات" value={form.notes} inlineEdit={editing>0} wide><Textarea rows={3} value={form.notes} onChange={e=>setForm({...form,notes:e.target.value})}/></Field>
      <div className="modal-actions"><Button type="button" variant="outline" onClick={()=>setEditing(null)}>إلغاء</Button><Button type="submit" disabled={create.isPending||update.isPending}>{create.isPending||update.isPending?'جارٍ الحفظ…':'حفظ بيانات العميل'}</Button></div>
    </form></Modal>}
    <ConfirmDeleteDialog open={Boolean(deleteTarget)} title="حذف العميل؟" description={deleteTarget?`سيتم حذف العميل «${deleteTarget.name}». لا يمكن التراجع عن هذا الإجراء.`:''} onCancel={()=>setDeleteTarget(null)} onConfirm={confirmDelete}/>
  </div></LocalizedTree>;
}

function ClientDetailPage() {
  const params=useParams<{id:string}>(), id=Number(params.id);
  if(!Number.isSafeInteger(id)||id<1)return <NotFound/>;
  return <ClientDetailRecord clientId={id}/>;
}
function ClientDetailRecord({clientId}:{clientId:number}) {
  useLanguage();
  const query=useGetClient(clientId);
  usePageBreadcrumbs(query.data ? [{ label: query.data.name }] : null);
  if(query.isLoading)return <LoadingBlock/>;
  if(query.isError||!query.data)return <QueryState loading={false} error retry={()=>query.refetch()}/>;
  const client=query.data;
  return <LocalizedTree><div className="page-enter">
    <div className="back-line"><Link href="/clients" className="subtle-link"><ArrowLeft size={15}/> العودة إلى العملاء</Link></div>
    <PageHeading eyebrow="ملف العميل" title={client.name} description={client.company||'تفاصيل التواصل والعنوان المسجل.'}/>
    <div className="client-detail-grid">
      <Frame spacing="sm"><FramePanel><FrameHeader><FrameTitle>معلومات التواصل</FrameTitle><FrameDescription>بيانات العميل المسجلة في النظام.</FrameDescription></FrameHeader><InfoLine label="الشركة" value={client.company||'—'}/><InfoLine label="رقم الهاتف" value={client.phone}/><InfoLine label="البريد الإلكتروني" value={client.email||'—'}/></FramePanel></Frame>
      <Frame spacing="sm"><FramePanel><FrameHeader><FrameTitle>العنوان والملاحظات</FrameTitle><FrameDescription>معلومات مرتبطة بالتعاملات.</FrameDescription></FrameHeader><InfoLine label="العنوان" value={client.address}/><InfoLine label="ملاحظات" value={client.notes||'لا توجد ملاحظات'}/></FramePanel></Frame>
    </div>
  </div></LocalizedTree>;
}

type ItemForm={name:string;description:string;category:string;unitPrice:string;unit:string;weight:string;dimensions:string};
const emptyItem:ItemForm={name:'',description:'',category:'',unitPrice:'',unit:'قطعة',weight:'',dimensions:''};
const emptyItemForLocale=(locale:'ar'|'en'):ItemForm=>({...emptyItem,unit:locale==='en'?'piece':'قطعة'});
function ItemsPage() {
  const { locale, direction } = useLanguage();
  const query=useListItems(),categoriesQuery=useListItemCategories(),qc=useQueryClient(),create=useCreateItem(),createCategory=useCreateItemCategory(),update=useUpdateItem(),remove=useDeleteItem();
  const [search,setSearch]=useState(''),[categoryFilter,setCategoryFilter]=useState(''),[unitFilter,setUnitFilter]=useState(''),[editing,setEditing]=useState<number|null>(null),[form,setForm]=useState<ItemForm>(()=>emptyItemForLocale(locale)),[notice,setNotice]=useState<Notice>(null);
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
      (!term||`${item.name} ${item.category} ${item.description||''}`.toLocaleLowerCase(locale).includes(term))&&
      (!categoryFilter||item.category.toLocaleLowerCase()===categoryFilter.toLocaleLowerCase())&&
      (!unitFilter||item.unit===unitFilter),
    );
  },[data,search,categoryFilter,unitFilter,locale]);
  const refresh=useCallback(()=>{
    void qc.invalidateQueries({queryKey:getListItemsQueryKey()});
    void qc.invalidateQueries({queryKey:getListItemCategoriesQueryKey()});
  },[qc]);
  const openForm=useCallback((item?:Item)=>{setEditing(item?.id??0);setForm(item?{name:item.name,description:item.description||'',category:item.category,unitPrice:String(item.unitPrice),unit:item.unit,weight:item.weight?String(item.weight):'',dimensions:item.dimensions||''}:emptyItemForLocale(locale));},[locale]);
  function submit(e:FormEvent){e.preventDefault();const data={name:form.name,description:form.description,category:form.category,unitPrice:Number(form.unitPrice),unit:form.unit,...(form.weight?{weight:Number(form.weight)}:{}),...(form.dimensions?{dimensions:form.dimensions}:{})};const done=()=>{setEditing(null);setNotice({message:editing?'تم تحديث الصنف':'تمت إضافة الصنف'});refresh();};if(editing)update.mutate({id:editing,data},{onSuccess:done,onError:()=>setNotice({message:'تعذر حفظ الصنف',error:true})});else create.mutate({data},{onSuccess:done,onError:()=>setNotice({message:'تعذر إضافة الصنف',error:true})});}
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
    {accessorKey:'name',header:({column})=><DataGridColumnHeader column={column} title={translateText('الصنف', locale)}/>,cell:({row})=><Link href={`/items/${row.original.id}`} className="entity-name detail-link"><span className="item-icon"><Package aria-hidden="true" size={17}/></span><strong>{row.original.name}</strong></Link>},
    {accessorKey:'category',header:({column})=><DataGridColumnHeader column={column} title={translateText('الفئة', locale)}/>,cell:({row})=><Badge variant="outline">{row.original.category}</Badge>},
    {accessorKey:'description',header:({column})=><DataGridColumnHeader column={column} title={translateText('الوصف', locale)}/>,cell:({row})=><span className="address-cell">{row.original.description||'—'}</span>},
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
          <DropdownMenuTrigger render={<Button type="button"><Plus size={17}/>{locale==='ar'?'إضافة صنف':'Add item'}<ChevronDown size={15}/></Button>}/>
          <DropdownMenuContent align={direction==='rtl'?'end':'start'} dir={direction}>
            <DropdownMenuItem onClick={()=>openForm()}><Package size={16}/>{locale==='ar'?'إضافة صنف':'Add item'}</DropdownMenuItem>
            <DropdownMenuItem onClick={()=>{setCategoryName('');setCategoryDialog(true);}}><Tag size={16}/>{locale==='ar'?'إضافة فئة':'Add category'}</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </div>
    <QueryState loading={query.isLoading} error={query.isError} retry={()=>query.refetch()} empty={!query.isLoading&&data.length===0}>
      <ReUiDataGrid title="أصناف المخزون" description="انقر بزر الفأرة الأيمن على أي صف لعرض إجراءاته." data={filtered} columns={columns} emptyMessage="لا توجد أصناف مطابقة." getRowActions={(item)=>({href:`/items/${item.id}`,onEdit:()=>openForm(item),onDelete:()=>del(item)})}/>
    </QueryState>
    {editing!==null&&<Modal title={editing?'تعديل بيانات الصنف':'إضافة صنف للمخزون'} onClose={()=>setEditing(null)}>{editing>0&&itemDetail.isLoading&&<p className="muted">جارٍ تحميل أحدث بيانات الصنف…</p>}<form className="form-grid" onSubmit={submit} key={editing}>
      <Field label={locale==='ar'?'اسم الصنف':'Item name'} value={form.name} inlineEdit={editing>0}><Input required value={form.name} onChange={e=>setForm({...form,name:e.target.value})}/></Field><Field label={locale==='ar'?'الفئة':'Category'} value={form.category} inlineEdit={editing>0}><AlignedSelect value={form.category||null} onValueChange={value=>setForm({...form,category:value||''})} placeholder={locale==='ar'?'اختر فئة':'Select a category'} ariaLabel={locale==='ar'?'فئة الصنف':'Item category'} required options={categories.map(name=>({value:name,label:name}))}/></Field>
      <Field label={locale==='ar'?'سعر الوحدة':'Unit price'} value={form.unitPrice} inlineEdit={editing>0}><Input required type="number" min="0" step="0.01" value={form.unitPrice} onChange={e=>setForm({...form,unitPrice:e.target.value})}/></Field><Field label={locale==='ar'?'وحدة القياس':'Unit'} value={form.unit} inlineEdit={editing>0}><Input required value={form.unit} onChange={e=>setForm({...form,unit:e.target.value})}/></Field>
      <Field label="الوزن (كجم)" value={form.weight} inlineEdit={editing>0}><Input type="number" min="0" step="0.1" value={form.weight} onChange={e=>setForm({...form,weight:e.target.value})}/></Field><Field label="الأبعاد" value={form.dimensions} inlineEdit={editing>0}><Input value={form.dimensions} onChange={e=>setForm({...form,dimensions:e.target.value})}/></Field>
      <Field label="الوصف" value={form.description} inlineEdit={editing>0} wide><Textarea rows={3} value={form.description} onChange={e=>setForm({...form,description:e.target.value})}/></Field>
      <div className="modal-actions"><Button type="button" variant="outline" onClick={()=>setEditing(null)}>إلغاء</Button><Button type="submit" disabled={create.isPending||update.isPending}>حفظ الصنف</Button></div>
    </form></Modal>}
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
  usePageBreadcrumbs(query.data ? [{ label: query.data.name }] : null);
  if(query.isLoading)return <LoadingBlock/>;
  if(query.isError||!query.data)return <QueryState loading={false} error retry={()=>query.refetch()}/>;
  const item=query.data;
  return <LocalizedTree><div className="page-enter">
    <div className="back-line"><Link href="/items" className="subtle-link"><ArrowLeft size={15}/> العودة إلى المخزون</Link></div>
    <PageHeading eyebrow="تفاصيل المخزون" title={item.name} description={item.category}/>
    <div className="client-detail-grid">
      <Frame spacing="sm"><FramePanel><FrameHeader><FrameTitle>بيانات الصنف</FrameTitle><FrameDescription>الوصف والتصنيف المسجلان.</FrameDescription></FrameHeader><InfoLine label="الفئة" value={item.category}/><InfoLine label="الوحدة" value={item.unit}/><InfoLine label="الوصف" value={item.description||'لا يوجد وصف'}/></FramePanel></Frame>
      <Frame spacing="sm"><FramePanel><FrameHeader><FrameTitle>التسعير والمقاييس</FrameTitle><FrameDescription>القيم المستخدمة عند إنشاء الشحنات.</FrameDescription></FrameHeader><InfoLine label="سعر الوحدة" value={money(item.unitPrice)}/><InfoLine label="الوزن" value={item.weight?`${item.weight} ${translateText('كجم', locale)}`:'—'}/><InfoLine label="الأبعاد" value={item.dimensions||'—'}/></FramePanel></Frame>
    </div>
  </div></LocalizedTree>;
}

type DeliveryForm={clientId:string;originAddress:string;destinationAddress:string;scheduledDate:string;notes:string;itemId:string;quantity:string};
const emptyDelivery:DeliveryForm={clientId:'',originAddress:'',destinationAddress:'',scheduledDate:new Date().toISOString().slice(0,10),notes:'',itemId:'',quantity:'1'};
function DeliveriesPage() {
  const { locale } = useLanguage();
  const statusNames = getStatusNames(locale);
  const allStatusesLabel = translateText('كل الحالات', locale);
  const [search,setSearch]=useState(''),[filter,setFilter]=useState<DeliveryStatus | ''>(''),[open,setOpen]=useState(false),[form,setForm]=useState<DeliveryForm>(emptyDelivery),[notice,setNotice]=useState<Notice>(null),[selectedDeliveryId,setSelectedDeliveryId]=useState<number|null>(null);
  const query=useListDeliveries(),clients=useListClients(),items=useListItems(),qc=useQueryClient(),create=useCreateDelivery(),updateStatus=useUpdateDeliveryStatus(),remove=useDeleteDelivery();
  const list=query.data||[], filtered=useMemo(()=>list.filter(d=>(!filter||d.status===filter)&&`${d.trackingNumber} ${d.clientName} ${d.originAddress} ${d.destinationAddress}`.toLowerCase().includes(search.toLowerCase())),[list,filter,search]);
  const refresh=useCallback(()=>qc.invalidateQueries({queryKey:getListDeliveriesQueryKey()}),[qc]);
  function submit(e:FormEvent){e.preventDefault();const client=clients.data?.find(c=>c.id===Number(form.clientId));if(!client){setNotice({message:'اختر عميلاً صالحاً للشحنة',error:true});return;}const item=items.data?.find(i=>i.id===Number(form.itemId));if(!item){setNotice({message:'اختر صنفاً صالحاً للشحنة',error:true});return;}create.mutate({data:{clientId:client.id,originAddress:form.originAddress,destinationAddress:form.destinationAddress,scheduledDate:new Date(form.scheduledDate).toISOString(),notes:form.notes,lineItems:[{itemId:item.id,quantity:Number(form.quantity),unitPrice:item.unitPrice}]}},{onSuccess:d=>{setOpen(false);setForm(emptyDelivery);setNotice({message:`تم إنشاء الشحنة ${d.trackingNumber}`,action:{label:'عرض الشحنة',onClick:()=>setSelectedDeliveryId(d.id)}});refresh();},onError:()=>setNotice({message:'تعذر إنشاء الشحنة',error:true})});}
  const status=useCallback((d:Delivery,next:DeliveryStatus)=>{updateStatus.mutate({id:d.id,data:{status:next}},{onSuccess:()=>{setNotice({message:`تم تحديث الحالة إلى ${statusNames[next]}`});refresh();qc.invalidateQueries({queryKey:getGetDeliveryQueryKey(d.id)});},onError:()=>setNotice({message:'تعذر تحديث حالة الشحنة',error:true})});},[locale,qc,refresh,statusNames,updateStatus]);
  const [deleteTarget,setDeleteTarget]=useState<Delivery|null>(null);
  const del=useCallback((delivery:Delivery)=>setDeleteTarget(delivery),[]);
  const confirmDelete=useCallback(()=>{if(!deleteTarget)return;const {id}=deleteTarget;setDeleteTarget(null);remove.mutate({id},{onSuccess:()=>{setNotice({message:'تم حذف الشحنة'});refresh()},onError:()=>setNotice({message:'تعذر حذف الشحنة',error:true})});},[deleteTarget,refresh,remove]);
  const columns=useMemo<ColumnDef<DataGridFeatures,Delivery>[]>(()=>[
    {accessorKey:'trackingNumber',header:({column})=><DataGridColumnHeader column={column} title={translateText('رقم التتبع', locale)}/>,cell:({row})=><button type="button" className="tracking-link tracking-button" onClick={()=>setSelectedDeliveryId(row.original.id)}>{row.original.trackingNumber}</button>},
    {accessorKey:'clientName',header:({column})=><DataGridColumnHeader column={column} title={translateText('العميل', locale)}/>},
    {accessorKey:'originAddress',header:({column})=><DataGridColumnHeader column={column} title={translateText('من', locale)}/>,cell:({row})=><span className="address-cell">{row.original.originAddress}</span>},
    {accessorKey:'destinationAddress',header:({column})=><DataGridColumnHeader column={column} title={translateText('إلى', locale)}/>,cell:({row})=><span className="address-cell">{row.original.destinationAddress}</span>},
    {accessorKey:'scheduledDate',header:({column})=><DataGridColumnHeader column={column} title={translateText('موعد التسليم', locale)}/>,cell:({row})=>date(row.original.scheduledDate)},
    {accessorKey:'status',header:({column})=><DataGridColumnHeader column={column} title={translateText('الحالة', locale)}/>,cell:({row})=><div className="status-select"><AlignedSelect value={statusNames[row.original.status]} disabled={row.original.status==='delivered'||row.original.status==='cancelled'} onValueChange={value=>{const next=getStatusFromLabel(value,statusNames);if(next)status(row.original,next)}} ariaLabel={`${translateText('حالة الشحنة', locale)} ${row.original.trackingNumber}`} className="status-select-trigger" size="sm" options={Object.values(statusNames).map(label=>({value:label,label}))}/></div>},
    {accessorKey:'totalAmount',header:({column})=><DataGridColumnHeader column={column} title={translateText('الإجمالي', locale)}/>,meta:{headerClassName:'text-end [&>div]:justify-end',cellClassName:'text-end tabular-nums'},cell:({row})=><span className="numeric">{money(row.original.totalAmount)}</span>},
  ],[locale,status]);
  return <LocalizedTree><div className="page-enter"><NoticeToast notice={notice} close={()=>setNotice(null)}/>
    <div className="toolbar"><SearchBox value={search} onChange={setSearch} placeholder="رقم التتبع أو العميل أو العنوان"/><div className="filter-select"><span>الحالة</span><AlignedSelect value={filter ? statusNames[filter] : allStatusesLabel} onValueChange={value=>{if(value===allStatusesLabel){setFilter('');return;}const next=getStatusFromLabel(value,statusNames);if(next)setFilter(next)}} ariaLabel="تصفية الشحنات حسب الحالة" className="filter-trigger" size="sm" options={[{value:allStatusesLabel,label:allStatusesLabel},...Object.values(statusNames).map(label=>({value:label,label}))]}/></div><div className="toolbar-actions"><Button type="button" onClick={()=>setOpen(true)}><Plus size={17}/> إنشاء شحنة</Button></div></div>
    <QueryState loading={query.isLoading} error={query.isError} retry={()=>query.refetch()} empty={!query.isLoading&&list.length===0}>
      <ReUiDataGrid title="سجل الشحنات" description="انقر بزر الفأرة الأيمن على أي صف لعرض إجراءاته." data={filtered} columns={columns} emptyMessage="لا توجد شحنات مطابقة." getRowActions={(delivery)=>({onView:()=>setSelectedDeliveryId(delivery.id),onDelete:()=>del(delivery)})}/>
    </QueryState>
    {open&&<Modal title="إنشاء شحنة جديدة" onClose={()=>setOpen(false)}><form className="form-grid" onSubmit={submit}>
      <SelectField label="العميل" value={form.clientId||null} onValueChange={value=>setForm({...form,clientId:value||''})} placeholder="اختر العميل" required options={(clients.data||[]).map(c=>({value:String(c.id),label:c.name}))}/>
      <SelectField label="الصنف" value={form.itemId||null} onValueChange={value=>setForm({...form,itemId:value||''})} placeholder="اختر الصنف" required options={(items.data||[]).map(i=>({value:String(i.id),label:`${i.name} — ${money(i.unitPrice)}`}))}/>
      <Field label="عنوان الانطلاق"><Input required value={form.originAddress} onChange={e=>setForm({...form,originAddress:e.target.value})}/></Field><Field label="عنوان الوجهة"><Input required value={form.destinationAddress} onChange={e=>setForm({...form,destinationAddress:e.target.value})}/></Field>
      <Field label="موعد التسليم"><Input required type="date" value={form.scheduledDate} onChange={e=>setForm({...form,scheduledDate:e.target.value})}/></Field><Field label="الكمية"><Input required type="number" min="1" value={form.quantity} onChange={e=>setForm({...form,quantity:e.target.value})}/></Field>
      <Field label="ملاحظات" wide><Textarea rows={3} value={form.notes} onChange={e=>setForm({...form,notes:e.target.value})}/></Field>
      <div className="modal-actions"><Button type="button" variant="outline" onClick={()=>setOpen(false)}>إلغاء</Button><Button type="submit" disabled={create.isPending}>{create.isPending?'جارٍ الإنشاء…':'إنشاء الشحنة'}</Button></div>
    </form></Modal>}
    {selectedDeliveryId !== null && <ShipmentDetailsDialog deliveryId={selectedDeliveryId} onClose={()=>setSelectedDeliveryId(null)}/>}
    <ConfirmDeleteDialog open={Boolean(deleteTarget)} title="حذف الشحنة؟" description={deleteTarget?`سيتم حذف الشحنة «${deleteTarget.trackingNumber}». لا يمكن التراجع عن هذا الإجراء.`:''} onCancel={()=>setDeleteTarget(null)} onConfirm={confirmDelete}/>
  </div></LocalizedTree>;
}

function DeliveryDetailPage() {
  const { locale } = useLanguage();
  const statusNames = getStatusNames(locale);
  const params=useParams<{id:string}>(), id=Number(params.id), query=useGetDelivery(id),qc=useQueryClient();
  const update=useUpdateDelivery(),statusMut=useUpdateDeliveryStatus(),receiptCreate=useCreateReceipt(),[notice,setNotice]=useState<Notice>(null),[edit,setEdit]=useState(false),[selectedLine,setSelectedLine]=useState<LineItemRow|null>(null),[form,setForm]=useState({originAddress:'',destinationAddress:'',scheduledDate:'',notes:''});
  const d=query.data;
  usePageBreadcrumbs(d ? [{ label: d.trackingNumber }] : null);
  const canEditDetails = d?.status === 'pending';
  const isTerminalStatus = d?.status === 'delivered' || d?.status === 'cancelled';
  function editStart(){if(!d||!canEditDetails)return;setForm({originAddress:d.originAddress,destinationAddress:d.destinationAddress,scheduledDate:d.scheduledDate.slice(0,10),notes:d.notes||''});setEdit(true);}
  function save(e:FormEvent){e.preventDefault();if(!d||d.status!=='pending'){setEdit(false);return;}update.mutate({id:d.id,data:{originAddress:form.originAddress,destinationAddress:form.destinationAddress,scheduledDate:new Date(form.scheduledDate).toISOString(),notes:form.notes}},{onSuccess:()=>{setEdit(false);setNotice({message:'تم تحديث تفاصيل الشحنة'});qc.invalidateQueries({queryKey:getGetDeliveryQueryKey(d.id)});qc.invalidateQueries({queryKey:getListDeliveriesQueryKey()});},onError:()=>setNotice({message:'تعذر تحديث الشحنة',error:true})});}
  function makeReceipt(){if(!d)return;receiptCreate.mutate({data:{deliveryId:d.id}},{onSuccess:r=>{setNotice({message:'تم إصدار الإيصال'});qc.invalidateQueries({queryKey:getListReceiptsQueryKey()});window.location.assign(`/receipts/${r.id}`);},onError:()=>setNotice({message:'تعذر إصدار الإيصال',error:true})});}
  if(query.isLoading)return <LoadingBlock/>;if(query.isError||!d)return <QueryState loading={false} error retry={()=>query.refetch()}/>;
  return <LocalizedTree><div className="page-enter">
    <div className="back-line"><Link href="/deliveries" className="subtle-link"><ArrowLeft size={15}/> العودة إلى الشحنات</Link></div>
     <PageHeading eyebrow={`رقم التتبع · ${d.trackingNumber}`} title="تفاصيل الشحنة" description={`أُنشئت في ${date(d.createdAt)}`} action={<><Button type="button" variant="outline" onClick={editStart} disabled={!canEditDetails} title={!canEditDetails ? (locale === 'ar' ? 'لا يمكن تعديل التفاصيل بعد إرسال الشحنة' : 'Details cannot be edited after dispatch') : undefined}>تعديل التفاصيل</Button><Button type="button" onClick={makeReceipt} disabled={receiptCreate.isPending}><ReceiptText aria-hidden="true"/>{receiptCreate.isPending?'جارٍ الإصدار…':'إصدار إيصال'}</Button></>}/>
    <NoticeToast notice={notice} close={()=>setNotice(null)}/>
    <div className="detail-grid">
      <Frame spacing="sm"><FramePanel><FrameHeader><FrameTitle>مسار الشحنة</FrameTitle><FrameDescription>حالة الرحلة وعناوين الاستلام والتسليم.</FrameDescription></FrameHeader>
        <div className="detail-status"><div><span className="eyebrow">حالة الشحنة</span><StatusPill status={d.status}/></div><div className="filter-select"><span>تحديث الحالة</span><AlignedSelect value={statusNames[d.status]} disabled={isTerminalStatus} onValueChange={value=>{const next=getStatusFromLabel(value,statusNames);if(next)statusMut.mutate({id:d.id,data:{status:next}},{onSuccess:()=>{setNotice({message:'تم تحديث الحالة'});qc.invalidateQueries({queryKey:getGetDeliveryQueryKey(d.id)});qc.invalidateQueries({queryKey:getListDeliveriesQueryKey()})},onError:()=>setNotice({message:'تعذر تحديث الحالة',error:true})})}} ariaLabel="تحديث حالة الشحنة" className="filter-trigger" size="sm" options={Object.values(statusNames).map(label=>({value:label,label}))}/></div></div>
        <div className="route-detail"><div className="route-point"><span className="route-circle origin" aria-hidden="true"/><div><small>نقطة الانطلاق</small><strong>{d.originAddress}</strong></div></div><div className="route-connector" aria-hidden="true"><i/></div><div className="route-point"><span className="route-circle destination" aria-hidden="true"/><div><small>الوجهة</small><strong>{d.destinationAddress}</strong></div></div></div>
      </FramePanel></Frame>
      <Frame spacing="sm"><FramePanel><FrameHeader><FrameTitle>معلومات أساسية</FrameTitle><FrameDescription>ملخص الشحنة والتواريخ.</FrameDescription></FrameHeader><InfoLine label="العميل" value={d.clientName}/><InfoLine label="رقم التتبع" value={d.trackingNumber} mono/><InfoLine label="تاريخ التسليم المتوقع" value={date(d.scheduledDate)}/><InfoLine label="تاريخ التسليم الفعلي" value={date(d.deliveredAt||undefined)}/><InfoLine label="ملاحظات" value={d.notes||'لا توجد ملاحظات'}/></FramePanel></Frame>
    </div>
     <LineItemsGrid title="الأصناف المشحونة" lines={d.lineItems} onLineSelect={setSelectedLine}/>
    <div className="total-line"><span>إجمالي الشحنة</span><strong>{money(d.totalAmount)}</strong></div>
      {edit&&canEditDetails&&<Modal title="تعديل تفاصيل الشحنة" onClose={()=>setEdit(false)}><form className="form-grid" onSubmit={save}><Field label="عنوان الانطلاق" value={form.originAddress} inlineEdit><Input required value={form.originAddress} onChange={e=>setForm({...form,originAddress:e.target.value})}/></Field><Field label="عنوان الوجهة" value={form.destinationAddress} inlineEdit><Input required value={form.destinationAddress} onChange={e=>setForm({...form,destinationAddress:e.target.value})}/></Field><Field label="موعد التسليم" value={form.scheduledDate} inlineEdit><Input type="date" required value={form.scheduledDate} onChange={e=>setForm({...form,scheduledDate:e.target.value})}/></Field><Field label="ملاحظات" value={form.notes} inlineEdit wide><Textarea value={form.notes} onChange={e=>setForm({...form,notes:e.target.value})}/></Field><div className="modal-actions"><Button type="button" variant="outline" onClick={()=>setEdit(false)}>إلغاء</Button><Button type="submit" disabled={update.isPending}>حفظ التغييرات</Button></div></form></Modal>}
      {selectedLine&&<LineItemDetailDialog source="shipment" reference={d.trackingNumber} line={selectedLine} onClose={()=>setSelectedLine(null)}/>}
  </div></LocalizedTree>;
}
function InfoLine({label,value,mono=false}:{label:string;value:string;mono?:boolean}){return <div className="info-line"><span>{label}</span><strong className={mono?'mono':''}><bdi dir={mono?'ltr':'auto'}>{value}</bdi></strong></div>}

function ReceiptsPage() {
  const { locale } = useLanguage();
  const query=useListReceipts(),deliveries=useListDeliveries(),create=useCreateReceipt(),qc=useQueryClient();
  const [selected,setSelected]=useState(''),[notice,setNotice]=useState<Notice>(null),[search,setSearch]=useState('');
  const list=query.data||[],filtered=useMemo(()=>list.filter(r=>`${r.receiptNumber} ${r.clientName} ${r.trackingNumber||''}`.toLowerCase().includes(search.toLowerCase())),[list,search]);
  const columns=useMemo<ColumnDef<DataGridFeatures,Receipt>[]>(()=>[
    {accessorKey:'receiptNumber',header:({column})=><DataGridColumnHeader column={column} title={translateText('رقم الإيصال', locale)}/>,cell:({row})=><Link href={`/receipts/${row.original.id}`} className="tracking-link">{row.original.receiptNumber}</Link>},
    {accessorKey:'trackingNumber',header:({column})=><DataGridColumnHeader column={column} title={translateText('رقم التتبع', locale)}/>,cell:({row})=>row.original.trackingNumber||'—'},
    {accessorKey:'clientName',header:({column})=><DataGridColumnHeader column={column} title={translateText('العميل', locale)}/>},
    {accessorKey:'issuedAt',header:({column})=><DataGridColumnHeader column={column} title={translateText('تاريخ الإصدار', locale)}/>,cell:({row})=>date(row.original.issuedAt)},
    {accessorKey:'totalAmount',header:({column})=><DataGridColumnHeader column={column} title={translateText('الإجمالي', locale)}/>,meta:{headerClassName:'text-end [&>div]:justify-end',cellClassName:'text-end tabular-nums'},cell:({row})=><span className="numeric">{money(row.original.totalAmount)}</span>},
  ],[locale]);
  function issue(e:FormEvent){e.preventDefault();const delivery=(deliveries.data||[]).find(candidate=>candidate.trackingNumber===selected);if(!delivery){setNotice({message:'اختر شحنة',error:true});return;}create.mutate({data:{deliveryId:delivery.id}},{onSuccess:r=>{setSelected('');setNotice({message:'تم إصدار الإيصال'});qc.invalidateQueries({queryKey:getListReceiptsQueryKey()});window.location.assign(`/receipts/${r.id}`)},onError:()=>setNotice({message:'تعذر إصدار الإيصال',error:true})});}
  return <LocalizedTree><div className="page-enter"><NoticeToast notice={notice} close={()=>setNotice(null)}/>
     <div className="toolbar"><SearchBox value={search} onChange={setSearch} placeholder="ابحث برقم الإيصال أو العميل"/><form className="toolbar-actions" onSubmit={issue}><AlignedSelect value={selected||null} onValueChange={value=>setSelected(value||'')} ariaLabel="الشحنة" placeholder="اختر شحنة" className="issue-select" required options={(deliveries.data||[]).map(d=>({value:d.trackingNumber,label:`${d.trackingNumber} · ${d.clientName}`}))}/><Button type="submit" disabled={!selected||create.isPending}><Plus size={16}/>{create.isPending?'جارٍ الإصدار…':'إصدار الإيصال'}</Button></form></div>
    <QueryState loading={query.isLoading} error={query.isError} retry={()=>query.refetch()} empty={!query.isLoading&&list.length===0}><ReUiDataGrid title="سجل الإيصالات" description="انقر بزر الفأرة الأيمن على أي صف لعرض المستند." data={filtered} columns={columns} emptyMessage="لا توجد إيصالات مطابقة." getRowActions={(receipt)=>({href:`/receipts/${receipt.id}`})}/></QueryState>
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
  const params=useParams<{id:string}>(),id=Number(params.id),query=useGetReceipt(id);
  const [selectedLine,setSelectedLine]=useState<LineItemRow|null>(null);
  const receipt=query.data;
  usePageBreadcrumbs(receipt ? [{ label: receipt.receiptNumber }] : null);
  if(query.isLoading)return <LoadingBlock/>;if(query.isError||!query.data)return <QueryState loading={false} error retry={()=>query.refetch()}/>;
  const r:Receipt=query.data;
  return <LocalizedTree><div className="page-enter receipt-detail-page">
    <div className="back-line"><Link href="/receipts" className="subtle-link"><ArrowLeft size={15}/> العودة إلى الإيصالات</Link></div>
    <PageHeading eyebrow={`إيصال رقم ${r.receiptNumber}`} title="تفاصيل الإيصال" description={`صدر في ${date(r.issuedAt)}`} action={<Button type="button" variant="outline" onClick={()=>window.print()}><FileText aria-hidden="true"/> طباعة</Button>}/>
    <Frame spacing="sm" className="receipt-paper"><FramePanel>
      <FrameHeader><FrameTitle>إيصال استلام</FrameTitle><FrameDescription>مستند مالي صادر بتاريخ {date(r.issuedAt)}.</FrameDescription></FrameHeader>
      <div className="receipt-head"><div className="brand-symbol"><CompanyLogo resolution={120} className="company-logo-image" alt="Global Express"/></div><div><span className="eyebrow">مستند مالي</span><strong className="receipt-no">{r.receiptNumber}</strong></div></div>
      <div className="receipt-client"><div><small>العميل</small><strong>{r.clientName}</strong><span>{r.clientEmail||'—'}</span></div><div><small>رقم التتبع</small><strong className="mono">{r.trackingNumber||'—'}</strong><span>{date(r.issuedAt)}</span></div></div>
       <LineItemsGrid title="تفاصيل الأصناف" lines={r.lineItems} wrapFrame={false} onLineSelect={setSelectedLine}/>
      <div className="receipt-totals"><InfoLine label="المجموع الفرعي" value={money(r.subtotal)}/><InfoLine label="الضريبة" value={money(r.tax)}/><div className="receipt-grand"><span>الإجمالي المستحق</span><strong>{money(r.totalAmount)}</strong></div></div>
      {r.notes&&<p className="receipt-note">{r.notes}</p>}
     </FramePanel></Frame>
      {selectedLine&&<LineItemDetailDialog source="receipt" reference={r.receiptNumber} line={selectedLine} onClose={()=>setSelectedLine(null)}/>}
  </div></LocalizedTree>;
}

function ReportsPage() {
  const { locale } = useLanguage();
  const statusNames = getStatusNames(locale);
  const allStatusesLabel = translateText('كل الحالات', locale);
  const [from,setFrom]=useState(''),[to,setTo]=useState(''),[status,setStatus]=useState(''),[notice,setNotice]=useState<Notice>(null);
  const deliveries=useExportDeliveriesExcel({from:from||undefined,to:to||undefined,status:status||undefined},{query:{enabled:false,queryKey:['/api/reports/deliveries-excel',{from,to,status}]}});
  const clients=useExportClientsExcel({query:{enabled:false,queryKey:['/api/reports/clients-excel']}});
  async function download(query:typeof deliveries,name:string){try{const result=await query.refetch();if(!result.data)throw new Error();const blob=result.data instanceof Blob?result.data:new Blob([result.data as unknown as BlobPart],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=name;a.click();URL.revokeObjectURL(url);setNotice({message:'بدأ تنزيل الملف',info:true});}catch{setNotice({message:'تعذر تصدير التقرير. حاول مرة أخرى.',error:true,action:{label:'إعادة المحاولة',onClick:()=>{void download(query,name)}}});}}
  return <LocalizedTree><div className="page-enter"><NoticeToast notice={notice} close={()=>setNotice(null)}/><Frame spacing="sm" className="report-filters"><FramePanel className="report-filters-panel"><FrameHeader><span className="eyebrow">تصفية الشحنات</span><FrameTitle>حدد نطاق التقرير</FrameTitle></FrameHeader><div className="filter-fields"><Field label="من تاريخ"><Input type="date" value={from} onChange={e=>setFrom(e.target.value)}/></Field><Field label="إلى تاريخ"><Input type="date" value={to} onChange={e=>setTo(e.target.value)}/></Field><SelectField label="حالة الشحنة" value={status ? statusNames[status as DeliveryStatus] ?? status : allStatusesLabel} onValueChange={value=>{if(value===allStatusesLabel){setStatus('');return;}const next=getStatusFromLabel(value,statusNames);if(next)setStatus(next)}} placeholder={allStatusesLabel} options={[{value:allStatusesLabel,label:allStatusesLabel},...Object.values(statusNames).map(label=>({value:label,label}))]}/></div></FramePanel></Frame><div className="report-list"><ReportRow icon={Truck} title="تقرير الشحنات" detail="ملف Excel يتضمن الشحنات ضمن عوامل التصفية المحددة." button="تصدير الشحنات" busy={deliveries.isFetching} onClick={()=>download(deliveries,'freight-deliveries.xlsx')}/><ReportRow icon={Users} title="تقرير العملاء" detail="قائمة العملاء وبيانات التواصل والعناوين." button="تصدير العملاء" busy={clients.isFetching} onClick={()=>download(clients,'freight-clients.xlsx')}/></div></div></LocalizedTree>;
}
function ReportRow({icon:Icon,title,detail,button,busy,onClick}:{icon:typeof Truck;title:string;detail:string;button:string;busy:boolean;onClick:()=>void}){return <LocalizedTree><Frame spacing="sm" className="report-row"><FramePanel className="report-row-panel"><div className="report-row-content"><div className="report-icon"><Icon aria-hidden="true" size={20}/></div><div className="report-copy"><h2>{title}</h2><p>{detail}</p></div><Button type="button" variant="outline" onClick={onClick} disabled={busy}><Download aria-hidden="true"/>{busy?'جارٍ تجهيز الملف…':button}</Button></div></FramePanel></Frame></LocalizedTree>}

export default App;
