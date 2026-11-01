import { useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Link } from 'wouter';
import { Check, CircleAlert, Clock3, ExternalLink, FileCheck2, X } from 'lucide-react';
import { useAuth } from '@workspace/replit-auth-web';
import {
  getListStaffCustomerShipmentRequestsQueryKey, useListStaffCustomerShipmentRequests,
  useReviewCustomerShipmentRequest,
} from '@workspace/api-client-react';
import type { StaffCustomerShipmentRequest } from '@workspace/api-client-react';
import { useLanguage } from '@/i18n';
import './customer-shipment-requests.css';

type Decision = 'approve' | 'reject';

export default function CustomerShipmentRequestsPage() {
  const auth = useAuth();
  const { locale, direction } = useLanguage();
  const ar = locale === 'ar';
  const queryClient = useQueryClient();
  const admin = auth.user?.role === 'admin';
  const deliveryEditAccess = Boolean(auth.user?.permissions?.deliveries?.some((action) => action === 'edit' || action === 'manage'));
  const allowed = admin || deliveryEditAccess;
  const requestsQuery = useListStaffCustomerShipmentRequests({
    query: { enabled: allowed, queryKey: getListStaffCustomerShipmentRequestsQueryKey(), retry: false },
  });
  const reviewMutation = useReviewCustomerShipmentRequest();
  const [filter, setFilter] = useState<'pending' | 'all' | 'reviewed'>('pending');
  const [activeDecision, setActiveDecision] = useState<{ request: StaffCustomerShipmentRequest; decision: Decision } | null>(null);
  const [reviewNote, setReviewNote] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const requests = useMemo(() => requestsQuery.data ?? [], [requestsQuery.data]);
  const visible = requests.filter((request) => {
    if (filter === 'pending') return request.status === 'pending';
    if (filter === 'reviewed') return request.status !== 'pending';
    return true;
  });
  const t = (en: string, arText: string) => ar ? arText : en;

  const allowedDecision = (request: StaffCustomerShipmentRequest) => {
    if (request.status !== 'pending') return false;
    if (request.type === 'return') return admin;
    return admin || (deliveryEditAccess && ['address_change', 'date_change', 'cancellation'].includes(request.type));
  };

  const confirmDecision = () => {
    if (!activeDecision || reviewNote.trim().length < 3) return;
    setError('');
    reviewMutation.mutate({
      id: activeDecision.request.id,
      data: { decision: activeDecision.decision, note: reviewNote.trim() },
    }, {
      onSuccess: (result) => {
        setActiveDecision(null);
        setReviewNote('');
        setNotice(result.message || (activeDecision.decision === 'approve'
          ? t('Request approved.', 'تمت الموافقة على الطلب.')
          : t('Request rejected.', 'تم رفض الطلب.')));
        void queryClient.invalidateQueries({ queryKey: getListStaffCustomerShipmentRequestsQueryKey() });
      },
      onError: (failure) => setError(failure instanceof Error ? failure.message : t('The review could not be saved.', 'تعذر حفظ المراجعة.')),
    });
  };

  if (!allowed) return <main className="shipment-requests-page" dir={direction}>
    <section className="shipment-request-denied"><CircleAlert size={28}/><h1>{t('Delivery edit access required', 'يتطلب صلاحية تعديل الشحنات')}</h1><p>{t('Only administrators and staff with delivery edit access may review shipment requests.', 'يمكن للمسؤولين والموظفين ذوي صلاحية تعديل الشحنات مراجعة الطلبات فقط.')}</p></section>
  </main>;

  return <main className="shipment-requests-page" dir={direction}>
    <header className="sr-page-heading"><div><span className="sr-eyebrow">{t('CUSTOMER SERVICE · REVIEW QUEUE', 'خدمة العملاء · قائمة المراجعة')}</span><h1>{t('Shipment requests', 'طلبات الشحن')}</h1><p>{t('Review customer changes before they enter the delivery workflow.', 'راجع تعديلات العملاء قبل إدخالها في سير عمل التوصيل.')}</p></div><div className="sr-heading-mark"><FileCheck2 size={23}/><span>{t('STAFF WORKFLOW', 'سير عمل الموظفين')}</span></div></header>
    {error && <div className="sr-alert error" role="alert"><CircleAlert size={16}/>{error}<button aria-label={t('Dismiss error', 'إغلاق الخطأ')} onClick={() => setError('')}><X size={15}/></button></div>}
    {notice && <div className="sr-alert success" role="status"><Check size={16}/>{notice}<button aria-label={t('Dismiss notice', 'إغلاق الإشعار')} onClick={() => setNotice('')}><X size={15}/></button></div>}
    <section className="sr-queue">
      <div className="sr-queue-head"><div><span className="sr-eyebrow">{t('REQUEST REGISTER', 'سجل الطلبات')}</span><h2>{t('Review queue', 'قائمة المراجعة')} <em>{visible.length.toString().padStart(2, '0')}</em></h2></div>
        <div className="sr-filter-tabs" role="group" aria-label={t('Filter shipment requests', 'تصفية طلبات الشحن')}>
          <button className={filter === 'pending' ? 'active' : ''} onClick={() => setFilter('pending')}>{t('Pending', 'معلقة')}<b>{requests.filter((r) => r.status === 'pending').length}</b></button>
          <button className={filter === 'all' ? 'active' : ''} onClick={() => setFilter('all')}>{t('All', 'الكل')}</button>
          <button className={filter === 'reviewed' ? 'active' : ''} onClick={() => setFilter('reviewed')}>{t('Reviewed', 'تمت مراجعتها')}</button>
        </div>
      </div>
      {requestsQuery.isLoading ? <div className="sr-loading" aria-label={t('Loading requests', 'جارٍ تحميل الطلبات')}><i/><i/><i/></div> :
        requestsQuery.isError ? <div className="sr-state"><CircleAlert size={25}/><h3>{t('Requests could not be loaded', 'تعذر تحميل الطلبات')}</h3><p>{t('Check your connection, then retry.', 'تحقق من الاتصال ثم أعد المحاولة.')}</p><button onClick={() => void requestsQuery.refetch()}>{t('Retry', 'إعادة المحاولة')}</button></div> :
        visible.length ? <div className="sr-list">{visible.map((request) => <RequestCard key={request.id} request={request} locale={locale} t={t} canReview={allowedDecision(request)} onDecision={(decision) => { setReviewNote(''); setActiveDecision({ request, decision }); }}/>)}</div> :
        <div className="sr-state"><FileCheck2 size={27}/><h3>{filter === 'pending' ? t('No requests awaiting review', 'لا توجد طلبات بانتظار المراجعة') : t('No requests in this view', 'لا توجد طلبات في هذا العرض')}</h3><p>{t('New customer shipment requests will appear here.', 'ستظهر طلبات الشحن الجديدة هنا.')}</p></div>}
    </section>
    {activeDecision && <div className="sr-modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget && !reviewMutation.isPending) setActiveDecision(null); }}>
      <section className="sr-confirm-dialog" role="dialog" aria-modal="true" aria-labelledby="sr-confirm-title" dir={direction}>
        <button className="sr-modal-close" aria-label={t('Close dialog', 'إغلاق النافذة')} onClick={() => setActiveDecision(null)} disabled={reviewMutation.isPending}><X size={18}/></button>
        <span className={`sr-confirm-icon ${activeDecision.decision}`} aria-hidden="true">{activeDecision.decision === 'approve' ? <Check size={20}/> : <X size={20}/>}</span>
        <span className="sr-eyebrow">{activeDecision.request.trackingNumber}</span>
        <h2 id="sr-confirm-title">{activeDecision.decision === 'approve' ? t('Approve this request?', 'هل توافق على هذا الطلب؟') : t('Reject this request?', 'هل ترفض هذا الطلب؟')}</h2>
        <p>{t('This decision will be recorded against the customer request. Add a note for the review history.', 'سيتم تسجيل القرار مع طلب العميل. أضف ملاحظة إلى سجل المراجعة.')}</p>
        <label className="sr-note-label">{t('Reviewer note', 'ملاحظة المراجع')}<textarea required minLength={3} maxLength={500} rows={3} value={reviewNote} onChange={(event) => setReviewNote(event.target.value)} placeholder={t('Explain the decision for the customer and operations team.', 'وضح القرار للعميل وفريق العمليات.')}/></label>
        <div className="sr-dialog-actions"><button className="sr-cancel" onClick={() => setActiveDecision(null)} disabled={reviewMutation.isPending}>{t('Go back', 'رجوع')}</button><button className={activeDecision.decision === 'approve' ? 'sr-confirm-approve' : 'sr-confirm-reject'} onClick={confirmDecision} disabled={reviewMutation.isPending || reviewNote.trim().length < 3}>{reviewMutation.isPending ? t('Saving…', 'جارٍ الحفظ…') : activeDecision.decision === 'approve' ? t('Confirm approval', 'تأكيد الموافقة') : t('Confirm rejection', 'تأكيد الرفض')}</button></div>
      </section>
    </div>}
  </main>;
}

