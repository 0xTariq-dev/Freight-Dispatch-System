import { useEffect, useMemo, useState } from 'react';
import { Link } from 'wouter';
import { ArrowLeft, ArrowRight, Search } from 'lucide-react';
import {
  useListAuditEvents,
} from '@workspace/api-client-react';
import type {
  AuditEvent,
  AuditEventAction as AuditAction,
  AuditEventEntityType as AuditEntityType,
} from '@workspace/api-client-react';
import { useAuth } from '@workspace/replit-auth-web';
import { Badge } from '@workspace/askolo-design-system/components/reui/badge';
import { Button } from '@workspace/askolo-design-system/components/reui/ui/button';
import { Input } from '@workspace/askolo-design-system/components/reui/ui/input';
import {
  CardFrame as Frame,
  CardFramePanel as FramePanel,
} from '@/components/CardSurfaces';
import { formatMoney, useLanguage } from '@/i18n';
import { getDeliveryStatusName } from '@/lib/delivery-status';
import './AuditHistoryPage.css';

const pageSize = 25;

function text(ar: string, en: string, locale: 'ar' | 'en') {
  return locale === 'ar' ? ar : en;
}

function eventLabel(action: AuditAction, locale: 'ar' | 'en') {
  const labels: Record<AuditAction, [string, string]> = {
    'shipment.created': ['إنشاء شحنة', 'Shipment created'],
    'shipment.updated': ['تعديل تفاصيل الشحنة', 'Shipment details updated'],
    'shipment.status_changed': ['تغيير حالة الشحنة', 'Shipment status changed'],
    'shipment.cancelled': ['إلغاء الشحنة', 'Shipment cancelled'],
    'return.recorded': ['تسجيل مرتجع', 'Return recorded'],
    'return.condition_reviewed': ['مراجعة حالة المرتجع', 'Return condition reviewed'],
    'receipt.issued': ['إصدار إيصال', 'Receipt issued'],
    'receipt.paid': ['تسجيل سداد الإيصال', 'Receipt marked paid'],
    'receipt.refunded': ['تسجيل استرداد', 'Refund recorded'],
    'exception.acknowledged': ['الإقرار باستثناء تشغيلي', 'Operational exception acknowledged'],
    'exception.sla_rules_updated': ['تحديث حدود اتفاقية الخدمة', 'Exception SLA thresholds updated'],
  };
  return labels[action][locale === 'ar' ? 0 : 1];
}

function deliveryStatusLabel(value: unknown, locale: 'ar' | 'en') {
  if (value === 'pending' || value === 'in_transit' || value === 'delivered' || value === 'cancelled') {
    return getDeliveryStatusName(value, locale);
  }
  return String(value ?? '—');
}

function receiptStatusLabel(value: unknown, locale: 'ar' | 'en') {
  const labels: Record<string, [string, string]> = {
    issued: ['صادر', 'Issued'],
    paid: ['مدفوع', 'Paid'],
    refund_partial: ['استرداد جزئي', 'Partially refunded'],
    refund_full: ['استرداد كامل', 'Fully refunded'],
  };
  const label = labels[String(value ?? '')];
  return label ? label[locale === 'ar' ? 0 : 1] : String(value ?? '—');
}

function conditionLabel(value: unknown, locale: 'ar' | 'en') {
  const labels: Record<string, [string, string]> = {
    pending_inspection: ['بانتظار الفحص', 'Awaiting inspection'],
    approved: ['معتمد', 'Approved'],
    rejected: ['مرفوض', 'Rejected'],
  };
  const label = labels[String(value ?? '')];
  return label ? label[locale === 'ar' ? 0 : 1] : String(value ?? '—');
}

