import { useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import { QueryClient, QueryClientProvider, useQueryClient } from '@tanstack/react-query';
import { Link, Route, Router as WouterRouter, Switch, useLocation, useParams } from 'wouter';
import { useAuth } from '@workspace/replit-auth-web';
import {
  Activity, ArrowDownLeft, ArrowLeft, ArrowUpLeft, Box, CalendarDays,
  Check, ChevronDown, CircleAlert, Download, FileSpreadsheet, FileText,
  LayoutDashboard, LogOut, Menu, Package, Plus, ReceiptText, Search, Truck, Users, X,
  UserRound,
} from 'lucide-react';
import {
  getGetDeliveryQueryKey, getListClientsQueryKey,
  getListDeliveriesQueryKey, getListItemsQueryKey, getListReceiptsQueryKey,
  useCreateClient, useCreateDelivery, useCreateItem, useCreateReceipt, useDeleteClient,
  useDeleteDelivery, useDeleteItem, useExportClientsExcel, useExportDeliveriesExcel,
  useGetClient, useGetDashboardStats, useGetDelivery, useGetDeliveryStatusBreakdown, useGetItem, useGetRecentDeliveries,
  useGetReceipt, useGetRevenueByMonth, useListClients, useListDeliveries, useListItems,
  useListReceipts, useUpdateClient, useUpdateDelivery, useUpdateDeliveryStatus, useUpdateItem,
} from '@workspace/api-client-react';
import type { Delivery, DeliveryStatus, Item, Receipt } from '@workspace/api-client-react';
import NotFound from '@/pages/not-found';
import './index.css';

const queryClient = new QueryClient();
type PageKey = 'dashboard' | 'clients' | 'items' | 'deliveries' | 'receipts' | 'reports';
type Notice = { message: string; error?: boolean } | null;
const statusNames: Record<DeliveryStatus, string> = {
  pending: 'قيد الانتظار', in_transit: 'في الطريق', delivered: 'تم التسليم', cancelled: 'ملغاة',
};
const money = (n?: number) => new Intl.NumberFormat('ar-SA', { style: 'currency', currency: 'SAR', maximumFractionDigits: 0 }).format(n || 0);
const date = (value?: string) => value ? new Intl.DateTimeFormat('ar-SA', { dateStyle: 'medium' }).format(new Date(value)) : '—';
const routes: { key: PageKey; path: string; label: string; icon: typeof LayoutDashboard }[] = [
  { key: 'dashboard', path: '/', label: 'نظرة عامة', icon: LayoutDashboard },
  { key: 'deliveries', path: '/deliveries', label: 'الشحنات', icon: Truck },
  { key: 'clients', path: '/clients', label: 'العملاء', icon: Users },
  { key: 'items', path: '/items', label: 'المخزون', icon: Package },
  { key: 'receipts', path: '/receipts', label: 'الإيصالات', icon: ReceiptText },
  { key: 'reports', path: '/reports', label: 'التقارير', icon: FileSpreadsheet },
];

function App() {
  return <QueryClientProvider client={queryClient}>
    <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, '')}>
      <Switch>
        <Route path="/login" component={LoginPage} />
        <Route><AuthenticatedRoutes /></Route>
      </Switch>
    </WouterRouter>
  </QueryClientProvider>;
}

function AuthenticatedRoutes() {
  const auth = useAuth();
  if (auth.isLoading) return <div className="auth-loading" dir="rtl"><div className="load-mark"><Truck size={22}/></div><span>جارٍ تهيئة مساحة العمل</span></div>;
  if (!auth.isAuthenticated) return <LoginPage />;
  return <Shell logout={auth.logout}>
    <Switch>
      <Route path="/" component={DashboardPage}/>
      <Route path="/clients" component={ClientsPage}/>
      <Route path="/items" component={ItemsPage}/>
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
  return <main className="login-page" dir="rtl">
    <section className="login-art" aria-label="مساحة عمليات فريت مانجر">
      <div className="login-brand"><div className="brand-symbol"><Truck size={22}/></div><span>فريت مانجر</span></div>
      <div className="login-art-copy"><span className="eyebrow">كل يوم، على المسار</span><h1>عملياتك.<br/><em>تحت السيطرة.</em></h1><p>من أول طلب شحن وحتى إثبات التسليم، مساحة واحدة واضحة لفريقك.</p></div>
      <div className="route-lines" aria-hidden="true"><span/><span/><span/><i/><i/></div>
      <div className="art-foot"><span>إدارة الشحن بوضوح</span><span>01 — 06</span></div>
    </section>
    <section className="login-panel">
      <div className="login-form-wrap"><span className="eyebrow">مرحباً بعودتك</span><h2>تسجيل الدخول</h2><p className="muted">أدخل بيانات حسابك للوصول إلى مساحة العمليات.</p>
        <form onSubmit={submit} className="form-stack">
          <label>اسم المستخدم<input autoComplete="username" required value={username} onChange={e=>setUsername(e.target.value)} placeholder="اسم المستخدم" data-testid="input-username"/></label>
          <label>كلمة المرور<input autoComplete="current-password" type="password" required value={password} onChange={e=>setPassword(e.target.value)} placeholder="كلمة المرور" data-testid="input-password"/></label>
          {error && <div role="alert" className="form-error"><CircleAlert size={17}/>{error}</div>}
          <button className="button button-primary button-wide" disabled={busy} data-testid="button-local-login">{busy ? 'جارٍ تسجيل الدخول…' : 'دخول إلى مساحة العمل'}<ArrowLeft size={17}/></button>
        </form>
        <div className="login-divider"><span>أو</span></div>
        <button className="button button-outline button-wide" onClick={auth.login} data-testid="button-provider-login"><span className="provider-mark">R</span>الدخول عبر حساب Replit</button>
        <p className="login-secure"><span/> جلسة آمنة ومحمية</p>
      </div>
      <div className="login-footer">فريت مانجر <span>•</span> إدارة يومك من نقطة واحدة</div>
    </section>
  </main>;
}