function RequestCard({ request, locale, t, canReview, onDecision }: {
  request: StaffCustomerShipmentRequest; locale: string; t: (en: string, arText: string) => string;
  canReview: boolean; onDecision: (decision: Decision) => void;
}) {
  const typeLabels: Record<string, string> = {
    return: t('Return', 'إرجاع'), address_change: t('Address change', 'تغيير العنوان'),
    date_change: t('Delivery date change', 'تغيير موعد التسليم'), cancellation: t('Cancellation', 'إلغاء'),
  };
  const dateTime = (value?: string | null) => value
    ? new Intl.DateTimeFormat(locale === 'ar' ? 'ar-EG' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value))
    : '—';
  return <article className="sr-request-card" data-testid={`customer-request-${request.id}`}>
    <div className="sr-request-rail"><span className={`sr-type-mark type-${request.type}`}>{request.type === 'return' ? 'R' : request.type === 'cancellation' ? 'C' : 'E'}</span></div>
    <div className="sr-request-content">
      <header className="sr-request-top"><div><span className="sr-eyebrow">{typeLabels[request.type] ?? request.type.replaceAll('_', ' ')}</span><h3>{request.clientName}</h3></div><span className={`sr-status status-${request.status}`}>{request.status === 'pending' ? <Clock3 size={13}/> : request.status === 'approved' ? <Check size={13}/> : <X size={13}/>}<span>{request.status}</span></span></header>
      <div className="sr-detail-grid">
        <div className="sr-shipment-cell"><small>{t('SHIPMENT', 'الشحنة')}</small><Link href={`/deliveries/${request.deliveryId}`} className="sr-shipment-link">{request.trackingNumber}<ExternalLink size={13}/></Link></div>
        <div><small>{t('REQUESTED', 'تاريخ الطلب')}</small><b>{dateTime(request.createdAt)}</b></div>
        <div><small>{t('LINE ITEMS', 'عناصر الشحنة')}</small><b>{request.lineItemIndices?.length ? request.lineItemIndices.map((index) => `#${index + 1}`).join(', ') : t('All / not specified', 'الكل / غير محدد')}</b></div>
        <div><small>{t('REVIEW STATUS', 'حالة المراجعة')}</small><b>{request.status === 'pending' ? t('Awaiting review', 'بانتظار المراجعة') : request.status}</b></div>
      </div>
      <div className="sr-reason"><small>{t('CUSTOMER REASON', 'سبب العميل')}</small><p>{request.reason}</p></div>
      {request.requestedAddress && <div className="sr-change-value"><small>{t('REQUESTED ADDRESS', 'العنوان المطلوب')}</small><b>{request.requestedAddress}</b></div>}
      {request.requestedDate && <div className="sr-change-value"><small>{t('REQUESTED DATE', 'التاريخ المطلوب')}</small><b>{dateTime(request.requestedDate)}</b></div>}
      {request.reviewNote && <div className="sr-review-note"><small>{t('REVIEWER NOTE', 'ملاحظة المراجع')}</small><p>{request.reviewNote}</p></div>}
      {request.status === 'pending' && <div className="sr-card-actions">{canReview ? <><button className="sr-approve" onClick={() => onDecision('approve')}><Check size={15}/>{t('Approve', 'موافقة')}</button><button className="sr-reject" onClick={() => onDecision('reject')}><X size={15}/>{t('Reject', 'رفض')}</button></> : <span className="sr-permission-note">{t('Return decisions are administrator-only.', 'قرارات الإرجاع متاحة للمسؤولين فقط.')}</span>}</div>}
    </div>
  </article>;
}
