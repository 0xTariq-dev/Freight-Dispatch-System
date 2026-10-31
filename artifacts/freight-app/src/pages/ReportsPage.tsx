import { Children, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import {
  Activity, ArrowDownToLine, CircleAlert, Clock3, Download, FileSpreadsheet,
  FileText, Filter, Package, Save, Trash2, Truck, Users,
} from 'lucide-react';
import {
  Bar, BarChart, CartesianGrid, Line, LineChart, Tooltip, XAxis, YAxis,
} from 'recharts';
import {
  useExportClientsExcel, useExportDeliveriesExcel, useListClients,
  useListDeliveries, useListItems,
} from '@workspace/api-client-react';
import type { DeliveryStatus } from '@workspace/api-client-react';
import { Button } from '@workspace/askolo-design-system/components/reui/ui/button';
import { Input } from '@workspace/askolo-design-system/components/reui/ui/input';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@workspace/askolo-design-system/components/reui/ui/alert-dialog';
import { CardFrame as Frame, CardFramePanel as FramePanel } from '@/components/CardSurfaces';
import {
  ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig,
} from '@/components/reui/ui/chart';
import { getDeliveryStatusName } from '@/lib/delivery-status';
import { formatDate, formatMoney, useLanguage } from '@/i18n';

type Preset = { id: string; name: string; from: string; to: string; status: string };
type StatusKey = DeliveryStatus;
const statuses: StatusKey[] = ['pending', 'in_transit', 'delivered', 'cancelled'];
const statusColors: Record<StatusKey, string> = {
  pending: 'var(--color-warning)',
  in_transit: 'var(--color-info)',
  delivered: 'var(--color-success)',
  cancelled: 'var(--color-destructive)',
};
const presetStorageKey = 'global-express-report-presets';

function copy(ar: string, en: string, locale: 'ar' | 'en') {
  return locale === 'ar' ? ar : en;
}
function safePresets(): Preset[] {
  try {
    const stored = window.localStorage.getItem(presetStorageKey);
    const parsed: unknown = stored ? JSON.parse(stored) : [];
    return Array.isArray(parsed) ? parsed.filter((entry): entry is Preset =>
      entry && typeof entry.id === 'string' && typeof entry.name === 'string'
      && typeof entry.from === 'string' && typeof entry.to === 'string'
      && typeof entry.status === 'string'
      && (!entry.from || /^\d{4}-\d{2}-\d{2}$/.test(entry.from))
      && (!entry.to || /^\d{4}-\d{2}-\d{2}$/.test(entry.to))
      && (!entry.status || statuses.includes(entry.status as StatusKey))) : [];
  } catch {
    return [];
  }
}
function dayStamp(value: string | null | undefined) {
  return value ? value.slice(0, 10) : '';
}
function getTodayStamp() {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
}
function escapeCsv(value: unknown) {
  const text = String(value ?? '');
  const safeText = /^[\u0000-\u0020]*[=+\-@]/.test(text) ? `'${text}` : text;
  return `"${safeText.replaceAll('"', '""')}"`;
}
function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function dateMonth(value: string) {
  return value.slice(0, 7);
}
function getMonthLabel(month: string, locale: 'ar' | 'en') {
  const [year, number] = month.split('-').map(Number);
  return new Intl.DateTimeFormat(locale === 'ar' ? 'ar-EG' : 'en-US', {
    month: 'short',
    year: '2-digit',
  }).format(new Date(year, number - 1, 1));
}
function scheduledEndStamp(value: string) {
  return dayStamp(value);
}
function differenceInDays(earlier: string, later: string) {
  const first = Date.parse(`${earlier}T00:00:00Z`);
  const second = Date.parse(`${later}T00:00:00Z`);
  return Math.max(0, Math.floor((second - first) / 86_400_000));
}
function previousDateRange(from: string, to: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to)) return null;
  const fromTime = Date.parse(`${from}T00:00:00.000Z`);
  const toTime = Date.parse(`${to}T00:00:00.000Z`);
  if (!Number.isFinite(fromTime) || !Number.isFinite(toTime) || toTime < fromTime) return null;
  const dayMs = 86_400_000;
  const duration = Math.floor((toTime - fromTime) / dayMs) + 1;
  const previousEnd = fromTime - dayMs;
  const previousStart = previousEnd - (duration - 1) * dayMs;
  return {
    from: new Date(previousStart).toISOString().slice(0, 10),
    to: new Date(previousEnd).toISOString().slice(0, 10),
  };
}