function Shell({ children, logout }: { children: ReactNode; logout: () => void }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [location] = useLocation();
  const current = routes.find(r => r.path === location || (r.path !== '/' && location.startsWith(r.path)))?.label || 'مساحة العمل';
  return <div className="app-shell" dir="rtl">
    <aside className={`sidebar ${mobileOpen ? 'sidebar-open' : ''}`}>
      <Link href="/" className="sidebar-brand"><span className="brand-symbol"><Truck size={20}/></span><span>فريت مانجر<small>مركز العمليات</small></span></Link>
      <div className="side-section-label">القائمة الرئيسية</div>
      <nav aria-label="التنقل الرئيسي" className="side-nav">
        {routes.map(({key,path,label,icon:Icon})=><Link key={key} href={path} onClick={()=>setMobileOpen(false)} className={`side-link ${current===label?'active':''}`} data-testid={`link-nav-${key}`}><Icon size={18}/><span>{label}</span>{key==='deliveries' && <span className="nav-arrow"><ArrowUpLeft size={14}/></span>}</Link>)}
      </nav>
      <div className="sidebar-bottom"><div className="sidebar-note"><span className="note-dot"/><div><strong>حالة النظام</strong><small>الخدمات تعمل بشكل طبيعي</small></div></div><button className="side-link logout-link" onClick={logout} data-testid="button-logout"><LogOut size={18}/><span>تسجيل الخروج</span></button></div>
    </aside>
    {mobileOpen && <button className="mobile-scrim" aria-label="إغلاق القائمة" onClick={()=>setMobileOpen(false)}/>}
    <div className="workspace">
      <header className="topbar"><button className="icon-button mobile-menu" aria-label="فتح القائمة" onClick={()=>setMobileOpen(!mobileOpen)}><Menu size={20}/></button><div className="crumb"><span>مساحة العمل</span><b>/</b><strong>{current}</strong></div><div className="topbar-end"><span className="today"><CalendarDays size={16}/>{new Intl.DateTimeFormat('ar-SA',{dateStyle:'full'}).format(new Date())}</span><span className="user-badge" aria-label="حساب المستخدم"><UserRound size={17}/></span></div></header>
      <main className="content">{children}</main>
      <footer className="page-footer"><span>فريت مانجر</span><span>مساحة عمليات موحدة</span></footer>
    </div>
  </div>;
}

function PageHeading({ eyebrow, title, description, action }: { eyebrow: string; title: string; description: string; action?: ReactNode }) {
  return <div className="page-heading"><div><div className="eyebrow">{eyebrow}</div><h1>{title}</h1><p>{description}</p></div>{action && <div className="heading-actions">{action}</div>}</div>;
}
function NoticeBar({ notice, close }: { notice: Notice; close: () => void }) {
  if (!notice) return null;
  return <div role="status" className={`notice ${notice.error?'notice-error':''}`}><span>{notice.error?<CircleAlert size={17}/>:<Check size={17}/>}</span>{notice.message}<button onClick={close} aria-label="إغلاق التنبيه"><X size={16}/></button></div>;
}
function LoadingBlock() { return <div className="loading-block" aria-label="جارٍ التحميل"><i/><i/><i/></div>; }
function QueryState({ loading, error, retry, empty, children }: { loading:boolean; error:boolean; retry:()=>void; empty?:boolean; children?:ReactNode }) {
  if (loading) return <LoadingBlock/>;
  if (error) return <div className="state-panel"><CircleAlert/><strong>تعذر تحميل البيانات</strong><span>تحقق من الاتصال ثم حاول مرة أخرى.</span><button className="button button-outline" onClick={retry}>إعادة المحاولة</button></div>;
  if (empty) return <div className="state-panel"><Box/><strong>لا توجد بيانات بعد</strong><span>ستظهر السجلات هنا عند إضافتها إلى النظام.</span></div>;
  return <>{children}</>;
}
function StatusPill({ status }: { status: DeliveryStatus }) { return <span className={`status-pill status-${status}`}><i/>{statusNames[status]}</span>; }
function DataTable({ headers, children, empty }: { headers:string[]; children:ReactNode; empty?:boolean }) {
  return <div className="table-frame"><table><thead><tr>{headers.map(h=><th key={h}>{h}</th>)}</tr></thead><tbody>{empty?<tr><td colSpan={headers.length}><div className="inline-empty">لا توجد نتائج مطابقة</div></td></tr>:children}</tbody></table></div>;
}
function SearchBox({ value, onChange, placeholder='ابحث بالاسم أو الرقم' }: { value:string; onChange:(v:string)=>void; placeholder?:string }) {
  return <label className="search-box"><Search size={17}/><input aria-label={placeholder} value={value} onChange={e=>onChange(e.target.value)} placeholder={placeholder}/>{value && <button type="button" aria-label="مسح البحث" onClick={()=>onChange('')}><X size={15}/></button>}</label>;
}
function Modal({ title, onClose, children }: { title:string; onClose:()=>void; children:ReactNode }) {
  return <div className="modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget) onClose();}}><section role="dialog" aria-modal="true" aria-labelledby="modal-title" className="modal"><header><div><span className="eyebrow">بيانات السجل</span><h2 id="modal-title">{title}</h2></div><button className="icon-button" onClick={onClose} aria-label="إغلاق"><X size={19}/></button></header>{children}</section></div>;
}
function Field({ label, children, wide=false }: { label:string; children:ReactNode; wide?:boolean }) {
  return <label className={`field ${wide?'field-wide':''}`}><span>{label}</span>{children}</label>;
}

