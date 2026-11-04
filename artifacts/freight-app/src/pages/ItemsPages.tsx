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
  getGetDashboardStatsQueryKey, getGetDeliveryQueryKey, getGetItemQueryKey, getListClientsQueryKey,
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
const { money, date, usePageBreadcrumbs, PageHeading, NoticeToast, ConfirmDeleteDialog, LoadingBlock, MissingRecordState, isRecordNotFound, retryRecordLookup, QueryState, SearchBox, Modal, Field, StatCard, InfoLine } = AppShared;

type ItemForm={name:string;code:string;description:string;category:string;unitPrice:string;unit:string;weight:string;dimensions:string};
const emptyItem:ItemForm={name:'',code:'',description:'',category:'',unitPrice:'',unit:'قطعة',weight:'',dimensions:''};
const emptyItemForLocale=(locale:'ar'|'en'):ItemForm=>({...emptyItem,unit:locale==='en'?'piece':'قطعة'});
export function ItemsPage() {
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

export function ItemDetailPage() {
  const params=useParams<{id:string}>(), id=Number(params.id);
  if(!Number.isSafeInteger(id)||id<1)return <NotFound/>;
  return <ItemDetailRecord itemId={id}/>;
}
function ItemDetailRecord({itemId}:{itemId:number}) {
  const { locale } = useLanguage();
  const query=useGetItem(itemId,{query:{queryKey:getGetItemQueryKey(itemId),retry:retryRecordLookup}});
  const deliveryQuery=useListDeliveries();
  usePageBreadcrumbs(query.data ? [{ label: query.data.name }] : null);
  if(query.isError&&isRecordNotFound(query.error))return <MissingRecordState backHref="/items" backLabel={locale==='ar'?'العودة إلى المخزون':'Back to inventory'}/>;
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