export default function ReportsPage() {
  const { locale } = useLanguage();
  const deliveriesQuery = useListDeliveries();
  const clientsQuery = useListClients();
  const itemsQuery = useListItems();
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [status, setStatus] = useState('');
  const [presets, setPresets] = useState<Preset[]>(safePresets);
  const [presetName, setPresetName] = useState('');
  const [selectedPreset, setSelectedPreset] = useState('');
  const [presetToDelete, setPresetToDelete] = useState<Preset | null>(null);
  const [notice, setNotice] = useState('');
  const filteredExcel = useExportDeliveriesExcel(
    { from: from || undefined, to: to || undefined, status: status || undefined },
    { query: { enabled: false, queryKey: ['/api/reports/deliveries-excel', { from, to, status }] } },
  );
  const clientsExcel = useExportClientsExcel({
    query: { enabled: false, queryKey: ['/api/reports/clients-excel'] },
  });
  const loading = deliveriesQuery.isLoading || clientsQuery.isLoading || itemsQuery.isLoading;
  const error = deliveriesQuery.isError || clientsQuery.isError || itemsQuery.isError;
  const deliveries = deliveriesQuery.data ?? [];
  const clients = clientsQuery.data ?? [];
  const inventoryItems = itemsQuery.data ?? [];
  const filtered = useMemo(() => deliveries.filter((delivery) => {
    const createdDay = dayStamp(delivery.createdAt);
    if (from && createdDay < from) return false;
    if (to && createdDay > to) return false;
    if (status && delivery.status !== status) return false;
    return true;
  }), [deliveries, from, to, status]);
  const priorRange = useMemo(() => previousDateRange(from, to), [from, to]);
  const previousFiltered = useMemo(() => priorRange
    ? deliveries.filter((delivery) => {
      const createdDay = dayStamp(delivery.createdAt);
      return createdDay >= priorRange.from && createdDay <= priorRange.to
        && (!status || delivery.status === status);
    })
    : null, [deliveries, priorRange, status]);
  const delivered = filtered.filter((delivery) => delivery.status === 'delivered');
  const deliveredValue = delivered.reduce((sum, delivery) => sum + Number(delivery.totalAmount || 0), 0);
  const onTimeCount = delivered.filter((delivery) =>
    Boolean(delivery.deliveredAt)
    && dayStamp(delivery.deliveredAt) <= scheduledEndStamp(delivery.scheduledDate)).length;
  const onTimeRate = delivered.length ? (onTimeCount / delivered.length) * 100 : 0;
  const previousDelivered = previousFiltered?.filter((delivery) => delivery.status === 'delivered') ?? [];
  const previousDeliveredValue = previousDelivered.reduce((sum, delivery) => sum + Number(delivery.totalAmount || 0), 0);
  const previousOnTimeCount = previousDelivered.filter((delivery) =>
    Boolean(delivery.deliveredAt)
    && dayStamp(delivery.deliveredAt) <= scheduledEndStamp(delivery.scheduledDate)).length;
  const previousOnTimeRate = previousDelivered.length
    ? (previousOnTimeCount / previousDelivered.length) * 100
    : 0;
  const today = getTodayStamp();
  const overdue = filtered.filter((delivery) =>
    (delivery.status === 'pending' || delivery.status === 'in_transit')
    && dayStamp(delivery.scheduledDate) < today);
  const previousOverdue = previousFiltered?.filter((delivery) =>
    (delivery.status === 'pending' || delivery.status === 'in_transit')
    && dayStamp(delivery.scheduledDate) < today).length ?? 0;
  const aging = useMemo(() => {
    const buckets = [0, 0, 0];
    overdue.forEach((delivery) => {
      const days = differenceInDays(dayStamp(delivery.scheduledDate), today);
      if (days <= 7) buckets[0] += 1;
      else if (days <= 30) buckets[1] += 1;
      else buckets[2] += 1;
    });
    return buckets;
  }, [overdue, today]);
  const monthly = useMemo(() => {
    const grouped = new Map<string, { month: string; count: number; deliveredValue: number } & Record<StatusKey, number>>();
    filtered.forEach((delivery) => {
      const month = dateMonth(dayStamp(delivery.createdAt));
      if (!month) return;
      const row = grouped.get(month) ?? {
        month, count: 0, deliveredValue: 0, pending: 0, in_transit: 0, delivered: 0, cancelled: 0,
      };
      row.count += 1;
      row[delivery.status] += 1;
      if (delivery.status === 'delivered') row.deliveredValue += Number(delivery.totalAmount || 0);
      grouped.set(month, row);
    });
    return [...grouped.values()].sort((a, b) => a.month.localeCompare(b.month)).map((row) => ({
      ...row,
      value: row.deliveredValue,
      label: getMonthLabel(row.month, locale),
    }));
  }, [filtered, locale]);
  const clientRanking = useMemo(() => {
    const grouped = new Map<number, { id: number; name: string; count: number; value: number }>();
    filtered.forEach((delivery) => {
      const row = grouped.get(delivery.clientId) ?? {
        id: delivery.clientId, name: delivery.clientName || '—', count: 0, value: 0,
      };
      row.count += 1;
      if (delivery.status === 'delivered') row.value += Number(delivery.totalAmount || 0);
      grouped.set(delivery.clientId, row);
    });
    return [...grouped.values()].sort((a, b) => b.count - a.count || b.value - a.value).slice(0, 5);
  }, [filtered]);
  const itemRanking = useMemo(() => {
    const names = new Map(inventoryItems.map((item) => [item.id, item.name]));
    const grouped = new Map<number, { id: number; name: string; quantity: number; value: number }>();
    filtered.forEach((delivery) => delivery.lineItems.forEach((line) => {
      const row = grouped.get(line.itemId) ?? {
        id: line.itemId, name: line.itemName || names.get(line.itemId) || '—', quantity: 0, value: 0,
      };
      row.quantity += Number(line.quantity || 0);
      row.value += Number(line.total || 0);
      grouped.set(line.itemId, row);
    }));
    return [...grouped.values()].sort((a, b) => b.quantity - a.quantity || b.value - a.value).slice(0, 5);
  }, [filtered, inventoryItems]);
  const routes = useMemo(() => {
    const grouped = new Map<string, { origin: string; destination: string; shipments: number; delivered: number; onTime: number }>();
    filtered.forEach((delivery) => {
      const routeKey = JSON.stringify([delivery.originAddress, delivery.destinationAddress]);
      const row = grouped.get(routeKey) ?? {
        origin: delivery.originAddress, destination: delivery.destinationAddress,
        shipments: 0, delivered: 0, onTime: 0,
      };
      row.shipments += 1;
      if (delivery.status === 'delivered') {
        row.delivered += 1;
        if (delivery.deliveredAt && dayStamp(delivery.deliveredAt) <= scheduledEndStamp(delivery.scheduledDate)) row.onTime += 1;
      }
      grouped.set(routeKey, row);
    });
    return [...grouped.values()].sort((a, b) => b.shipments - a.shipments).slice(0, 6);
  }, [filtered]);
  const statusConfig = useMemo(() => ({
    pending: { label: getDeliveryStatusName('pending', locale), color: statusColors.pending },
    in_transit: { label: getDeliveryStatusName('in_transit', locale), color: statusColors.in_transit },
    delivered: { label: getDeliveryStatusName('delivered', locale), color: statusColors.delivered },
    cancelled: { label: getDeliveryStatusName('cancelled', locale), color: statusColors.cancelled },
  }) satisfies ChartConfig, [locale]);
  const trendConfig = useMemo(() => ({
    value: { label: copy('قيمة التسليم', 'Delivered value', locale), color: 'var(--color-chart-1)' },
  }) satisfies ChartConfig, [locale]);
  const formatter = useMemo(() => new Intl.NumberFormat(locale === 'ar' ? 'ar-EG' : 'en-US'), [locale]);
  const money = (value: number) => formatMoney(value, locale);
  const summaryMoney = (value: number) => formatMoney(value, locale, true);
  const statusLabel = (value: string) => value ? getDeliveryStatusName(value as StatusKey, locale) : copy('كل الحالات', 'All statuses', locale);
  const countComparison = (current: number, previous: number, lowerIsBetter = false) => {
    if (!priorRange) return undefined;
    if (previous === 0) {
      return {
        text: current === 0
          ? copy('دون تغيير عن الفترة السابقة', 'No change from previous period', locale)
          : copy('لا توجد فترة مقارنة سابقة', 'No previous-period baseline', locale),
        tone: 'neutral',
      };
    }
    const change = ((current - previous) / Math.abs(previous)) * 100;
    const tone = change === 0 ? 'neutral' : (lowerIsBetter ? change < 0 : change > 0) ? 'positive' : 'negative';
    return {
      text: `${change > 0 ? '+' : ''}${formatter.format(change)}% ${copy('مقارنة بالفترة السابقة', 'vs previous period', locale)}`,
      tone,
    };
  };
  const rateComparison = (current: number, previous: number) => {
    if (!priorRange) return undefined;
    if (previousDelivered.length === 0) {
      return {
        text: current === 0
          ? copy('دون تغيير عن الفترة السابقة', 'No change from previous period', locale)
          : copy('لا توجد فترة مقارنة سابقة', 'No previous-period baseline', locale),
        tone: 'neutral',
      };
    }
    const change = current - previous;
    const tone = change === 0 ? 'neutral' : change > 0 ? 'positive' : 'negative';
    return {
      text: `${change > 0 ? '+' : ''}${formatter.format(change)} ${copy('نقطة مئوية عن الفترة السابقة', 'percentage points vs previous period', locale)}`,
      tone,
    };
  };

  function setPresetData(next: Preset[]) {
    try {
      window.localStorage.setItem(presetStorageKey, JSON.stringify(next));
      setPresets(next);
      return true;
    } catch {
      setNotice(copy('تعذر حفظ عوامل التصفية في هذا المتصفح.', 'Could not save filters in this browser.', locale));
      return false;
    }
  }
  function savePreset() {
    const name = presetName.trim();
    if (!name) {
      setNotice(copy('أدخل اسماً لعوامل التصفية أولاً.', 'Enter a name for this filter first.', locale));
      return;
    }
    const existing = presets.find((preset) => preset.name.toLocaleLowerCase() === name.toLocaleLowerCase());
    const next: Preset = {
      id: existing?.id ?? `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      name, from, to, status,
    };
    const saved = setPresetData(existing ? presets.map((preset) => preset.id === existing.id ? next : preset) : [...presets, next]);
    if (!saved) return;
    setPresetName('');
    setSelectedPreset(next.id);
    setNotice(copy('تم حفظ عوامل التصفية.', 'Filter saved.', locale));
  }
  function applyPreset(id: string) {
    setSelectedPreset(id);
    const preset = presets.find((entry) => entry.id === id);
    if (preset) {
      setFrom(preset.from);
      setTo(preset.to);
      setStatus(preset.status);
    }
  }
  function removePreset() {
    if (!presetToDelete) return;
    const next = presets.filter((preset) => preset.id !== presetToDelete.id);
    if (!setPresetData(next)) return;
    if (selectedPreset === presetToDelete.id) setSelectedPreset('');
    setNotice(copy('تم حذف عوامل التصفية المحفوظة.', 'Saved filter removed.', locale));
    setPresetToDelete(null);
  }
  function exportCsv() {
    const headers = locale === 'ar'
      ? ['رقم التتبع', 'العميل', 'الانطلاق', 'الوجهة', 'الحالة', 'القيمة', 'موعد التسليم', 'تاريخ التسليم', 'تاريخ الإنشاء']
      : ['Tracking number', 'Client', 'Origin', 'Destination', 'Status', 'Amount', 'Scheduled date', 'Delivered at', 'Created at'];
    const rows = filtered.map((delivery) => [
      delivery.trackingNumber, delivery.clientName, delivery.originAddress, delivery.destinationAddress,
      statusLabel(delivery.status), delivery.totalAmount, delivery.scheduledDate, delivery.deliveredAt ?? '', delivery.createdAt,
    ]);
    const content = [headers, ...rows].map((row) => row.map(escapeCsv).join(',')).join('\r\n');
    downloadBlob(new Blob(['\uFEFF', content], { type: 'text/csv;charset=utf-8' }), 'global-express-shipments.csv');
  }
  async function exportExcel() {
    try {
      const result = await filteredExcel.refetch();
      if (!result.data) throw new Error('No export data');
      const blob = result.data instanceof Blob ? result.data : new Blob([result.data as unknown as BlobPart], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      });
      downloadBlob(blob, 'global-express-shipments.xlsx');
      setNotice(copy('بدأ تنزيل ملف الشحنات.', 'Shipment workbook download started.', locale));
    } catch {
      setNotice(copy('تعذر تصدير الشحنات. حاول مرة أخرى.', 'Could not export shipments. Try again.', locale));
    }
  }
  async function exportClients() {
    try {
      const result = await clientsExcel.refetch();
      if (!result.data) throw new Error('No export data');
      const blob = result.data instanceof Blob ? result.data : new Blob([result.data as unknown as BlobPart], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      });
      downloadBlob(blob, 'global-express-clients.xlsx');
      setNotice(copy('بدأ تنزيل ملف العملاء.', 'Client workbook download started.', locale));
    } catch {
      setNotice(copy('تعذر تصدير العملاء. حاول مرة أخرى.', 'Could not export clients. Try again.', locale));
    }
  }

  return (
    <div className="page-enter report-page" dir={locale === 'ar' ? 'rtl' : 'ltr'}>
      <h1 className="sr-only report-print-title">{copy('تقارير العمليات', 'Operations reports', locale)}</h1>
      <div className="report-print-meta">{copy('الفترة', 'Period', locale)}: {from ? formatDate(from, locale) : copy('كل التواريخ', 'All dates', locale)} – {to ? formatDate(to, locale) : copy('حتى الآن', 'through today', locale)} · {copy('الحالة', 'Status', locale)}: {statusLabel(status)}</div>

      <Frame spacing="sm" className="report-filter-frame">
        <FramePanel className="report-filter-panel">
          <div className="report-filter-intro">
            <div className="report-section-icon"><Filter size={18} aria-hidden="true" /></div>
            <div><span className="eyebrow">{copy('تضييق النطاق', 'Refine the view', locale)}</span><h2>{copy('عوامل التصفية', 'Report filters', locale)}</h2></div>
          </div>
          <div className="report-filter-controls">
            <label className="report-control"><span>{copy('من تاريخ الإنشاء', 'Created from', locale)}</span><Input aria-label={copy('من تاريخ الإنشاء', 'Created from', locale)} type="date" value={from} onChange={(event) => setFrom(event.currentTarget.value)} data-testid="input-report-from" /></label>
            <label className="report-control"><span>{copy('إلى تاريخ الإنشاء', 'Created to', locale)}</span><Input aria-label={copy('إلى تاريخ الإنشاء', 'Created to', locale)} type="date" value={to} onChange={(event) => setTo(event.currentTarget.value)} data-testid="input-report-to" /></label>
            <label className="report-control"><span>{copy('حالة الشحنة', 'Shipment status', locale)}</span>
              <select aria-label={copy('حالة الشحنة', 'Shipment status', locale)} value={status} onChange={(event) => setStatus(event.currentTarget.value)} data-testid="select-report-status">
                <option value="">{copy('كل الحالات', 'All statuses', locale)}</option>
                {statuses.map((value) => <option key={value} value={value}>{getDeliveryStatusName(value, locale)}</option>)}
              </select>
            </label>
            <label className="report-control"><span>{copy('عوامل محفوظة', 'Saved filters', locale)}</span>
              <select aria-label={copy('عوامل محفوظة', 'Saved filters', locale)} value={selectedPreset} onChange={(event) => applyPreset(event.currentTarget.value)} data-testid="select-report-preset">
                <option value="">{copy('اختر مجموعة محفوظة', 'Choose a saved filter', locale)}</option>
                {presets.map((preset) => <option key={preset.id} value={preset.id}>{preset.name}</option>)}
              </select>
            </label>
          </div>
          <div className="report-save-controls">
            <Input aria-label={copy('اسم عوامل التصفية', 'Filter name', locale)} maxLength={80} value={presetName} onChange={(event) => setPresetName(event.currentTarget.value)} placeholder={copy('اسم المجموعة', 'Name this filter', locale)} data-testid="input-report-preset-name" />
            <Button type="button" variant="outline" onClick={savePreset} data-testid="button-save-report-preset"><Save size={15} aria-hidden="true" />{copy('حفظ التصفية', 'Save filter', locale)}</Button>
            {selectedPreset && <Button type="button" variant="outline" className="report-delete-preset" onClick={() => setPresetToDelete(presets.find((preset) => preset.id === selectedPreset) ?? null)} data-testid="button-delete-report-preset"><Trash2 size={15} aria-hidden="true" />{copy('حذف المحفوظ', 'Remove saved filter', locale)}</Button>}
          </div>
          <div className="report-filter-foot"><span><Filter size={13} aria-hidden="true" />{copy('تُطبّق العوامل على المؤشرات والرسوم والمعاينة والتصدير.', 'Filters apply to metrics, charts, preview, and exports.', locale)}</span><span className="report-comparison-hint">{priorRange ? copy('تُقارن المؤشرات بفترة سابقة مماثلة.', 'Metrics compare with an equally long previous period.', locale) : copy('حدد تاريخي البداية والنهاية للمقارنة بالفترة السابقة.', 'Set both dates to compare with the previous period.', locale)}</span><strong>{formatter.format(filtered.length)} {copy('شحنة', 'shipments', locale)}</strong></div>
        </FramePanel>
      </Frame>
      {notice && <div role="status" className="report-inline-notice"><span>{notice}</span><button type="button" aria-label={copy('إغلاق التنبيه', 'Dismiss notification', locale)} onClick={() => setNotice('')}>×</button></div>}

      {loading ? <div className="report-state report-loading" aria-label={copy('جارٍ تحميل بيانات التقرير', 'Loading report data', locale)}><i /><i /><i /><i /></div>
        : error ? <div className="report-state report-error" role="alert"><CircleAlert size={23} /><strong>{copy('تعذر تحميل بيانات التقارير', 'Could not load report data', locale)}</strong><span>{copy('تحقق من الاتصال ثم أعد المحاولة.', 'Check your connection, then try again.', locale)}</span><Button variant="outline" onClick={() => { void deliveriesQuery.refetch(); void clientsQuery.refetch(); void itemsQuery.refetch(); }}>{copy('إعادة المحاولة', 'Retry', locale)}</Button></div>
          : filtered.length === 0 ? <>
            <div className="report-state report-empty"><Activity size={24} /><strong>{copy('لا توجد شحنات ضمن هذه التصفية', 'No shipments match these filters', locale)}</strong><span>{copy('عدّل النطاق أو الحالة لعرض أداء الفترة.', 'Adjust the date range or status to see performance for this period.', locale)}</span></div>
            <section className="report-preview-section" aria-labelledby="shipment-preview-heading">
              <div className="report-preview-head"><div><span className="eyebrow">{copy('سجل قابل للتصدير', 'Exportable register', locale)}</span><h2 id="shipment-preview-heading">{copy('معاينة الشحنات', 'Shipment preview', locale)}</h2><p>{copy('لا توجد سجلات مطابقة، لكن خيارات التصدير تبقى متاحة.', 'No matching records; export options remain available.', locale)}</p></div>
                <div className="report-export-actions">
                  <Button type="button" variant="outline" onClick={exportCsv} data-testid="button-export-report-csv"><Download size={15} aria-hidden="true" />CSV</Button>
                  <Button type="button" variant="outline" onClick={() => void exportExcel()} disabled={filteredExcel.isFetching} data-testid="button-export-report-xlsx"><FileSpreadsheet size={15} aria-hidden="true" />XLSX</Button>
                  <Button type="button" variant="outline" onClick={() => window.print()} data-testid="button-export-report-pdf"><FileText size={15} aria-hidden="true" />PDF</Button>
                </div>
              </div>
              <Frame spacing="sm"><FramePanel className="report-preview-panel"><div className="report-chart-empty">{copy('لا توجد سجلات مطابقة للمعاينة.', 'No matching records to preview.', locale)}</div></FramePanel></Frame>
            </section>
          </>
            : <>
              <section className="report-metrics" aria-label={copy('ملخص الفترة', 'Period summary', locale)}>
                <Metric icon={Truck} label={copy('الشحنات', 'Shipments', locale)} value={formatter.format(filtered.length)} detail={copy('كل الحالات ضمن الفترة', 'All statuses in range', locale)} tone="teal" comparison={countComparison(filtered.length, previousFiltered?.length ?? 0)} />
                <Metric icon={ArrowDownToLine} label={copy('قيمة الشحنات المسلّمة', 'Delivered value', locale)} value={summaryMoney(deliveredValue)} detail={copy('للشحنات بحالة تم التسليم فقط', 'Delivered status only', locale)} tone="blue" comparison={countComparison(deliveredValue, previousDeliveredValue)} />
                <Metric icon={Activity} label={copy('التسليم في الموعد', 'On-time rate', locale)} value={`${formatter.format(onTimeRate)}%`} detail={`${formatter.format(onTimeCount)} / ${formatter.format(delivered.length)} ${copy('شحنة مسلّمة', 'delivered shipments', locale)}`} tone="green" comparison={rateComparison(onTimeRate, previousOnTimeRate)} />
                <Metric icon={CircleAlert} label={copy('الشحنات المتأخرة', 'Overdue shipments', locale)} value={formatter.format(overdue.length)} detail={copy('قيد الانتظار أو في الطريق', 'Pending or in transit', locale)} tone="amber" comparison={countComparison(overdue.length, previousOverdue, true)} />
              </section>

              <section className="report-section" aria-labelledby="report-trends-title">
                <div className="report-section-heading"><div><span className="eyebrow">{copy('إيقاع النشاط', 'Activity over time', locale)}</span><h2 id="report-trends-title">{copy('الاتجاهات الشهرية', 'Monthly trends', locale)}</h2></div><span>{copy('التجميع حسب تاريخ إنشاء الشحنة', 'Grouped by shipment creation date', locale)}</span></div>
                <div className="report-chart-grid">
                  <Frame spacing="sm"><FramePanel className="report-chart-panel">
                    <div className="report-chart-title"><div><h3>{copy('حجم الشحنات ومزيج الحالة', 'Shipment volume and status mix', locale)}</h3><p>{copy('عدد جميع الشحنات المصفاة لكل شهر', 'Count of all filtered shipments per month', locale)}</p></div><span className="report-chart-total">{formatter.format(filtered.length)}</span></div>
                    {monthly.length ? <ChartContainer config={statusConfig} className="report-chart" role="img" aria-label={copy('مخطط شهري لحجم الشحنات بحسب الحالة', 'Monthly shipment volume by status chart', locale)}>
                      <BarChart accessibilityLayer data={monthly}><CartesianGrid vertical={false} /><XAxis dataKey="label" tickLine={false} axisLine={false} tickMargin={8} /><YAxis allowDecimals={false} width={34} tickLine={false} axisLine={false} /><ChartTooltip content={<ChartTooltipContent />} isAnimationActive={false} />
                        {statuses.map((key) => <Bar key={key} dataKey={key} stackId="volume" fill={statusColors[key]} radius={key === 'cancelled' ? [3, 3, 0, 0] : 0} isAnimationActive={false} />)}
                      </BarChart>
                    </ChartContainer> : <div className="report-chart-empty">{copy('لا توجد بيانات شهرية.', 'No monthly data.', locale)}</div>}
                    {monthly.length > 0 && <div className="report-status-legend" role="list" aria-label={copy('دليل حالات الشحنات', 'Shipment status legend', locale)}>
                      {statuses.map((key) => <span key={key} role="listitem"><i style={{ backgroundColor: statusColors[key] }} aria-hidden="true" />{getDeliveryStatusName(key, locale)}</span>)}
                    </div>}
                  </FramePanel></Frame>
                  <Frame spacing="sm"><FramePanel className="report-chart-panel">
                    <div className="report-chart-title"><div><h3>{copy('قيمة التسليم حسب الشهر', 'Delivered value by month', locale)}</h3><p>{copy('قيمة الشحنات المسلّمة فقط', 'Delivered shipments only', locale)}</p></div></div>
                    {monthly.length ? <ChartContainer config={trendConfig} className="report-chart" role="img" aria-label={copy('مخطط قيمة التسليم شهرياً', 'Monthly delivered value chart', locale)}>
                       <LineChart accessibilityLayer data={monthly}><CartesianGrid vertical={false} /><XAxis dataKey="label" tickLine={false} axisLine={false} tickMargin={8} /><YAxis width={52} tickLine={false} axisLine={false} tickFormatter={(value) => formatter.format(Number(value))} /><ChartTooltip content={<ChartTooltipContent formatter={(value) => <strong>{money(Number(value))}</strong>} />} isAnimationActive={false} /><Line type="monotone" dataKey="value" stroke="var(--color-value)" strokeWidth={2.5} dot={{ r: 3 }} activeDot={{ r: 5 }} isAnimationActive={false} />
                      </LineChart>
                    </ChartContainer> : <div className="report-chart-empty">{copy('لا توجد بيانات شهرية.', 'No monthly data.', locale)}</div>}
                  </FramePanel></Frame>
                </div>
              </section>

              <section className="report-ranking-grid">
                <RankingPanel icon={Users} title={copy('نشاط العملاء', 'Client activity', locale)} subtitle={copy('الأكثر نشاطاً حسب عدد الشحنات', 'Ranked by shipment activity', locale)} empty={copy('لا توجد بيانات عملاء.', 'No client activity yet.', locale)}>
                  {clientRanking.map((client, index) => <div className="report-ranking-row" key={client.id}><span className="report-rank">{String(index + 1).padStart(2, '0')}</span><div className="report-ranking-name"><strong>{client.name}</strong><span>{formatter.format(client.count)} {copy('شحنة', 'shipments', locale)}</span></div><strong className="report-ranking-value">{money(client.value)}</strong></div>)}
                </RankingPanel>
                <RankingPanel icon={Package} title={copy('الأصناف الأكثر نشاطاً', 'Most active items', locale)} subtitle={copy('ترتيب حسب الكمية في بنود الشحنات المطابقة', 'Ranked by quantity across matching shipment line items', locale)} empty={copy('لا توجد بنود أصناف في هذه الفترة.', 'No shipment line items in this period.', locale)}>
                  {itemRanking.map((item, index) => <div className="report-ranking-row" key={item.id}><span className="report-rank">{String(index + 1).padStart(2, '0')}</span><div className="report-ranking-name"><strong>{item.name}</strong><span>{formatter.format(item.quantity)} {copy('وحدة', 'units', locale)}</span></div><strong className="report-ranking-value">{money(item.value)}</strong></div>)}
                </RankingPanel>
              </section>

              <section className="report-detail-grid">
                <Frame spacing="sm"><FramePanel className="report-detail-panel">
                  <div className="report-detail-heading"><div className="report-section-icon amber"><Clock3 size={18} aria-hidden="true" /></div><div><h2>{copy('تقادم التأخير', 'Overdue aging', locale)}</h2><p>{copy('الشحنات المفتوحة التي تجاوزت موعدها', 'Open shipments past their scheduled date', locale)}</p></div><strong>{formatter.format(overdue.length)}</strong></div>
                  <div className="aging-list">
                    {[copy('1–7 أيام', '1–7 days', locale), copy('8–30 يوماً', '8–30 days', locale), copy('31 يوماً فأكثر', '31+ days', locale)].map((label, index) => <div className="aging-row" key={label}><span>{label}</span><div className="aging-track"><i style={{ width: `${overdue.length ? (aging[index] / overdue.length) * 100 : 0}%` }} /></div><strong>{formatter.format(aging[index])}</strong></div>)}
                  </div>
                </FramePanel></Frame>
                <Frame spacing="sm"><FramePanel className="report-detail-panel">
                  <div className="report-detail-heading"><div className="report-section-icon"><Truck size={18} aria-hidden="true" /></div><div><h2>{copy('أداء المسارات', 'Route performance', locale)}</h2><p>{copy('معدل التسليم والالتزام مع حجم العينة', 'Delivery and on-time rates with sample size', locale)}</p></div></div>
                  {routes.length ? <div className="route-performance-list">{routes.map((route, index) => <div className="route-performance-row" key={`${route.origin}-${route.destination}-${index}`}><div className="route-performance-name"><strong>{route.origin}</strong><span aria-hidden="true">→</span><strong>{route.destination}</strong></div><div className="route-performance-stats"><span>{copy('تم التسليم', 'Delivered', locale)} <b>{route.shipments ? formatter.format((route.delivered / route.shipments) * 100) : 0}%</b></span><span>{copy('في الموعد', 'On time', locale)} <b>{route.delivered ? formatter.format((route.onTime / route.delivered) * 100) : 0}%</b></span><small>{formatter.format(route.shipments)} {copy('عينة', 'sample', locale)}</small></div></div>)}</div> : <div className="report-chart-empty">{copy('لا توجد مسارات في الفترة.', 'No routes in this period.', locale)}</div>}
                </FramePanel></Frame>
              </section>

              <section className="report-preview-section" aria-labelledby="shipment-preview-heading">
                <div className="report-preview-head"><div><span className="eyebrow">{copy('سجل قابل للتصدير', 'Exportable register', locale)}</span><h2 id="shipment-preview-heading">{copy('معاينة الشحنات', 'Shipment preview', locale)}</h2><p>{copy('العرض مرتب من الأحدث إنشاءً؛ التصدير يشمل كل السجلات المطابقة.', 'Newest created shipments first; exports include every matching record.', locale)}</p></div>
                  <div className="report-export-actions">
                    <Button type="button" variant="outline" onClick={exportCsv} data-testid="button-export-report-csv"><Download size={15} aria-hidden="true" />CSV</Button>
                    <Button type="button" variant="outline" onClick={() => void exportExcel()} disabled={filteredExcel.isFetching} data-testid="button-export-report-xlsx"><FileSpreadsheet size={15} aria-hidden="true" />{filteredExcel.isFetching ? copy('جارٍ التجهيز…', 'Preparing…', locale) : 'XLSX'}</Button>
                    <Button type="button" variant="outline" onClick={() => window.print()} data-testid="button-export-report-pdf"><FileText size={15} aria-hidden="true" />PDF</Button>
                  </div>
                </div>
                <Frame spacing="sm"><FramePanel className="report-preview-panel">
                  <div className="report-preview-table-wrap"><table className="report-preview-table"><thead><tr>
                    <th scope="col">{copy('رقم التتبع', 'Tracking', locale)}</th><th scope="col">{copy('العميل', 'Client', locale)}</th><th scope="col">{copy('المسار', 'Route', locale)}</th><th scope="col">{copy('الحالة', 'Status', locale)}</th><th scope="col">{copy('القيمة', 'Amount', locale)}</th><th scope="col">{copy('تاريخ الإنشاء', 'Created', locale)}</th>
                   </tr></thead><tbody>{[...filtered].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map((delivery) => <tr key={delivery.id}>
                    <td className="report-tracking" dir="ltr">{delivery.trackingNumber}</td><td>{delivery.clientName}</td><td><span className="report-route-cell">{delivery.originAddress}<i aria-hidden="true">{locale === 'ar' ? '←' : '→'}</i>{delivery.destinationAddress}</span></td><td><span className={`report-status-chip status-${delivery.status}`}>{getDeliveryStatusName(delivery.status, locale)}</span></td><td className="report-amount">{money(Number(delivery.totalAmount || 0))}</td><td>{formatDate(delivery.createdAt, locale)}</td>
                  </tr>)}</tbody></table></div>
                   <div className="report-preview-foot"><span className="report-screen-only">{copy('معاينة أول 8 سجلات', 'Previewing the first 8 records', locale)}</span><span className="report-print-only">{copy('جميع السجلات المطابقة', 'All matching records', locale)}</span><strong>{formatter.format(filtered.length)} {copy('إجمالي السجلات المطابقة', 'matching records total', locale)}</strong></div>
                </FramePanel></Frame>
              </section>
            </>}

      <section className="report-client-export" aria-label={copy('تصدير سجل العملاء', 'Client directory export', locale)}>
        <div className="report-client-icon"><Users size={18} aria-hidden="true" /></div><div className="report-client-copy"><strong>{copy('سجل العملاء', 'Client directory', locale)}</strong><span>{copy('قائمة العملاء وبيانات التواصل والعناوين.', 'Client list with contact details and addresses.', locale)}</span><small>{formatter.format(clients.length)} {copy('عميل', 'clients', locale)}</small></div>
        <Button type="button" variant="outline" onClick={() => void exportClients()} disabled={clientsExcel.isFetching} data-testid="button-export-clients-xlsx"><FileSpreadsheet size={15} aria-hidden="true" />{clientsExcel.isFetching ? copy('جارٍ التجهيز…', 'Preparing…', locale) : copy('تصدير Excel', 'Export Excel', locale)}</Button>
      </section>
      <AlertDialog open={Boolean(presetToDelete)} onOpenChange={(open) => { if (!open) setPresetToDelete(null); }}>
        <AlertDialogContent size="sm">
          <AlertDialogHeader>
            <AlertDialogTitle>{copy('حذف عوامل التصفية المحفوظة؟', 'Remove this saved filter?', locale)}</AlertDialogTitle>
            <AlertDialogDescription>{presetToDelete ? `${copy('سيتم حذف المجموعة', 'This will remove the saved filter', locale)}: ${presetToDelete.name}` : ''}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel variant="outline" onClick={() => setPresetToDelete(null)}>{copy('إلغاء', 'Cancel', locale)}</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={removePreset}>{copy('حذف', 'Remove', locale)}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function Metric({ icon: Icon, label, value, detail, tone, comparison }: {
  icon: typeof Truck; label: string; value: string; detail: string; tone: string;
  comparison?: { text: string; tone: string };
}) {
  return <Frame spacing="sm" className={`report-metric metric-${tone}`}><FramePanel className="report-metric-panel">
    <div className="report-metric-top"><span>{label}</span><i><Icon size={17} aria-hidden="true" /></i></div>
    <strong>{value}</strong><small>{detail}</small>
    {comparison && <small className={`report-metric-comparison ${comparison.tone}`}>{comparison.text}</small>}
  </FramePanel></Frame>;
}
function RankingPanel({ icon: Icon, title, subtitle, empty, children }: {
  icon: typeof Users; title: string; subtitle: string; empty: string; children: ReactNode;
}) {
  return <Frame spacing="sm"><FramePanel className="report-ranking-panel">
    <div className="report-ranking-heading"><i><Icon size={17} aria-hidden="true" /></i><div><h2>{title}</h2><p>{subtitle}</p></div></div>
    {Children.count(children) ? <div className="report-ranking-list">{children}</div> : <div className="report-chart-empty">{empty}</div>}
  </FramePanel></Frame>;
}