function DashboardPage() {
  const stats=useGetDashboardStats(), recent=useGetRecentDeliveries(), revenue=useGetRevenueByMonth(), breakdown=useGetDeliveryStatusBreakdown();
  const stat=stats.data;
  const rows=revenue.data||[];
  const maxRevenue=Math.max(...rows.map(r=>r.revenue),1);
  return <div className="page-enter">
    <PageHeading eyebrow="ملخص العمليات" title="صباح الخير، أهلاً بك" description="هذه صورة سريعة لما يجري في عملياتك اليوم." action={<Link href="/deliveries" className="button button-primary"><Plus size={17}/> شحنة جديدة</Link>}/>
    {stats.isError&&<div role="alert" className="notice notice-error"><CircleAlert size={17}/>تعذر تحميل مؤشرات الأعمال.<button className="retry-button" onClick={()=>stats.refetch()}>إعادة المحاولة</button></div>}
    <div className="stats-grid">
      <StatCard title="إجمالي العملاء" value={stat?.totalClients} icon={Users} detail="قاعدة العملاء" accent="teal"/>
      <StatCard title="إجمالي الشحنات" value={stat?.totalDeliveries} icon={Truck} detail={`${stat?.activeDeliveries??'—'} شحنة نشطة`} accent="gold"/>
      <StatCard title="إيراد هذا الشهر" value={stat?money(stat.monthlyRevenue):undefined} icon={Activity} detail="من الشحنات المسلّمة" accent="coral"/>
      <StatCard title="إيرادات كلية" value={stat?money(stat.totalRevenue):undefined} icon={ArrowDownLeft} detail="إجمالي الإيرادات المسجلة" accent="blue"/>
    </div>
    <div className="overview-grid">
      <section className="panel revenue-panel"><div className="panel-heading"><div><span className="eyebrow">الأداء المالي</span><h2>الإيرادات الشهرية</h2></div><span className="panel-icon"><Activity size={18}/></span></div>
        {revenue.isLoading?<LoadingBlock/>:revenue.isError?<RetryInline onClick={()=>revenue.refetch()}/>:rows.length===0?<div className="compact-empty">لا توجد بيانات إيرادات لهذه الفترة.</div>:<div className="chart-wrap"><div className="chart-y"><span>{money(maxRevenue)}</span><span>{money(maxRevenue/2)}</span><span>٠</span></div><div className="chart-bars">{rows.map((r,i)=><div className="bar-column" key={`${r.year}-${r.month}`} title={`${r.label||r.month}: ${money(r.revenue)}`}><span className="bar-value">{money(r.revenue)}</span><div className="bar-track"><div className={`bar ${i===rows.length-1?'bar-current':''}`} style={{height:`${Math.max(4,(r.revenue/maxRevenue)*100)}%`}}/></div><span className="bar-label">{r.label||r.month}</span></div>)}</div></div>}
      </section>
      <section className="panel status-panel"><div className="panel-heading"><div><span className="eyebrow">حركة الأسطول</span><h2>حالة الشحنات</h2></div><Link href="/deliveries" className="subtle-link">عرض الكل <ArrowLeft size={14}/></Link></div>
        {breakdown.isLoading?<LoadingBlock/>:breakdown.isError?<RetryInline onClick={()=>breakdown.refetch()}/>:<div className="status-list">{(['in_transit','pending','delivered','cancelled'] as DeliveryStatus[]).map((s,i)=>{const count=breakdown.data?.[s]??0;const total=Object.values(breakdown.data||{}).reduce((a,b)=>a+b,0)||1;return <div className="status-row" key={s}><span className={`status-marker marker-${s}`}/><span>{statusNames[s]}</span><strong>{count}</strong><div className="mini-progress"><i style={{width:`${count/total*100}%`,animationDelay:`${i*80}ms`}}/></div></div>})}</div>}
        <div className="status-summary"><span>قيد التنفيذ</span><strong>{stat?.activeDeliveries??'—'}</strong><small>شحنة نشطة الآن</small></div>
      </section>
    </div>
    <section className="panel recent-panel"><div className="panel-heading"><div><span className="eyebrow">آخر التحديثات</span><h2>أحدث الشحنات</h2></div><Link href="/deliveries" className="button button-quiet">كل الشحنات <ArrowLeft size={15}/></Link></div>
      <QueryState loading={recent.isLoading} error={recent.isError} retry={()=>recent.refetch()} empty={!recent.isLoading&&!!recent.data&&recent.data.length===0}>
        <DataTable headers={['رقم التتبع','العميل','الوجهة','الحالة','القيمة','التاريخ']}>{(recent.data||[]).map(d=><tr key={d.id}><td><Link className="tracking-link" href={`/deliveries/${d.id}`}>{d.trackingNumber}</Link></td><td>{d.clientName}</td><td className="address-cell">{d.destinationAddress}</td><td><StatusPill status={d.status}/></td><td className="numeric">{money(d.totalAmount)}</td><td>{date(d.scheduledDate)}</td></tr>)}</DataTable>
      </QueryState>
    </section>
  </div>;
}
function StatCard({title,value,icon:Icon,detail,accent}:{title:string;value?:string|number;icon:typeof Users;detail:string;accent:string}) {
  return <article className={`stat-card stat-${accent}`}><div className="stat-top"><span>{title}</span><span className="stat-icon"><Icon size={19}/></span></div><strong>{value===undefined?<span className="skeleton-number"/>:value}</strong><small>{detail}</small></article>;
}
function RetryInline({onClick}:{onClick:()=>void}) { return <div className="compact-empty">تعذر التحميل. <button onClick={onClick}>إعادة المحاولة</button></div>; }