function detailSummary(event: AuditEvent, locale: 'ar' | 'en') {
  const details = event.details;
  const amount = typeof details.amount === 'number' ? formatMoney(details.amount, locale) : null;
  if (event.action === 'shipment.status_changed' || event.action === 'shipment.cancelled') {
    return `${deliveryStatusLabel(details.fromStatus, locale)} → ${deliveryStatusLabel(details.toStatus, locale)}`;
  }
  if (event.action === 'shipment.updated') {
    const fields = Array.isArray(details.changedFields) ? details.changedFields : [];
    const fieldNames: Record<string, [string, string]> = {
      clientId: ['العميل', 'Client'],
      originAddress: ['عنوان الإرسال', 'Origin'],
      destinationAddress: ['عنوان الوجهة', 'Destination'],
      scheduledDate: ['موعد التسليم', 'Scheduled date'],
      notes: ['ملاحظات', 'Notes'],
      lineItems: ['الأصناف', 'Items'],
    };
    const changed = fields.map((field) => {
      const label = fieldNames[String(field)];
      return label ? label[locale === 'ar' ? 0 : 1] : String(field);
    }).join(locale === 'ar' ? '، ' : ', ');
    const before = typeof details.previousAmount === 'number' ? formatMoney(details.previousAmount, locale) : null;
    const after = typeof details.amount === 'number' ? formatMoney(details.amount, locale) : null;
    return before !== null && after !== null && before !== after
      ? `${changed} · ${before} → ${after}`
      : changed;
  }
  if (event.action === 'return.recorded') {
    const quantity = typeof details.quantity === 'number' ? details.quantity : null;
    return [
      quantity === null ? null : `${text('الكمية', 'Quantity', locale)}: ${quantity}`,
      amount ? `${text('القيمة', 'Value', locale)}: ${amount}` : null,
      conditionLabel(details.conditionStatus, locale),
    ].filter(Boolean).join(' · ');
  }
  if (event.action === 'return.condition_reviewed') {
    return `${conditionLabel(details.fromCondition, locale)} → ${conditionLabel(details.toCondition, locale)}`;
  }
  if (event.action === 'receipt.issued') {
    const count = typeof details.shipmentCount === 'number' ? details.shipmentCount : 1;
    const mode = details.mode === 'combined'
      ? text('إيصال مجمع', 'Combined receipt', locale)
      : text('إيصال فردي', 'Individual receipt', locale);
    return `${mode} · ${count} ${text('شحنة', 'shipment(s)', locale)}${amount ? ` · ${amount}` : ''}`;
  }
  if (event.action === 'receipt.paid') {
    return `${receiptStatusLabel(details.fromStatus, locale)} → ${receiptStatusLabel(details.toStatus, locale)}${amount ? ` · ${amount}` : ''}`;
  }
  if (event.action === 'receipt.refunded') {
    return `${receiptStatusLabel(details.receiptStatus, locale)}${amount ? ` · ${text('المبلغ', 'Amount', locale)}: ${amount}` : ''}`;
  }
  return amount ?? '';
}

function entityHref(event: AuditEvent) {
  if (event.entityType === 'shipment') return `/deliveries/${event.entityId}`;
  if (event.entityType === 'receipt') return `/receipts/${event.entityId}`;
  if (event.entityType === 'exception' && event.relatedEntityType === 'shipment' && event.relatedEntityId) {
    return `/deliveries/${event.relatedEntityId}`;
  }
  if (event.entityType === 'exception' && event.entityId > 0) return `/deliveries/${event.entityId}`;
  if (event.relatedEntityType === 'shipment' && event.relatedEntityId) {
    return `/deliveries/${event.relatedEntityId}`;
  }
  return null;
}

function entityTypeLabel(type: AuditEntityType, locale: 'ar' | 'en') {
  const labels: Record<AuditEntityType, [string, string]> = {
    shipment: ['شحنة', 'Shipment'],
    receipt: ['إيصال', 'Receipt'],
    return: ['مرتجع', 'Return'],
    exception: ['استثناء', 'Exception'],
  };
  return labels[type][locale === 'ar' ? 0 : 1];
}

