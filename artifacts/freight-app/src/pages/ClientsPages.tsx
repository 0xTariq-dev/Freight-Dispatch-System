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
  getGetClientQueryKey, getGetDashboardStatsQueryKey, getGetDeliveryQueryKey, getListClientsQueryKey,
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
import * as AppShared from '@/App';
import type { DataGridFeatures, ClientRecord, Notice, LineItemRow } from '@/App';
const { money, date, usePageBreadcrumbs, PageHeading, NoticeToast, ConfirmDeleteDialog, LoadingBlock, MissingRecordState, isRecordNotFound, retryRecordLookup, QueryState, StatusPill, LineItemsGrid, SearchBox, Modal, ShipmentDetailsDialog, Field, StatCard, ClientPopover, InfoLine } = AppShared;

type ClientForm={name:string;email:string;phone:string;address:string;company:string;notes:string};
const emptyClient:ClientForm={name:'',email:'',phone:'',address:'',company:'',notes:''};
export function ClientsPage() {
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

export function ClientDetailPage() {
  const params=useParams<{id:string}>(), id=Number(params.id);
  if(!Number.isSafeInteger(id)||id<1)return <NotFound/>;
  return <ClientDetailRecord clientId={id}/>;
}
function ClientDetailRecord({clientId}:{clientId:number}) {
  const { locale } = useLanguage();
  const query=useGetClient(clientId,{query:{queryKey:getGetClientQueryKey(clientId),retry:retryRecordLookup}});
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
  if(query.isError&&isRecordNotFound(query.error))return <MissingRecordState backHref="/clients" backLabel={locale==='ar'?'العودة إلى العملاء':'Back to clients'}/>;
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