type ClientForm={name:string;email:string;phone:string;address:string;company:string;notes:string};
const emptyClient:ClientForm={name:'',email:'',phone:'',address:'',company:'',notes:''};
function ClientsPage() {
  const query=useListClients(), qc=useQueryClient(), create=useCreateClient(), update=useUpdateClient(), remove=useDeleteClient();
  const [search,setSearch]=useState(''), [editing,setEditing]=useState<number|null>(null), [form,setForm]=useState<ClientForm>(emptyClient), [notice,setNotice]=useState<Notice>(null);
  const clientDetail=useGetClient(editing&&editing>0?editing:0);
  const clients=query.data||[];
  const filtered=clients.filter(c=>`${c.name} ${c.company||''} ${c.phone} ${c.email}`.toLowerCase().includes(search.toLowerCase()));
  const refresh=()=>qc.invalidateQueries({queryKey:getListClientsQueryKey()});
  function openForm(client?: (typeof clients)[number]) { setEditing(client?.id??0);setForm(client?{name:client.name,email:client.email,phone:client.phone,address:client.address,company:client.company||'',notes:client.notes||''}:emptyClient); }
  function submit(e:FormEvent) {e.preventDefault();const data={...form};const finish=()=>{setEditing(null);setNotice({message:editing?'تم تحديث بيانات العميل':'تمت إضافة العميل'});refresh();}; if(editing){update.mutate({id:editing,data},{onSuccess:finish,onError:()=>setNotice({message:'تعذر حفظ بيانات العميل',error:true})});}else{create.mutate({data},{onSuccess:finish,onError:()=>setNotice({message:'تعذر إضافة العميل',error:true})});}}
  function del(id:number,name:string){if(!window.confirm(`هل تريد حذف العميل «${name}»؟`))return;remove.mutate({id},{onSuccess:()=>{setNotice({message:'تم حذف العميل'});refresh()},onError:()=>setNotice({message:'تعذر حذف العميل',error:true})});}
  return <div className="page-enter"><PageHeading eyebrow="العلاقات التجارية" title="العملاء" description="إدارة جهات التواصل وعناوين الاستلام والتسليم." action={<button className="button button-primary" onClick={()=>openForm()}><Plus size={17}/> إضافة عميل</button>}/><NoticeBar notice={notice} close={()=>setNotice(null)}/>
    <div className="toolbar"><SearchBox value={search} onChange={setSearch} placeholder="ابحث باسم العميل أو الشركة أو الهاتف"/><span className="result-count">{filtered.length} عميل</span></div>
    <QueryState loading={query.isLoading} error={query.isError} retry={()=>query.refetch()} empty={!query.isLoading&&clients.length===0}>
      <DataTable headers={['العميل','الشركة','الهاتف','البريد الإلكتروني','العنوان','إجراءات']} empty={filtered.length===0}>{filtered.map(c=><tr key={c.id}><td><div className="entity-name"><span className="initial-avatar">{c.name.slice(0,1)}</span><strong>{c.name}</strong></div></td><td>{c.company||'—'}</td><td dir="ltr" className="numeric">{c.phone}</td><td className="email-cell">{c.email}</td><td className="address-cell">{c.address}</td><td><div className="row-actions"><button onClick={()=>openForm(c)} aria-label={`تعديل ${c.name}`} className="text-action">تعديل</button><button onClick={()=>del(c.id,c.name)} aria-label={`حذف ${c.name}`} className="text-action danger">حذف</button></div></td></tr>)}</DataTable>
    </QueryState>
    {editing!==null&&<Modal title={editing?'تعديل بيانات العميل':'إضافة عميل جديد'} onClose={()=>setEditing(null)}>{editing>0&&clientDetail.isLoading&&<p className="muted">جارٍ تحميل أحدث بيانات العميل…</p>}<form className="form-grid" onSubmit={submit}>
      <Field label="اسم العميل"><input required value={form.name} onChange={e=>setForm({...form,name:e.target.value})}/></Field><Field label="الشركة"><input value={form.company} onChange={e=>setForm({...form,company:e.target.value})}/></Field>
      <Field label="البريد الإلكتروني"><input type="email" value={form.email} onChange={e=>setForm({...form,email:e.target.value})}/></Field><Field label="رقم الهاتف"><input required value={form.phone} onChange={e=>setForm({...form,phone:e.target.value})}/></Field>
      <Field label="العنوان" wide><input required value={form.address} onChange={e=>setForm({...form,address:e.target.value})}/></Field><Field label="ملاحظات" wide><textarea rows={3} value={form.notes} onChange={e=>setForm({...form,notes:e.target.value})}/></Field>
      <div className="modal-actions"><button type="button" className="button button-outline" onClick={()=>setEditing(null)}>إلغاء</button><button className="button button-primary" disabled={create.isPending||update.isPending}>{create.isPending||update.isPending?'جارٍ الحفظ…':'حفظ بيانات العميل'}</button></div>
    </form></Modal>}
  </div>;
}

