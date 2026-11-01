import { useEffect, useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Link } from 'wouter';
import { useAuth } from '@workspace/replit-auth-web';
import type { ColumnDef } from '@tanstack/react-table';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Label,
  Pie,
  PieChart,
  XAxis,
} from 'recharts';
import {
  AlertCircle,
  CalendarClock,
  CircleCheck,
  CircleDot,
  Clock3,
  GripVertical,
  ClipboardCheck,
  ReceiptText,
  RefreshCw,
  Truck,
} from 'lucide-react';
import {
  getGetDashboardOperationsQueryKey,
  getGetDashboardPipelineQueryKey,
  getGetDashboardStatsQueryKey,
  getGetDashboardTopClientsQueryKey,
  getGetDeliveryQueryKey,
  getGetDeliveryStatusBreakdownQueryKey,
  getGetRevenueByMonthQueryKey,
  getListExceptionsQueryKey,
  getListDeliveriesQueryKey,
  useGetDashboardExceptions,
  useGetDashboardOperations,
  useGetDashboardPipeline,
  useGetDashboardTopClients,
  useGetDeliveryStatusBreakdown,
  useGetRevenueByMonth,
  useListExceptions,
  useUpdateDeliveryStatus,
} from '@workspace/api-client-react';
import type {
  DashboardOperations,
  DashboardTopClient,
  DashboardException,
  Delivery,
  DeliveryStatus,
  MonthlyRevenue,
} from '@workspace/api-client-react';
import {
  FrameDescription,
  FrameHeader,
  FrameTitle,
} from '@workspace/askolo-design-system/components/reui/frame';
import {
  DataGridColumnHeader,
} from '@workspace/askolo-design-system/components/reui/data-grid/data-grid-column-header';
import type { DataGridFeatures } from '@workspace/askolo-design-system/components/reui/data-grid/data-grid';
import {
  CardFrame as Frame,
  CardFramePanel as FramePanel,
} from '@/components/CardSurfaces';
import { ReUiDataGrid } from '@/components/ReUiDataGrid';
import { getDeliveryStatusName } from '@/lib/delivery-status';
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
import { Badge } from '@workspace/askolo-design-system/components/reui/badge';
import { Button } from '@workspace/askolo-design-system/components/reui/ui/button';
import {
  Kanban,
  KanbanBoard,
  KanbanColumn,
  KanbanColumnContent,
  KanbanItem,
  KanbanItemHandle,
  KanbanOverlay,
  type KanbanCommitMeta,
} from '@/components/reui/kanban';
import {
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from '@/components/reui/ui/chart';
import { formatDate, formatMoney, useLanguage } from '../../i18n';
import { toast } from 'sonner';
import './DashboardWidgets.css';

type Board = Record<string, Delivery[]>;
type MoveConfirmation = {
  delivery: Delivery;
  from: DeliveryStatus;
  to: DeliveryStatus;
  previous: Board;
};

const statuses: DeliveryStatus[] = ['pending', 'in_transit', 'delivered', 'cancelled'];
const statusColor: Record<DeliveryStatus, string> = {
  pending: 'var(--color-warning)',
  in_transit: 'var(--color-info)',
  delivered: 'var(--color-success)',
  cancelled: 'var(--color-destructive)',
};
function text(ar: string, en: string, locale: 'ar' | 'en') {
  return locale === 'ar' ? ar : en;
}

function getToday() {
  const now = new Date();
  const local = new Date(now.getTime() - now.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 10);
}

function groupDeliveries(rows: Delivery[]): Board {
  return statuses.reduce((board, status) => {
    board[status] = rows.filter((delivery) => delivery.status === status);
    return board;
  }, { pending: [], in_transit: [], delivered: [], cancelled: [] } as Board);
}

function PanelHeading({ eyebrow, title, description }: {
  eyebrow: string;
  title: string;
  description?: string;
}) {
  return (
    <FrameHeader className="dw-panel-heading">
      <span className="dw-eyebrow">{eyebrow}</span>
      <FrameTitle>{title}</FrameTitle>
      {description && <FrameDescription>{description}</FrameDescription>}
    </FrameHeader>
  );
}

function LoadingState({ label }: { label: string }) {
  return (
    <div className="dw-skeletons" aria-label={label} role="status">
      <span /><span /><span />
    </div>
  );
}

function QueryFailure({ retry, locale }: { retry: () => void; locale: 'ar' | 'en' }) {
  return (
    <div className="dw-state dw-state-error" role="alert">
      <AlertCircle size={17} aria-hidden="true" />
      <span>{text('تعذر تحميل البيانات.', 'Could not load data.', locale)}</span>
      <Button type="button" variant="outline" size="sm" onClick={retry}>
        <RefreshCw size={14} aria-hidden="true" />
        {text('إعادة المحاولة', 'Try again', locale)}
      </Button>
    </div>
  );
}

function EmptyState({ label }: { label: string }) {
  return <div className="dw-empty">{label}</div>;
}

function ShipmentCard({ delivery, onOpenDelivery }: { delivery: Delivery; onOpenDelivery: (id: number) => void }) {
  const { locale } = useLanguage();
  return (
    <KanbanItem value={String(delivery.id)} className="dw-kanban-item" data-testid={`card-shipment-${delivery.id}`}>
      <KanbanItemHandle className="dw-item-handle">
        <div className="dw-shipment-card">
          <div className="dw-shipment-card-top">
            <button
              type="button"
              className="dw-tracking-button"
              onPointerDown={(event) => event.stopPropagation()}
              onClick={(event) => { event.stopPropagation(); onOpenDelivery(delivery.id); }}
              aria-label={text(`عرض تفاصيل الشحنة ${delivery.trackingNumber}`, `View shipment ${delivery.trackingNumber}`, locale)}
            >
              <span className="dw-tracking">{delivery.trackingNumber}</span>
            </button>
            <GripVertical size={15} aria-hidden="true" />
          </div>
          <strong className="dw-client">{delivery.clientName}</strong>
          <span className="dw-destination" title={delivery.destinationAddress}>{delivery.destinationAddress}</span>
          <div className="dw-card-meta">
            <span>{formatDate(delivery.scheduledDate, locale)}</span>
            <span>{formatMoney(delivery.totalAmount, locale)}</span>
          </div>
        </div>
      </KanbanItemHandle>
    </KanbanItem>
  );
}

function PipelineWidget({ today, onOpenDelivery }: { today: string; onOpenDelivery: (id: number) => void }) {
  const { locale, direction } = useLanguage();
  const numberFormat = useMemo(() => new Intl.NumberFormat(locale === 'ar' ? 'ar-EG' : 'en-US'), [locale]);
  const pipeline = useGetDashboardPipeline();
  const statusTotals = useGetDeliveryStatusBreakdown();
  const updateStatus = useUpdateDeliveryStatus();
  const queryClient = useQueryClient();
  const [board, setBoard] = useState<Board>(() => groupDeliveries(pipeline.data ?? []));
  const [confirmation, setConfirmation] = useState<MoveConfirmation | null>(null);

  useEffect(() => {
    if (pipeline.data) setBoard(groupDeliveries(pipeline.data));
  }, [pipeline.data]);

  const columns = useMemo(() => ({
    pending: { title: getDeliveryStatusName('pending', locale), icon: Clock3 },
    in_transit: { title: getDeliveryStatusName('in_transit', locale), icon: Truck },
    delivered: { title: getDeliveryStatusName('delivered', locale), icon: CircleCheck },
    cancelled: { title: getDeliveryStatusName('cancelled', locale), icon: CircleDot },
  }), [locale]);

  const handleCommit = (_next: Record<string, Delivery[]>, meta: KanbanCommitMeta<Delivery>) => {
    if (meta.kind !== 'item' || meta.activeContainer === meta.overContainer) return;
    const deliveryId = Number(meta.event.active.id);
    const moved = meta.previousValue[meta.activeContainer as DeliveryStatus]?.find((delivery) => delivery.id === deliveryId);
    if (!moved || !statuses.includes(meta.overContainer as DeliveryStatus)) return;
    const snapshot = { ...meta.previousValue };
    setBoard(snapshot);
    setConfirmation({
      delivery: moved,
      from: meta.activeContainer as DeliveryStatus,
      to: meta.overContainer as DeliveryStatus,
      previous: snapshot,
    });
  };

  const cancelMove = () => {
    if (confirmation) setBoard(confirmation.previous);
    setConfirmation(null);
  };

  const confirmMove = async () => {
    if (!confirmation || updateStatus.isPending) return;
    const move = confirmation;
    setBoard((current) => {
      const next = { ...current, [move.from]: current[move.from].filter((item) => item.id !== move.delivery.id) };
      next[move.to] = [...next[move.to], { ...move.delivery, status: move.to }];
      return next;
    });
    try {
      await updateStatus.mutateAsync({ id: move.delivery.id, data: { status: move.to } });
      setConfirmation(null);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: getGetDashboardPipelineQueryKey() }),
        queryClient.invalidateQueries({ queryKey: getGetDashboardOperationsQueryKey({ today }) }),
        queryClient.invalidateQueries({ queryKey: getGetDashboardTopClientsQueryKey() }),
        queryClient.invalidateQueries({ queryKey: getGetDeliveryStatusBreakdownQueryKey() }),
        queryClient.invalidateQueries({ queryKey: getGetDashboardStatsQueryKey() }),
        queryClient.invalidateQueries({ queryKey: getGetRevenueByMonthQueryKey() }),
        queryClient.invalidateQueries({ queryKey: getListDeliveriesQueryKey() }),
        queryClient.invalidateQueries({ queryKey: getGetDeliveryQueryKey(move.delivery.id) }),
      ]);
      toast.success(text('تم تحديث حالة الشحنة.', 'Shipment status updated.', locale));
    } catch (error) {
      setBoard(move.previous);
      setConfirmation(null);
      const apiError = error as { status?: number; data?: unknown };
      const errorData = apiError.data && typeof apiError.data === "object"
        ? apiError.data as Record<string, unknown>
        : null;
      const errorMessage = [
        typeof errorData?.error === "string" ? errorData.error : "",
        typeof errorData?.message === "string" ? errorData.message : "",
        error instanceof Error ? error.message : "",
      ].join(" ");
      const proofRequired = move.to === "delivered" &&
        apiError.status === 409 &&
        /proof of delivery is required/i.test(errorMessage);
      if (proofRequired) {
        toast.error(text(
          'سجّل إثبات التسليم من تفاصيل الشحنة قبل اعتمادها.',
          'Add proof of delivery from the shipment details before marking it delivered.',
          locale,
        ));
        onOpenDelivery(move.delivery.id);
      } else {
        toast.error(text('تعذر تحديث حالة الشحنة.', 'Could not update shipment status.', locale));
      }
    }
  };

  return (
    <Frame spacing="sm" className="dw-panel dw-pipeline">
      <FramePanel>
        <PanelHeading
          eyebrow={text('مسار الشحنات', 'Shipment pipeline', locale)}
          title={text('توزيع العمليات حسب الحالة', 'Operations by status', locale)}
          description={text('تُعرض أحدث 8 شحنات في كل مرحلة. اسحب الشحنة إلى مرحلة أخرى ثم أكّد التغيير.', 'Showing up to 8 recent shipments per stage. Move a shipment to another stage, then confirm the change.', locale)}
        />
        {pipeline.isLoading ? <LoadingState label={text('جارٍ تحميل مسار الشحنات', 'Loading shipment pipeline', locale)} /> :
          pipeline.isError ? <QueryFailure retry={() => void pipeline.refetch()} locale={locale} /> :
            pipeline.data?.length === 0 ? <EmptyState label={text('لا توجد شحنات في مسار العمليات.', 'No shipments in the operations pipeline.', locale)} /> :
              <div className="dw-board-viewport" dir={direction}>
                <Kanban
                  value={board}
                  onValueChange={(value) => setBoard(value)}
                  onValueCommit={handleCommit}
                  restoreOnCancel
                  getItemValue={(delivery) => String(delivery.id)}
                  className="dw-kanban"
                  aria-label={text('لوحة مراحل الشحنات', 'Shipment stages board', locale)}
                >
                  <KanbanBoard className="dw-board-grid">
                    {statuses.map((status) => {
                      const Icon = columns[status].icon;
                      const items = board[status] ?? [];
                      const count = statusTotals.data?.[status] ?? items.length;
                      return (
                        <KanbanColumn key={status} value={status} className={`dw-column dw-column-${status}`}>
                          <div className="dw-column-heading">
                            <span className={`dw-status-mark dw-mark-${status}`}><Icon size={15} aria-hidden="true" /></span>
                            <h3>{columns[status].title}</h3>
                            <Badge variant="outline" size="sm">{numberFormat.format(count)}</Badge>
                          </div>
                            <KanbanColumnContent value={status} className="dw-column-content" aria-label={`${columns[status].title}: ${numberFormat.format(count)}`} tabIndex={0}>
                            {items.map((delivery) => <ShipmentCard key={delivery.id} delivery={delivery} onOpenDelivery={onOpenDelivery} />)}
                            {items.length === 0 && <span className="dw-column-empty">{text('لا توجد شحنات', 'No shipments', locale)}</span>}
                          </KanbanColumnContent>
                        </KanbanColumn>
                      );
                    })}
                  </KanbanBoard>
                  <KanbanOverlay className="dw-kanban-overlay" />
                </Kanban>
              </div>}
      </FramePanel>
      <AlertDialog open={Boolean(confirmation)} onOpenChange={(open) => { if (!open && confirmation) cancelMove(); }}>
        <AlertDialogContent size="sm">
          <AlertDialogHeader>
            <AlertDialogTitle>{text('تأكيد تغيير حالة الشحنة', 'Confirm shipment status change', locale)}</AlertDialogTitle>
            <AlertDialogDescription>
              {confirmation && text(
                `هل تريد نقل الشحنة ${confirmation.delivery.trackingNumber} من «${getDeliveryStatusName(confirmation.from, 'ar')}» إلى «${getDeliveryStatusName(confirmation.to, 'ar')}»؟`,
                `Move shipment ${confirmation.delivery.trackingNumber} from “${getDeliveryStatusName(confirmation.from, 'en')}” to “${getDeliveryStatusName(confirmation.to, 'en')}”?`,
                locale,
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={updateStatus.isPending} onClick={cancelMove}>
              {text('إلغاء', 'Cancel', locale)}
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={updateStatus.isPending}
              onClick={(event) => { event.preventDefault(); void confirmMove(); }}
            >
              {updateStatus.isPending ? text('جارٍ التحديث…', 'Updating…', locale) : text('تأكيد التغيير', 'Confirm change', locale)}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Frame>
  );
}

function RevenueWidget() {
  const { locale } = useLanguage();
  const revenue = useGetRevenueByMonth();
  const rows = useMemo(() => [...(revenue.data ?? [])]
    .sort((a, b) => a.year - b.year || a.month - b.month)
    .map((row) => ({
      ...row,
      chartLabel: new Intl.DateTimeFormat(locale === 'ar' ? 'ar-EG' : 'en-US', { month: 'short' }).format(new Date(row.year, row.month - 1, 1)),
    })), [revenue.data, locale]);
  const maxRangeStart = Math.max(0, rows.length - 6);
  const [rangeStart, setRangeStart] = useState(0);
  useEffect(() => setRangeStart(maxRangeStart), [maxRangeStart]);
  const visibleRows = rows.slice(rangeStart, rangeStart + 6);
  const formatMonthRange = (row: (typeof rows)[number] | undefined) => row
    ? new Intl.DateTimeFormat(locale === 'ar' ? 'ar-EG' : 'en-US', { month: 'short', year: 'numeric' }).format(new Date(row.year, row.month - 1, 1))
    : '';
  const currentMonth = rows.at(-1);
  const previousMonth = rows.at(-2);
  const revenueChange = currentMonth && previousMonth && previousMonth.revenue > 0
    ? ((currentMonth.revenue - previousMonth.revenue) / previousMonth.revenue) * 100
    : null;
  const revenueComparison = revenueChange === null
    ? text('لا تتوفر إيرادات للشهر السابق للمقارنة.', 'No prior-month revenue baseline is available.', locale)
    : `${revenueChange > 0 ? '+' : ''}${new Intl.NumberFormat(locale === 'ar' ? 'ar-EG' : 'en-US', { maximumFractionDigits: 1 }).format(revenueChange)}% ${text('مقارنة بالشهر السابق', 'vs. previous month', locale)}`;
  const config = useMemo(() => ({
    revenue: { label: text('الإيراد', 'Revenue', locale), color: 'var(--color-chart-1)' },
  }) satisfies ChartConfig, [locale]);
  return (
    <Frame spacing="sm" className="dw-panel dw-revenue">
      <FramePanel>
        <PanelHeading
          eyebrow={text('الأداء المالي', 'Financial performance', locale)}
          title={text('الإيرادات الشهرية', 'Monthly revenue', locale)}
          description={text('الإيرادات المنسوبة إلى الشحنات المسلّمة ضمن نافذة من ستة أشهر.', 'Revenue attributed to delivered shipments in a six-month window.', locale)}
        />
        {revenue.isLoading ? <LoadingState label={text('جارٍ تحميل الإيرادات', 'Loading revenue', locale)} /> :
          revenue.isError ? <QueryFailure retry={() => void revenue.refetch()} locale={locale} /> :
            rows.length === 0 || rows.every((row) => row.revenue === 0) ? <EmptyState label={text('لا توجد بيانات إيرادات لهذه الفترة.', 'No revenue data for this period.', locale)} /> :
              <div className="dw-chart-area">
                {currentMonth && (
                  <div className="dw-revenue-summary">
                    <div>
                      <span>{text('إيراد هذا الشهر', 'This month', locale)}</span>
                      <strong>{formatMoney(currentMonth.revenue, locale)}</strong>
                    </div>
                    <p className={revenueChange === null ? 'is-neutral' : revenueChange >= 0 ? 'is-positive' : 'is-negative'}>
                      {revenueComparison}
                    </p>
                  </div>
                )}
                <div className="dw-range-control">
                  <div className="dw-range-labels">
                    <span>{text('الفترة المعروضة', 'Showing', locale)}</span>
                    <strong>{formatMonthRange(visibleRows[0])} – {formatMonthRange(visibleRows.at(-1))}</strong>
                  </div>
                  <label className="dw-range-input-label">
                    <span className="dw-visually-hidden">{text('تغيير فترة الإيرادات، ستة أشهر في كل مرة', 'Change revenue window, six months at a time', locale)}</span>
                    <input
                      type="range"
                      min={0}
                      max={maxRangeStart}
                      step={1}
                      value={Math.min(rangeStart, maxRangeStart)}
                      disabled={maxRangeStart === 0}
                      onChange={(event) => setRangeStart(Number(event.currentTarget.value))}
                      aria-valuetext={`${formatMonthRange(visibleRows[0])} – ${formatMonthRange(visibleRows.at(-1))}`}
                    />
                  </label>
                </div>
                <div className="dw-revenue-scroll" tabIndex={0} role="region" aria-label={text('منطقة تمرير مخطط الإيرادات الشهرية', 'Monthly revenue chart scroll region', locale)}>
                  <ChartContainer config={config} className="dw-revenue-chart" aria-label={text('رسم بياني للإيرادات الشهرية خلال الفترة المحددة', 'Monthly revenue chart for the selected period', locale)} role="img">
                    <BarChart accessibilityLayer data={visibleRows}>
                      <CartesianGrid vertical={false} />
                      <XAxis dataKey="chartLabel" tickLine={false} axisLine={false} tickMargin={8} tickFormatter={(label) => String(label).slice(0, 3)} />
                      <ChartTooltip
                        cursor={false}
                        content={<ChartTooltipContent
                          indicator="dot"
                          labelFormatter={(label, payload) => {
                            const row = payload?.[0]?.payload as (MonthlyRevenue & { chartLabel: string }) | undefined;
                            return row ? `${label} ${row.year}` : String(label);
                          }}
                          formatter={(value) => <strong dir="auto">{formatMoney(Number(value), locale)}</strong>}
                        />}
                      />
                      <Bar dataKey="revenue" fill="var(--color-revenue)" radius={4} />
                    </BarChart>
                  </ChartContainer>
                </div>
              </div>}
      </FramePanel>
    </Frame>
  );
}

function StatusWidget() {
  const { locale } = useLanguage();
  const statusQuery = useGetDeliveryStatusBreakdown();
  const breakdown = statusQuery.data;
  const chartData = useMemo(() => statuses.map((status) => ({
    status,
    count: breakdown?.[status] ?? 0,
    fill: statusColor[status],
  })), [breakdown]);
  const total = chartData.reduce((sum, item) => sum + item.count, 0);
  const config = useMemo(() => ({
    count: { label: text('الشحنات', 'Shipments', locale) },
    pending: { label: getDeliveryStatusName('pending', locale), color: statusColor.pending },
    in_transit: { label: getDeliveryStatusName('in_transit', locale), color: statusColor.in_transit },
    delivered: { label: getDeliveryStatusName('delivered', locale), color: statusColor.delivered },
    cancelled: { label: getDeliveryStatusName('cancelled', locale), color: statusColor.cancelled },
  }) satisfies ChartConfig, [locale]);
  return (
    <Frame spacing="sm" className="dw-panel dw-status-panel">
      <FramePanel>
        <PanelHeading eyebrow={text('حركة الأسطول', 'Fleet activity', locale)} title={text('حالة الشحنات', 'Shipment status', locale)} />
        {statusQuery.isLoading ? <LoadingState label={text('جارٍ تحميل توزيع الحالات', 'Loading status breakdown', locale)} /> :
          statusQuery.isError ? <QueryFailure retry={() => void statusQuery.refetch()} locale={locale} /> :
            total === 0 ? <EmptyState label={text('لا توجد بيانات للحالات بعد.', 'No status data yet.', locale)} /> :
                <div className="dw-status-content">
                <ChartContainer config={config} className="dw-status-chart" role="img" aria-label={text('مخطط دائري لتوزيع الشحنات حسب الحالة', 'Donut chart of shipments by status', locale)}>
                  <PieChart accessibilityLayer>
                    <ChartTooltip content={<ChartTooltipContent nameKey="status" />} />
                    <ChartLegend content={<ChartLegendContent nameKey="status" />} />
                    <Pie data={chartData} dataKey="count" nameKey="status" innerRadius={56} outerRadius={82} cornerRadius={4} paddingAngle={3} stroke="var(--color-background)" strokeWidth={3}>
                      <Label content={({ viewBox }) => {
                        if (viewBox && 'cx' in viewBox && 'cy' in viewBox) {
                          return (
                            <text x={viewBox.cx} y={viewBox.cy} textAnchor="middle" dominantBaseline="middle">
                              <tspan x={viewBox.cx} y={viewBox.cy} className="fill-foreground dw-donut-total">{total.toLocaleString(locale === 'ar' ? 'ar-EG' : 'en-US')}</tspan>
                              <tspan x={viewBox.cx} y={(viewBox.cy ?? 0) + 20} className="fill-muted-foreground dw-donut-label">{text('شحنة', 'shipments', locale)}</tspan>
                            </text>
                          );
                        }
                        return null;
                      }} />
                    </Pie>
                  </PieChart>
                </ChartContainer>
                <ul className="dw-status-legend" aria-label={text('تفاصيل حالة الشحنات', 'Shipment status details', locale)}>
                  {chartData.map((item) => (
                    <li key={item.status}>
                      <span className={`dw-legend-dot dw-mark-${item.status}`} aria-hidden="true" />
                      <span>{getDeliveryStatusName(item.status, locale)}</span>
                      <strong>{item.count.toLocaleString(locale === 'ar' ? 'ar-EG' : 'en-US')}</strong>
                    </li>
                  ))}
                </ul>
                </div>}
      </FramePanel>
    </Frame>
  );
}

function OperationsWidget({
  today,
  onOpenDelivery,
  onOpenReceipt,
  onReviewReturn,
  canReviewReturns,
}: {
  today: string;
  onOpenDelivery: (id: number) => void;
  onOpenReceipt: (id: number) => void;
  onReviewReturn: (deliveryId: number) => void;
  canReviewReturns: boolean;
}) {
  const { locale } = useLanguage();
  const auth = useAuth();
  const canViewExceptionQueue = auth.user?.role === 'admin'
    || Boolean(auth.user?.permissions?.deliveries?.some((action) => action === 'view' || action === 'manage'));
  const exceptions = useGetDashboardExceptions({ today });
  const exceptionQueue = useListExceptions({ today, limit: 1, offset: 0 }, {
    query: { queryKey: getListExceptionsQueryKey({ today, limit: 1, offset: 0 }), refetchInterval: 60_000, enabled: canViewExceptionQueue },
  });
  useEffect(() => {
    const timer = window.setInterval(() => { void exceptions.refetch(); }, 60_000);
    return () => window.clearInterval(timer);
  }, [exceptions.refetch]);
  useEffect(() => {
    if (!canViewExceptionQueue) return;
    const timer = window.setInterval(() => { void exceptionQueue.refetch(); }, 60_000);
    return () => window.clearInterval(timer);
  }, [exceptionQueue.refetch, canViewExceptionQueue]);
  const data = exceptions.data;
  const exceptionSummary = canViewExceptionQueue ? exceptionQueue.data?.summary : undefined;
  const summaries = data ? [
    { key: 'overdue', label: text('شحنات متأخرة', 'Overdue shipments', locale), count: exceptionSummary?.overdueShipments ?? data.counts.overdueShipments, className: 'is-danger', icon: AlertCircle, type: canViewExceptionQueue ? 'overdue_shipment' : undefined },
    { key: 'due', label: text('شحنات مستحقة قريباً', 'Due soon', locale), count: exceptionSummary?.dueSoonShipments ?? data.counts.dueSoonShipments, className: 'is-due', icon: CalendarClock, type: canViewExceptionQueue ? 'due_soon_shipment' : undefined },
    ...(canViewExceptionQueue ? [
      { key: 'stalled', label: text('مراحل متوقفة', 'Stalled milestones', locale), count: exceptionSummary?.stalledMilestones ?? 0, className: 'is-review', icon: Clock3, type: 'stalled_milestone' },
      { key: 'approval', label: text('موافقات مرتجعة متأخرة', 'Overdue return approvals', locale), count: exceptionSummary?.returnApprovalsOverdue ?? 0, className: 'is-review', icon: ClipboardCheck, type: 'return_approval_overdue' },
    ] : []),
    { key: 'returns', label: text('مرتجعات بانتظار الفحص', 'Returns to inspect', locale), count: data.counts.returnsAwaitingInspection, className: 'is-review', icon: ClipboardCheck },
    { key: 'receipts', label: text('إيصالات غير مدفوعة', 'Unpaid receipts', locale), count: data.counts.unpaidReceipts, className: 'is-financial', icon: ReceiptText },
  ] : [];
  const openException = (item: DashboardException) => {
    if (item.entityType === 'receipt') onOpenReceipt(item.entityId);
    else if (item.type === 'return_inspection' && item.relatedDeliveryId) onReviewReturn(item.relatedDeliveryId);
    else if (item.relatedDeliveryId) onOpenDelivery(item.relatedDeliveryId);
    else onOpenDelivery(item.entityId);
  };
  const typeLabel = (type: DashboardException['type']) => ({
    overdue_shipment: text('متأخرة', 'Overdue', locale),
    due_soon_shipment: text('مستحقة قريباً', 'Due soon', locale),
    unpaid_receipt: text('إيصال غير مدفوع', 'Unpaid receipt', locale),
    return_inspection: text('فحص مرتجع', 'Return inspection', locale),
  })[type];
  const actionLabel = (item: DashboardException) => item.type === 'return_inspection'
    ? text(canReviewReturns ? 'مراجعة المرتجع' : 'عرض المرتجع', canReviewReturns ? 'Review return' : 'View return', locale)
    : item.entityType === 'receipt'
      ? text('عرض الإيصال', 'View receipt', locale)
      : text('عرض الشحنة', 'View shipment', locale);
  return (
    <Frame spacing="sm" className="dw-panel dw-operations dw-exception-center">
      <FramePanel>
        <PanelHeading
          eyebrow={text('أولوية العمليات', 'Operations priority', locale)}
          title={text('مركز الاستثناءات', 'Operations exception center', locale)}
          description={text('مهام الشحن والإيصالات والمرتجعات التي تحتاج إلى متابعة.', 'Shipments, receipts, and returns that need attention.', locale)}
        />
        {canViewExceptionQueue && <Link className="dw-exceptions-full-link" href="/exceptions" data-testid="link-all-exceptions">
          {text('فتح قائمة الاستثناءات', 'Open exception queue', locale)}
          <span aria-hidden="true">↗</span>
        </Link>}
        {exceptions.isLoading ? <LoadingState label={text('جارٍ تحميل الاستثناءات', 'Loading operational exceptions', locale)} /> :
          exceptions.isError ? <QueryFailure retry={() => void exceptions.refetch()} locale={locale} /> :
            !data ? <EmptyState label={text('لا توجد بيانات متابعة.', 'No operational data.', locale)} /> :
              <>
                <div className="dw-exception-summary" aria-label={text('ملخص الاستثناءات', 'Exception summary', locale)}>
                  {summaries.map(({ key, label, count, className, icon: Icon, type }) => (
                    type && canViewExceptionQueue ? <Link key={key} href={`/exceptions?type=${type}`} className={`dw-exception-count dw-exception-count-link ${className}`} data-testid={`link-exception-count-${type}`}>
                      <Icon size={15} aria-hidden="true" />
                      <span>{label}</span>
                      <strong>{count.toLocaleString(locale === 'ar' ? 'ar-EG' : 'en-US')}</strong>
                    </Link> : <div key={key} className={`dw-exception-count ${className}`} data-testid={`count-legacy-${key}`}>
                      <Icon size={15} aria-hidden="true" />
                      <span>{label}</span>
                      <strong>{count.toLocaleString(locale === 'ar' ? 'ar-EG' : 'en-US')}</strong>
                    </div>
                  ))}
                </div>
                {data.counts.total === 0 ? <EmptyState label={text('لا توجد مهام تشغيلية تحتاج إلى متابعة.', 'No operational exceptions need attention.', locale)} /> :
                  <ul className="dw-exception-list" aria-label={text('الاستثناءات التشغيلية', 'Operational exceptions', locale)}>
                    {data.items.map((item) => {
                      const urgent = item.type === 'overdue_shipment' || item.type === 'return_inspection';
                      return (
                        <li key={item.id} className={`dw-exception-item ${urgent ? 'is-urgent' : ''}`}>
                          <div className="dw-exception-copy">
                            <div className="dw-exception-title">
                              <Badge variant={urgent ? 'destructive' : item.type === 'due_soon_shipment' ? 'warning' : 'info'} size="sm">
                                {typeLabel(item.type)}
                              </Badge>
                              <strong dir="auto">{item.entityLabel}</strong>
                            </div>
                            <small dir="auto">{item.description}</small>
                          </div>
                          <div className="dw-exception-meta">
                            {item.dueDate && <small>{formatDate(item.dueDate, locale)}</small>}
                            {item.amount !== null && <strong className="numeric">{formatMoney(item.amount, locale)}</strong>}
                            <Button type="button" size="sm" variant="outline" onClick={() => openException(item)}>
                              {actionLabel(item)}
                            </Button>
                          </div>
                        </li>
                      );
                    })}
                  </ul>}
              </>}
      </FramePanel>
    </Frame>
  );
}

function PerformanceWidget({ today }: { today: string }) {
  const { locale } = useLanguage();
  const query = useGetDashboardOperations({ today });
  const metrics: DashboardOperations | undefined = query.data;
  const qualityConfig = useMemo(() => ({
    onTime: { label: text('في الموعد', 'On time', locale), color: 'var(--color-success)' },
    late: { label: text('متأخرة', 'Late', locale), color: 'var(--color-destructive)' },
  }) satisfies ChartConfig, [locale]);
  const qualityData = useMemo(() => [
    { type: 'onTime', count: metrics?.onTimeLast30Days ?? 0, fill: 'var(--color-success)' },
    { type: 'late', count: metrics?.lateLast30Days ?? 0, fill: 'var(--color-destructive)' },
  ], [metrics?.onTimeLast30Days, metrics?.lateLast30Days]);
  return (
    <Frame spacing="sm" className="dw-panel dw-performance">
      <FramePanel>
        <PanelHeading
          eyebrow={text('جودة الخدمة', 'Service quality', locale)}
          title={text('الالتزام بموعد التسليم', 'On-time delivery', locale)}
          description={text('نتائج الشحنات المكتملة خلال آخر 30 يوماً.', 'Completed shipments in the last 30 days.', locale)}
        />
        {query.isLoading ? <LoadingState label={text('جارٍ تحميل أداء التسليم', 'Loading delivery performance', locale)} /> :
          query.isError ? <QueryFailure retry={() => void query.refetch()} locale={locale} /> :
            !metrics ? <EmptyState label={text('لا توجد بيانات أداء.', 'No performance data.', locale)} /> :
              <div className="dw-performance-content">
                <div className="dw-performance-visual">
                  <div className="dw-rate">
                    <strong>{new Intl.NumberFormat(locale === 'ar' ? 'ar-EG' : 'en-US', { maximumFractionDigits: 1 }).format(metrics.onTimeRate)}%</strong>
                    <span>{text('تسليم في الموعد', 'Delivered on time', locale)}</span>
                  </div>
                  {metrics.completedLast30Days > 0 && (
                    <ChartContainer
                      config={qualityConfig}
                      className="dw-quality-chart"
                      role="img"
                      aria-label={text('مخطط دائري للشحنات المكتملة في الموعد والمتأخرة خلال آخر 30 يوماً', 'Pie chart of on-time and late completed shipments in the last 30 days', locale)}
                    >
                      <PieChart accessibilityLayer>
                        <ChartTooltip content={<ChartTooltipContent nameKey="type" />} />
                        <Pie data={qualityData} dataKey="count" nameKey="type" outerRadius="70%" paddingAngle={3} stroke="var(--color-background)" strokeWidth={3} />
                      </PieChart>
                    </ChartContainer>
                  )}
                </div>
                <div className="dw-performance-stats">
                  <div><span>{text('مكتملة', 'Completed', locale)}</span><strong>{metrics.completedLast30Days}</strong></div>
                  <div><span>{text('في الموعد', 'On time', locale)}</span><strong>{metrics.onTimeLast30Days}</strong></div>
                  <div><span>{text('متأخرة', 'Late', locale)}</span><strong>{metrics.lateLast30Days}</strong></div>
                </div>
              </div>}
      </FramePanel>
    </Frame>
  );
}

function TopClientsWidget() {
  const { locale } = useLanguage();
  const query = useGetDashboardTopClients();
  const clients: DashboardTopClient[] = query.data ?? [];
  const ranked = useMemo(() => [...clients].sort((a, b) => b.deliveredRevenue - a.deliveredRevenue), [clients]);
  const columns = useMemo<ColumnDef<DataGridFeatures, DashboardTopClient>[]>(() => [
    {
      accessorKey: 'clientName',
      header: ({ column }) => <DataGridColumnHeader column={column} title={text('العميل', 'Client', locale)} />,
      cell: ({ row }) => (
        <div className="dw-client-name-cell">
          <span className="dw-rank" aria-hidden="true">{String(row.index + 1).padStart(2, '0')}</span>
          <strong>{row.original.clientName}</strong>
        </div>
      ),
    },
    {
      accessorKey: 'deliveredRevenue',
      header: ({ column }) => <DataGridColumnHeader column={column} title={text('الإيرادات المسلّمة', 'Delivered revenue', locale)} />,
      cell: ({ row }) => <span className="numeric">{formatMoney(row.original.deliveredRevenue, locale)}</span>,
    },
    {
      accessorKey: 'shipmentCount',
      header: ({ column }) => <DataGridColumnHeader column={column} title={text('الشحنات', 'Shipments', locale)} />,
      cell: ({ row }) => <span className="numeric">{row.original.shipmentCount.toLocaleString(locale === 'ar' ? 'ar-EG' : 'en-US')}</span>,
    },
    {
      accessorKey: 'activeDeliveries',
      header: ({ column }) => <DataGridColumnHeader column={column} title={text('نشطة', 'Active', locale)} />,
      cell: ({ row }) => <span className="numeric">{row.original.activeDeliveries.toLocaleString(locale === 'ar' ? 'ar-EG' : 'en-US')}</span>,
    },
  ], [locale]);

  return (
    <Frame spacing="sm" className="dw-panel dw-clients">
      <FramePanel>
        <PanelHeading
          eyebrow={text('العلاقات التجارية', 'Business relationships', locale)}
          title={text('أفضل العملاء', 'Top clients', locale)}
          description={text('مرتّبون حسب إيرادات الشحنات المسلّمة.', 'Ranked by delivered shipment revenue.', locale)}
        />
        {query.isLoading ? <LoadingState label={text('جارٍ تحميل ترتيب العملاء', 'Loading client ranking', locale)} /> :
          query.isError ? <QueryFailure retry={() => void query.refetch()} locale={locale} /> :
            ranked.length === 0 ? <EmptyState label={text('لا توجد بيانات عملاء لهذه الفترة.', 'No client ranking data available.', locale)} /> :
              <ReUiDataGrid
                title=""
                data={ranked}
                columns={columns}
                wrapFrame={false}
                className="dw-top-client-grid"
                getRowActions={(client) => ({ href: `/clients/${client.clientId}` })}
              />}
      </FramePanel>
    </Frame>
  );
}

export function DashboardWidgets({ onOpenDelivery, onOpenReceipt, onReviewReturn, canReviewReturns }: {
  onOpenDelivery: (id: number) => void;
  onOpenReceipt: (id: number) => void;
  onReviewReturn: (deliveryId: number) => void;
  canReviewReturns: boolean;
}) {
  const { locale, direction } = useLanguage();
  const today = useMemo(getToday, []);
  return (
    <section className="dashboard-widgets" dir={direction} lang={locale} aria-label={text('لوحة مؤشرات العمليات', 'Operations dashboard widgets', locale)}>
      <div className="dw-primary-grid">
        <PipelineWidget today={today} onOpenDelivery={onOpenDelivery} />
      </div>
      <div className="dw-insight-grid">
        <RevenueWidget />
        <StatusWidget />
      </div>
      <div className="dw-operations-grid">
        <OperationsWidget today={today} onOpenDelivery={onOpenDelivery} onOpenReceipt={onOpenReceipt} onReviewReturn={onReviewReturn} canReviewReturns={canReviewReturns} />
        <PerformanceWidget today={today} />
      </div>
      <div className="dw-clients-grid">
        <TopClientsWidget />
      </div>
    </section>
  );
}

export default DashboardWidgets;