export default function AuditHistoryPage() {
  const auth = useAuth();
  const { locale, direction } = useLanguage();
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [action, setAction] = useState<AuditAction | ''>('');
  const [entityType, setEntityType] = useState<AuditEntityType | ''>('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [page, setPage] = useState(1);

  const invalidDateRange = Boolean(from && to && from > to);
  const queryParams = useMemo(() => ({
    search: search || undefined,
    action: action || undefined,
    entityType: entityType || undefined,
    from: invalidDateRange ? undefined : from || undefined,
    to: invalidDateRange ? undefined : to || undefined,
    page,
    pageSize,
  }), [action, entityType, from, invalidDateRange, page, search, to]);
  const query = useListAuditEvents(queryParams);
  useEffect(() => {
    if (auth.user?.role !== 'admin' || invalidDateRange) return;
    const timer = window.setInterval(() => { void query.refetch(); }, 30_000);
    return () => window.clearInterval(timer);
  }, [auth.user?.role, invalidDateRange, query.refetch]);
  const result = query.data;
  const number = (value: number) => new Intl.NumberFormat(locale === 'ar' ? 'ar-EG' : 'en-US').format(value);
  const time = (value: string) => new Intl.DateTimeFormat(locale === 'ar' ? 'ar-EG' : 'en-US', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(value));
  const pageCount = Math.max(1, result?.totalPages ?? 1);

  return (
    <div className="page-enter audit-history-page" dir={direction} lang={locale}>
      <header className="audit-heading">
        <div>
          <span className="audit-eyebrow">{text('الشفافية التشغيلية', 'Operational transparency', locale)}</span>
          <h1>{text('سجل التدقيق', 'Audit history', locale)}</h1>
          <p>{text('سجل للأنشطة المهمة في الشحن والإيصالات والمرتجعات.', 'A record of important shipment, receipt, and return activity.', locale)}</p>
        </div>
      </header>

      <Frame className="audit-filter-frame" spacing="sm">
        <FramePanel className="audit-filter-panel">
          <div className="audit-filters">
            <label className="audit-search-field" htmlFor="audit-search">
              <span>{text('بحث', 'Search', locale)}</span>
              <span className="audit-search-control">
                <Search size={16} aria-hidden="true" />
                <Input
                  id="audit-search"
                  value={searchInput}
                  onChange={(event) => {
                    const value = event.currentTarget.value.slice(0, 120);
                    setSearchInput(value);
                    setSearch(value.trim());
                    setPage(1);
                  }}
                  placeholder={text('رقم الشحنة أو الإيصال أو المستخدم', 'Shipment, receipt, or user', locale)}
                  autoComplete="off"
                />
              </span>
            </label>
            <label htmlFor="audit-action">
              <span>{text('نوع النشاط', 'Activity', locale)}</span>
              <select id="audit-action" value={action} onChange={(event) => { setAction(event.currentTarget.value as AuditAction | ''); setPage(1); }}>
                <option value="">{text('كل الأنشطة', 'All activity', locale)}</option>
                {(Object.keys({
                  'shipment.created': true,
                  'shipment.updated': true,
                  'shipment.status_changed': true,
                  'shipment.cancelled': true,
                  'return.recorded': true,
                  'return.condition_reviewed': true,
                  'receipt.issued': true,
                  'receipt.paid': true,
                  'receipt.refunded': true,
                  'exception.acknowledged': true,
                  'exception.sla_rules_updated': true,
                }) as AuditAction[]).map((value) => <option key={value} value={value}>{eventLabel(value, locale)}</option>)}
              </select>
            </label>
            <label htmlFor="audit-entity">
              <span>{text('السجل', 'Record type', locale)}</span>
              <select id="audit-entity" value={entityType} onChange={(event) => { setEntityType(event.currentTarget.value as AuditEntityType | ''); setPage(1); }}>
                <option value="">{text('كل السجلات', 'All records', locale)}</option>
                {(['shipment', 'receipt', 'return', 'exception'] as AuditEntityType[]).map((value) => <option key={value} value={value}>{entityTypeLabel(value, locale)}</option>)}
              </select>
            </label>
            <label htmlFor="audit-from">
              <span>{text('من تاريخ', 'From date', locale)}</span>
              <Input id="audit-from" type="date" value={from} onChange={(event) => { setFrom(event.currentTarget.value); setPage(1); }} />
            </label>
            <label htmlFor="audit-to">
              <span>{text('إلى تاريخ', 'To date', locale)}</span>
              <Input id="audit-to" type="date" value={to} onChange={(event) => { setTo(event.currentTarget.value); setPage(1); }} />
            </label>
          </div>
          {invalidDateRange && <p className="audit-filter-error" role="alert">{text('يجب ألا يسبق تاريخ البداية تاريخ النهاية.', 'The start date must not be after the end date.', locale)}</p>}
        </FramePanel>
      </Frame>

      <Frame className="audit-events-frame" spacing="sm">
        <FramePanel className="audit-events-panel">
          <div className="audit-results-heading">
            <h2>{text('الأنشطة المسجلة', 'Recorded activity', locale)}</h2>
            {result && <span>{text('إجمالي النتائج', 'Total results', locale)}: {number(result.total)}</span>}
          </div>
          {invalidDateRange ? (
            <div className="audit-state" role="status">{text('عدّل التواريخ لعرض النتائج.', 'Adjust the date range to view results.', locale)}</div>
          ) : query.isLoading ? (
            <div className="audit-state" role="status">{text('جارٍ تحميل سجل التدقيق…', 'Loading audit history…', locale)}</div>
          ) : query.isError ? (
            <div className="audit-state audit-state-error" role="alert">
              <span>{text('تعذر تحميل سجل التدقيق.', 'Could not load audit history.', locale)}</span>
              <Button type="button" variant="outline" onClick={() => void query.refetch()}>{text('إعادة المحاولة', 'Try again', locale)}</Button>
            </div>
          ) : result?.data.length ? (
            <ul className="audit-event-list">
              {result.data.map((event) => {
                const href = entityHref(event);
                return (
                  <li key={event.id}>
                    <article className="audit-event-row">
                      <time className="audit-event-time" dateTime={event.createdAt}>{time(event.createdAt)}</time>
                      <div className="audit-event-actor">
                        <span>{text('بواسطة', 'By', locale)}</span>
                        <strong>{event.actorName}</strong>
                      </div>
                      <div className="audit-event-description">
                        <div className="audit-event-title">
                          <Badge variant="outline">{eventLabel(event.action, locale)}</Badge>
                          <span>{entityTypeLabel(event.entityType, locale)}</span>
                        </div>
                        <strong dir="auto">{event.entityLabel}</strong>
                        {detailSummary(event, locale) && <small>{detailSummary(event, locale)}</small>}
                      </div>
                      {href && <Link className="audit-event-link" href={href}>{text('فتح السجل', 'Open record', locale)}</Link>}
                    </article>
                  </li>
                );
              })}
            </ul>
          ) : (
            <div className="audit-state">{text('لا توجد أنشطة تطابق عوامل التصفية.', 'No activity matches these filters.', locale)}</div>
          )}
          <footer className="audit-pagination">
            <span>{result ? `${number(result.total)} · ${number(page)} / ${number(pageCount)}` : ''}</span>
            <div>
              <Button type="button" variant="outline" size="sm" disabled={page <= 1 || query.isFetching} onClick={() => setPage((current) => Math.max(1, current - 1))} aria-label={text('الصفحة السابقة', 'Previous page', locale)}>
                {direction === 'rtl' ? <ArrowRight size={15} aria-hidden="true" /> : <ArrowLeft size={15} aria-hidden="true" />}
                {text('السابق', 'Previous', locale)}
              </Button>
              <Button type="button" variant="outline" size="sm" disabled={page >= pageCount || query.isFetching} onClick={() => setPage((current) => Math.min(pageCount, current + 1))} aria-label={text('الصفحة التالية', 'Next page', locale)}>
                {direction === 'rtl' ? <ArrowLeft size={15} aria-hidden="true" /> : <ArrowRight size={15} aria-hidden="true" />}
                {text('التالي', 'Next', locale)}
              </Button>
            </div>
          </footer>
        </FramePanel>
      </Frame>
    </div>
  );
}