type ItemForm={name:string;description:string;category:string;unitPrice:string;unit:string;weight:string;dimensions:string};
const emptyItem:ItemForm={name:'',description:'',category:'عام',unitPrice:'',unit:'قطعة',weight:'',dimensions:''};
function ItemsPage() {
  const query=useListItems(),qc=useQueryClient(),create=useCreateItem(),update=useUpdateItem(),remove=useDeleteItem();
  const [search,setSearch]=useState(''),[editing,setEditing]=useState<number|null>(null),[form,setForm]=useState<ItemForm>(emptyItem),[notice,setNotice]=useState<Notice>(null);
  const itemDetail=useGetItem(editing&&editing>0?editing:0);
  const data=query.data||[], filtered=data.filter(i=>`${i.name} ${i.category} ${i.description||''}`.toLowerCase().includes(search.toLowerCase()));
  const refresh=()=>qc.invalidateQueries({queryKey:getListItemsQueryKey()});
  function openForm(item?:Item){setEditing(item?.id??0);setForm(item?{name:item.name,description:item.description||'',category:item.category,unitPrice:String(item.unitPrice),unit:item.unit,weight:item.weight?String(item.weight):'',dimensions:item.dimensions||''}:emptyItem);}
  function submit(e:FormEvent){e.preventDefault();const data={name:form.name,description:form.description,category:form.category,unitPrice:Number(form.unitPrice),unit:form.unit,...(form.weight?{weight:Number(form.weight)}:{}),...(form.dimensions?{dimensions:form.dimensions}:{})};const done=()=>{setEditing(null);setNotice({message:editing?'تم تحديث الصنف':'تمت إضافة الصنف'});refresh();};if(editing)update.mutate({id:editing,data},{onSuccess:done,onError:()=>setNotice({message:'تعذر حفظ الصنف',error:true})});else create.mutate({data},{onSuccess:done,onError:()=>setNotice({message:'تعذر إضافة الصنف',error:true})});}
  function del(item:Item){if(!window.confirm(`هل تريد حذف الصنف «${item.name}»؟`))return;remove.mutate({id:item.id},{onSuccess:()=>{setNotice({message:'تم حذف الصنف'});refresh()},onError:()=>setNotice({message:'تعذر حذف الصنف',error:true})});}
  return <div className="page-enter"><PageHeading eyebrow="إدارة المنتجات" title="المخزون" description="كتالوج الأصناف والأسعار والوحدات المستخدمة في الشحنات." action={<button className="button button-primary" onClick={()=>openForm()}><Plus size={17}/> إضافة صنف</button>}/><NoticeBar notice={notice} close={()=>setNotice(null)}/>
    <div className="toolbar"><SearchBox value={search} onChange={setSearch} placeholder="ابحث عن صنف أو فئة"/><span className="result-count">{filtered.length} صنف</span></div>
    <QueryState loading={query.isLoading} error={query.isError} retry={()=>query.refetch()} empty={!query.isLoading&&data.length===0}>
      <DataTable headers={['الصنف','الفئة','الوصف','سعر الوحدة','الوحدة','الوزن','إجراءات']} empty={!filtered.length}>{filtered.map(i=><tr key={i.id}><td><div className="entity-name"><span className="item-icon"><Package size={17}/></span><strong>{i.name}</strong></div></td><td><span className="category-tag">{i.category}</span></td><td className="address-cell">{i.description||'—'}</td><td className="numeric">{money(i.unitPrice)}</td><td>{i.unit}</td><td>{i.weight?`${i.weight} كجم`:'—'}</td><td><div className="row-actions"><button onClick={()=>openForm(i)} className="text-action">تعديل</button><button onClick={()=>del(i)} className="text-action danger">حذف</button></div></td></tr>)}</DataTable>
    </QueryState>
    {editing!==null&&<Modal title={editing?'تعديل بيانات الصنف':'إضافة صنف للمخزون'} onClose={()=>setEditing(null)}>{editing>0&&itemDetail.isLoading&&<p className="muted">جارٍ تحميل أحدث بيانات الصنف…</p>}<form className="form-grid" onSubmit={submit}>
      <Field label="اسم الصنف"><input required value={form.name} onChange={e=>setForm({...form,name:e.target.value})}/></Field><Field label="الفئة"><input required value={form.category} onChange={e=>setForm({...form,category:e.target.value})}/></Field>
      <Field label="سعر الوحدة (ر.س)"><input required type="number" min="0" step="0.01" value={form.unitPrice} onChange={e=>setForm({...form,unitPrice:e.target.value})}/></Field><Field label="وحدة القياس"><input required value={form.unit} onChange={e=>setForm({...form,unit:e.target.value})}/></Field>
      <Field label="الوزن (كجم)"><input type="number" min="0" step="0.1" value={form.weight} onChange={e=>setForm({...form,weight:e.target.value})}/></Field><Field label="الأبعاد"><input value={form.dimensions} onChange={e=>setForm({...form,dimensions:e.target.value})}/></Field>
      <Field label="الوصف" wide><textarea rows={3} value={form.description} onChange={e=>setForm({...form,description:e.target.value})}/></Field>
      <div className="modal-actions"><button type="button" className="button button-outline" onClick={()=>setEditing(null)}>إلغاء</button><button className="button button-primary" disabled={create.isPending||update.isPending}>حفظ الصنف</button></div>
    </form></Modal>}
  </div>;
}

