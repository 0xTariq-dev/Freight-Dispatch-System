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
import * as AppShared from '@/App';
import type { DataGridFeatures, ClientRecord, Notice, LineItemRow } from '@/App';
const { money, date, getStatusNames, getStatusFromLabel, usePageBreadcrumbs, PageHeading, NoticeToast, LoadingBlock, MissingRecordState, isRecordNotFound, retryRecordLookup, QueryState, StatusPill, ConfirmFinancialActionDialog, LineItemsGrid, SearchBox, Modal, ShipmentDetailsDialog, Field, SelectField, ClientPopover, LineItemDetailDialog, InfoLine } = AppShared;

type DeliveryForm={clientId:string;originAddress:string;destinationAddress:string;scheduledDate:string;notes:string;itemId:string;quantity:string;issueReceipt:boolean};
const emptyDelivery:DeliveryForm={clientId:'',originAddress:'',destinationAddress:'',scheduledDate:new Date().toISOString().slice(0,10),notes:'',itemId:'',quantity:'1',issueReceipt:false};
export function DeliveriesPage() {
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
  const hasAssignmentChanges = driverUserId !== (delivery.assignedDriverId ?? null);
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
      await Promise.allSettled([
        qc.invalidateQueries({ queryKey: getGetDeliveryQueryKey(delivery.id) }),
        qc.invalidateQueries({ queryKey: getListDeliveriesQueryKey() }),
      ]);
      const refreshedDelivery = qc.getQueryData<Delivery>(getGetDeliveryQueryKey(delivery.id));
      if (refreshedDelivery?.assignedDriverId === driverUserId) {
        setNotice({ message: locale === 'ar' ? 'تم حفظ التعيين والتحقق منه بعد تحديث البيانات.' : 'Assignment was saved and confirmed after refreshing.' });
      } else {
        setNotice({ message: locale === 'ar' ? 'تعذر تأكيد حفظ التعيين. حدّث الصفحة قبل إعادة المحاولة.' : 'Could not confirm the assignment. Refresh before retrying.', error: true });
      }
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
      <Button type="button" onClick={() => void saveAssignment()} disabled={!hasAssignmentChanges || assign.isPending || drivers.isLoading || drivers.isError || delivery.status === 'delivered' || delivery.status === 'cancelled'}>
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

export function DeliveryDetailPage() {
  const { locale } = useLanguage();
  const auth=useAuth();
  const statusNames = getStatusNames(locale);
   const params=useParams<{id:string}>(), id=Number(params.id), query=useGetDelivery(id,{query:{queryKey:getGetDeliveryQueryKey(id),retry:retryRecordLookup}}),existingReceipts=useListReceipts({deliveryId:id}),returnQuery=useListDeliveryReturns(id),qc=useQueryClient();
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
  if(query.isError&&isRecordNotFound(query.error))return <MissingRecordState backHref="/deliveries" backLabel={locale==='ar'?'العودة إلى الشحنات':'Back to shipments'}/>;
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
