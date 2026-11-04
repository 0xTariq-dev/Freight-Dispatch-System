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
  getGetDashboardStatsQueryKey, getGetDeliveryQueryKey, getGetReceiptQueryKey, getListClientsQueryKey,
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
const { money, date, usePageBreadcrumbs, PageHeading, NoticeToast, LoadingBlock, MissingRecordState, isRecordNotFound, retryRecordLookup, QueryState, ReceiptStatusPill, ConfirmFinancialActionDialog, LineItemsGrid, SearchBox, Modal, ClientPopover, ReturnConditionPill, ReturnConditionReviewDialog, InfoLine } = AppShared;
const ReceiptIssueDialog = lazy(() => import('@/components/receipts/ReceiptIssueDialog').then(({ ReceiptIssueDialog }) => ({ default: ReceiptIssueDialog })));
const ReceiptStatusBoard = lazy(() => import('@/components/receipts/ReceiptStatusBoard').then(({ ReceiptStatusBoard }) => ({ default: ReceiptStatusBoard })));

export function ReceiptsPage() {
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
export function ReceiptDetailPage() {
  const { locale, direction } = useLanguage();
  const auth=useAuth();
  const params=useParams<{id:string}>(),id=Number(params.id),query=useGetReceipt(id,{query:{queryKey:getGetReceiptQueryKey(id),retry:retryRecordLookup}}),returnQuery=useListReceiptReturns(id),deliveriesQuery=useListDeliveries(),qc=useQueryClient();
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
  if(query.isError&&isRecordNotFound(query.error))return <MissingRecordState backHref="/receipts" backLabel={locale==='ar'?'العودة إلى الإيصالات':'Back to receipts'}/>;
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