type DeliveryForm={clientId:string;originAddress:string;destinationAddress:string;scheduledDate:string;notes:string;itemId:string;quantity:string};
const emptyDelivery:DeliveryForm={clientId:'',originAddress:'',destinationAddress:'',scheduledDate:new Date().toISOString().slice(0,10),notes:'',itemId:'',quantity:'1'};
function DeliveriesPage() {
  const [search,setSearch]=useState(''),[filter,setFilter]=useState(''),[open,setOpen]=useState(false),[form,setForm]=useState<DeliveryForm>(emptyDelivery),[notice,setNotice]=useState<Notice>(null);
  const query=useListDeliveries(),clients=useListClients(),items=useListItems(),qc=useQueryClient(),create=useCreateDelivery(),updateStatus=useUpdateDeliveryStatus(),remove=useDeleteDelivery();
  const list=query.data||[], filtered=list.filter(d=>(!filter||d.status===filter)&&`${d.trackingNumber} ${d.clientName} ${d.originAddress} ${d.destinationAddress}`.toLowerCase().includes(search.toLowerCase()));
  const refresh=()=>qc.invalidateQueries({queryKey:getListDeliveriesQueryKey()});
  function submit(e:FormEvent){e.preventDefault();const item=items.data?.find(i=>i.id===Number(form.itemId));if(!item){setNotice({message:'اختر صنفاً صالحاً للشحنة',error:true});return;}create.mutate({data:{clientId:Number(form.clientId),originAddress:form.originAddress,destinationAddress:form.destinationAddress,scheduledDate:new Date(form.scheduledDate).toISOString(),notes:form.notes,lineItems:[{itemId:item.id,quantity:Number(form.quantity),unitPrice:item.unitPrice}]}},{onSuccess:d=>{setOpen(false);setForm(emptyDelivery);setNotice({message:`تم إنشاء الشحنة ${d.trackingNumber}`});refresh();},onError:()=>setNotice({message:'تعذر إنشاء الشحنة',error:true})});}
  function status(d:Delivery,next:DeliveryStatus){updateStatus.mutate({id:d.id,data:{status:next}},{onSuccess:()=>{setNotice({message:`تم تحديث الحالة إلى ${statusNames[next]}`});refresh();qc.invalidateQueries({queryKey:getGetDeliveryQueryKey(d.id)});},onError:()=>setNotice({message:'تعذر تحديث حالة الشحنة',error:true})});}
  function del(d:Delivery){if(!window.confirm(`حذف الشحنة ${d.trackingNumber}؟`))return;remove.mutate({id:d.id},{onSuccess:()=>{setNotice({message:'تم حذف الشحنة'});refresh()},onError:()=>setNotice({message:'تعذر حذف الشحنة',error:true})});}
  return <div className="page-enter"><PageHeading eyebrow="إدارة النقل" title="الشحنات" description="تابع حالة الإرسال ومواعيد التسليم وتفاصيل كل رحلة." action={<button className="button button-primary" onClick={()=>setOpen(true)}><Plus size={17}/> إنشاء شحنة</button>}/><NoticeBar notice={notice} close={()=>setNotice(null)}/>
    <div className="toolbar"><SearchBox value={search} onChange={setSearch} placeholder="رقم التتبع أو العميل أو العنوان"/><label className="filter-select"><span>الحالة</span><select value={filter} onChange={e=>setFilter(e.target.value)}><option value="">كل الحالات</option>{Object.entries(statusNames).map(([v,l])=><option value={v} key={v}>{l}</option>)}</select><ChevronDown size={14}/></label><span className="result-count">{filtered.length} شحنة</span></div>
    <QueryState loading={query.isLoading} error={query.isError} retry={()=>query.refetch()} empty={!query.isLoading&&list.length===0}>
      <DataTable headers={['رقم التتبع','العميل','من','إلى','موعد التسليم','الحالة','الإجمالي','إجراءات']} empty={!filtered.length}>{filtered.map(d=><tr key={d.id}><td><Link href={`/deliveries/${d.id}`} className="tracking-link">{d.trackingNumber}</Link></td><td>{d.clientName}</td><td className="address-cell">{d.originAddress}</td><td className="address-cell">{d.destinationAddress}</td><td>{date(d.scheduledDate)}</td><td><label className="status-select"><span className="sr-only">تغيير حالة {d.trackingNumber}</span><select value={d.status} onChange={e=>status(d,e.target.value as DeliveryStatus)} aria-label={`حالة الشحنة ${d.trackingNumber}`}>{Object.entries(statusNames).map(([v,l])=><option value={v} key={v}>{l}</option>)}</select></label></td><td className="numeric">{money(d.totalAmount)}</td><td><div className="row-actions"><Link href={`/deliveries/${d.id}`} className="text-action">تفاصيل</Link><button onClick={()=>del(d)} className="text-action danger">حذف</button></div></td></tr>)}</DataTable>
    </QueryState>
    {open&&<Modal title="إنشاء شحنة جديدة" onClose={()=>setOpen(false)}><form className="form-grid" onSubmit={submit}>
      <Field label="العميل"><select required value={form.clientId} onChange={e=>setForm({...form,clientId:e.target.value})}><option value="">اختر العميل</option>{(clients.data||[]).map(c=><option value={c.id} key={c.id}>{c.name}</option>)}</select></Field>
      <Field label="الصنف"><select required value={form.itemId} onChange={e=>setForm({...form,itemId:e.target.value})}><option value="">اختر الصنف</option>{(items.data||[]).map(i=><option value={i.id} key={i.id}>{i.name} — {money(i.unitPrice)}</option>)}</select></Field>
      <Field label="عنوان الانطلاق"><input required value={form.originAddress} onChange={e=>setForm({...form,originAddress:e.target.value})}/></Field><Field label="عنوان الوجهة"><input required value={form.destinationAddress} onChange={e=>setForm({...form,destinationAddress:e.target.value})}/></Field>
      <Field label="موعد التسليم"><input required type="date" value={form.scheduledDate} onChange={e=>setForm({...form,scheduledDate:e.target.value})}/></Field><Field label="الكمية"><input required type="number" min="1" value={form.quantity} onChange={e=>setForm({...form,quantity:e.target.value})}/></Field>
      <Field label="ملاحظات" wide><textarea rows={3} value={form.notes} onChange={e=>setForm({...form,notes:e.target.value})}/></Field>
      <div className="modal-actions"><button type="button" className="button button-outline" onClick={()=>setOpen(false)}>إلغاء</button><button className="button button-primary" disabled={create.isPending}>{create.isPending?'جارٍ الإنشاء…':'إنشاء الشحنة'}</button></div>
    </form></Modal>}
  </div>;
}

function DeliveryDetailPage() {
  const params=useParams<{id:string}>(), id=Number(params.id), query=useGetDelivery(id),qc=useQueryClient();
  const update=useUpdateDelivery(),statusMut=useUpdateDeliveryStatus(),receiptCreate=useCreateReceipt(),[notice,setNotice]=useState<Notice>(null),[edit,setEdit]=useState(false),[form,setForm]=useState({originAddress:'',destinationAddress:'',scheduledDate:'',notes:''});
  const d=query.data;
  function editStart(){if(!d)return;setForm({originAddress:d.originAddress,destinationAddress:d.destinationAddress,scheduledDate:d.scheduledDate.slice(0,10),notes:d.notes||''});setEdit(true);}
  function save(e:FormEvent){e.preventDefault();if(!d)return;update.mutate({id:d.id,data:{originAddress:form.originAddress,destinationAddress:form.destinationAddress,scheduledDate:new Date(form.scheduledDate).toISOString(),notes:form.notes}},{onSuccess:()=>{setEdit(false);setNotice({message:'تم تحديث تفاصيل الشحنة'});qc.invalidateQueries({queryKey:getGetDeliveryQueryKey(d.id)});qc.invalidateQueries({queryKey:getListDeliveriesQueryKey()});},onError:()=>setNotice({message:'تعذر تحديث الشحنة',error:true})});}
  function makeReceipt(){if(!d)return;receiptCreate.mutate({data:{deliveryId:d.id}},{onSuccess:r=>{setNotice({message:'تم إصدار الإيصال'});qc.invalidateQueries({queryKey:getListReceiptsQueryKey()});window.location.assign(`/receipts/${r.id}`);},onError:()=>setNotice({message:'تعذر إصدار الإيصال',error:true})});}
  if(query.isLoading)return <LoadingBlock/>;if(query.isError||!d)return <QueryState loading={false} error retry={()=>query.refetch()}/>;
  return <div className="page-enter"><div className="back-line"><Link href="/deliveries" className="subtle-link"><ArrowLeft size={15}/> العودة إلى الشحنات</Link></div><PageHeading eyebrow={`رقم التتبع · ${d.trackingNumber}`} title="تفاصيل الشحنة" description={`أُنشئت في ${date(d.createdAt)}`} action={<><button className="button button-outline" onClick={editStart}>تعديل التفاصيل</button><button className="button button-primary" onClick={makeReceipt} disabled={receiptCreate.isPending}><ReceiptText size={16}/>{receiptCreate.isPending?'جارٍ الإصدار…':'إصدار إيصال'}</button></>}/><NoticeBar notice={notice} close={()=>setNotice(null)}/>
    <div className="detail-grid"><section className="panel detail-main"><div className="detail-status"><div><span className="eyebrow">حالة الشحنة</span><StatusPill status={d.status}/></div><label className="filter-select"><span>تحديث الحالة</span><select value={d.status} onChange={e=>statusMut.mutate({id:d.id,data:{status:e.target.value as DeliveryStatus}},{onSuccess:()=>{setNotice({message:'تم تحديث الحالة'});qc.invalidateQueries({queryKey:getGetDeliveryQueryKey(d.id)});qc.invalidateQueries({queryKey:getListDeliveriesQueryKey()})},onError:()=>setNotice({message:'تعذر تحديث الحالة',error:true})})}>{Object.entries(statusNames).map(([v,l])=><option value={v} key={v}>{l}</option>)}</select></label></div>
      <div className="route-detail"><div className="route-point"><span className="route-circle origin"/><div><small>نقطة الانطلاق</small><strong>{d.originAddress}</strong></div></div><div className="route-connector"><i/></div><div className="route-point"><span className="route-circle destination"/><div><small>الوجهة</small><strong>{d.destinationAddress}</strong></div></div></div>
      <div className="detail-subhead"><h2>الأصناف المشحونة</h2><span>{d.lineItems.length} صنف</span></div><DataTable headers={['الصنف','الكمية','سعر الوحدة','الإجمالي']}>{d.lineItems.map((line,i)=><tr key={`${line.itemId}-${i}`}><td>{line.itemName}</td><td>{line.quantity}</td><td>{money(line.unitPrice)}</td><td className="numeric">{money(line.total)}</td></tr>)}</DataTable><div className="total-line"><span>إجمالي الشحنة</span><strong>{money(d.totalAmount)}</strong></div>
    </section><aside className="panel detail-aside"><span className="eyebrow">ملخص الشحنة</span><h2>معلومات أساسية</h2><InfoLine label="العميل" value={d.clientName}/><InfoLine label="رقم التتبع" value={d.trackingNumber} mono/><InfoLine label="تاريخ التسليم المتوقع" value={date(d.scheduledDate)}/><InfoLine label="تاريخ التسليم الفعلي" value={date(d.deliveredAt||undefined)}/><InfoLine label="ملاحظات" value={d.notes||'لا توجد ملاحظات'}/></aside></div>
    {edit&&<Modal title="تعديل تفاصيل الشحنة" onClose={()=>setEdit(false)}><form className="form-grid" onSubmit={save}><Field label="عنوان الانطلاق"><input required value={form.originAddress} onChange={e=>setForm({...form,originAddress:e.target.value})}/></Field><Field label="عنوان الوجهة"><input required value={form.destinationAddress} onChange={e=>setForm({...form,destinationAddress:e.target.value})}/></Field><Field label="موعد التسليم"><input type="date" required value={form.scheduledDate} onChange={e=>setForm({...form,scheduledDate:e.target.value})}/></Field><Field label="ملاحظات" wide><textarea value={form.notes} onChange={e=>setForm({...form,notes:e.target.value})}/></Field><div className="modal-actions"><button type="button" className="button button-outline" onClick={()=>setEdit(false)}>إلغاء</button><button className="button button-primary" disabled={update.isPending}>حفظ التغييرات</button></div></form></Modal>}
  </div>;
}
function InfoLine({label,value,mono=false}:{label:string;value:string;mono?:boolean}){return <div className="info-line"><span>{label}</span><strong className={mono?'mono':''}>{value}</strong></div>}

function ReceiptsPage() {
  const query=useListReceipts(),deliveries=useListDeliveries(),create=useCreateReceipt(),qc=useQueryClient();
  const [selected,setSelected]=useState(''),[notice,setNotice]=useState<Notice>(null),[search,setSearch]=useState('');
  const list=query.data||[],filtered=list.filter(r=>`${r.receiptNumber} ${r.clientName} ${r.trackingNumber||''}`.toLowerCase().includes(search.toLowerCase()));
  function issue(e:FormEvent){e.preventDefault();if(!selected)return;create.mutate({data:{deliveryId:Number(selected)}},{onSuccess:r=>{setSelected('');setNotice({message:'تم إصدار الإيصال'});qc.invalidateQueries({queryKey:getListReceiptsQueryKey()});window.location.assign(`/receipts/${r.id}`)},onError:()=>setNotice({message:'تعذر إصدار الإيصال',error:true})});}
  return <div className="page-enter"><PageHeading eyebrow="المستندات المالية" title="الإيصالات" description="إصدار إيصالات مرتبطة بالشحنات والرجوع إلى المستندات السابقة."/><NoticeBar notice={notice} close={()=>setNotice(null)}/>
    <section className="panel issue-panel"><div className="issue-icon"><ReceiptText size={21}/></div><div className="issue-copy"><span className="eyebrow">إيصال جديد</span><h2>إنشاء إيصال من شحنة</h2><p>اختر الشحنة لإصدار إيصال يتضمن تفاصيل العميل والأصناف والقيمة.</p></div><form className="issue-form" onSubmit={issue}><label className="sr-only" htmlFor="receipt-delivery">الشحنة</label><select id="receipt-delivery" required value={selected} onChange={e=>setSelected(e.target.value)}><option value="">اختر شحنة</option>{(deliveries.data||[]).map(d=><option value={d.id} key={d.id}>{d.trackingNumber} · {d.clientName}</option>)}</select><button className="button button-primary" disabled={!selected||create.isPending}><Plus size={16}/>{create.isPending?'جارٍ الإصدار…':'إصدار الإيصال'}</button></form></section>
    <div className="toolbar"><SearchBox value={search} onChange={setSearch} placeholder="ابحث برقم الإيصال أو العميل"/><span className="result-count">{filtered.length} إيصال</span></div>
    <QueryState loading={query.isLoading} error={query.isError} retry={()=>query.refetch()} empty={!query.isLoading&&list.length===0}><DataTable headers={['رقم الإيصال','رقم التتبع','العميل','تاريخ الإصدار','الإجمالي','التفاصيل']} empty={!filtered.length}>{filtered.map(r=><tr key={r.id}><td><Link href={`/receipts/${r.id}`} className="tracking-link">{r.receiptNumber}</Link></td><td>{r.trackingNumber||'—'}</td><td>{r.clientName}</td><td>{date(r.issuedAt)}</td><td className="numeric">{money(r.totalAmount)}</td><td><Link href={`/receipts/${r.id}`} className="text-action">عرض الإيصال</Link></td></tr>)}</DataTable></QueryState>
  </div>;
}
function ReceiptDetailPage() {
  const params=useParams<{id:string}>(),id=Number(params.id),query=useGetReceipt(id);
  if(query.isLoading)return <LoadingBlock/>;if(query.isError||!query.data)return <QueryState loading={false} error retry={()=>query.refetch()}/>;
  const r:Receipt=query.data;
  return <div className="page-enter"><div className="back-line"><Link href="/receipts" className="subtle-link"><ArrowLeft size={15}/> العودة إلى الإيصالات</Link></div><PageHeading eyebrow={`إيصال رقم ${r.receiptNumber}`} title="تفاصيل الإيصال" description={`صدر في ${date(r.issuedAt)}`} action={<button className="button button-outline" onClick={()=>window.print()}><FileText size={16}/> طباعة</button>}/><article className="receipt-paper"><div className="receipt-head"><div className="brand-symbol"><Truck size={20}/></div><div><span className="eyebrow">مستند مالي</span><h2>إيصال استلام</h2></div><strong className="receipt-no">{r.receiptNumber}</strong></div><div className="receipt-client"><div><small>العميل</small><strong>{r.clientName}</strong><span>{r.clientEmail||'—'}</span></div><div><small>رقم التتبع</small><strong className="mono">{r.trackingNumber||'—'}</strong><span>{date(r.issuedAt)}</span></div></div><DataTable headers={['الصنف','الكمية','سعر الوحدة','الإجمالي']}>{r.lineItems.map((line,i)=><tr key={`${line.itemId}-${i}`}><td>{line.itemName}</td><td>{line.quantity}</td><td>{money(line.unitPrice)}</td><td className="numeric">{money(line.total)}</td></tr>)}</DataTable><div className="receipt-totals"><InfoLine label="المجموع الفرعي" value={money(r.subtotal)}/><InfoLine label="الضريبة" value={money(r.tax)}/><div className="receipt-grand"><span>الإجمالي المستحق</span><strong>{money(r.totalAmount)}</strong></div></div>{r.notes&&<p className="receipt-note">{r.notes}</p>}</article></div>;
}

function ReportsPage() {
  const [from,setFrom]=useState(''),[to,setTo]=useState(''),[status,setStatus]=useState(''),[notice,setNotice]=useState<Notice>(null);
  const deliveries=useExportDeliveriesExcel({from:from||undefined,to:to||undefined,status:status||undefined},{query:{enabled:false,queryKey:['/api/reports/deliveries-excel',{from,to,status}]}});
  const clients=useExportClientsExcel({query:{enabled:false,queryKey:['/api/reports/clients-excel']}});
  async function download(query:typeof deliveries,name:string){try{const result=await query.refetch();if(!result.data)throw new Error();const blob=result.data instanceof Blob?result.data:new Blob([result.data as unknown as BlobPart],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=name;a.click();URL.revokeObjectURL(url);setNotice({message:'بدأ تنزيل الملف'});}catch{setNotice({message:'تعذر تصدير التقرير. حاول مرة أخرى.',error:true});}}
  return <div className="page-enter"><PageHeading eyebrow="بيانات الأعمال" title="التقارير والتصدير" description="حمّل ملفات Excel للاستخدام في المراجعة والمشاركة."/><NoticeBar notice={notice} close={()=>setNotice(null)}/><div className="report-filters panel"><div><span className="eyebrow">تصفية الشحنات</span><h2>حدد نطاق التقرير</h2></div><div className="filter-fields"><Field label="من تاريخ"><input type="date" value={from} onChange={e=>setFrom(e.target.value)}/></Field><Field label="إلى تاريخ"><input type="date" value={to} onChange={e=>setTo(e.target.value)}/></Field><Field label="حالة الشحنة"><select value={status} onChange={e=>setStatus(e.target.value)}><option value="">كل الحالات</option>{Object.entries(statusNames).map(([v,l])=><option value={v} key={v}>{l}</option>)}</select></Field></div></div><div className="report-list"><ReportRow icon={Truck} title="تقرير الشحنات" detail="ملف Excel يتضمن الشحنات ضمن عوامل التصفية المحددة." button="تصدير الشحنات" busy={deliveries.isFetching} onClick={()=>download(deliveries,'freight-deliveries.xlsx')}/><ReportRow icon={Users} title="تقرير العملاء" detail="قائمة العملاء وبيانات التواصل والعناوين." button="تصدير العملاء" busy={clients.isFetching} onClick={()=>download(clients,'freight-clients.xlsx')}/></div></div>;
}
function ReportRow({icon:Icon,title,detail,button,busy,onClick}:{icon:typeof Truck;title:string;detail:string;button:string;busy:boolean;onClick:()=>void}){return <section className="panel report-row"><div className="report-icon"><Icon size={20}/></div><div className="report-copy"><h2>{title}</h2><p>{detail}</p></div><button className="button button-outline" onClick={onClick} disabled={busy}><Download size={16}/>{busy?'جارٍ تجهيز الملف…':button}</button></section>}

export default App;
