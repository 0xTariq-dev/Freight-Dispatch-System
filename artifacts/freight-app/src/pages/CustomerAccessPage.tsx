import { useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Check, CircleAlert, Clock3, Filter, ShieldCheck, X } from 'lucide-react';
import { useAuth } from '@workspace/replit-auth-web';
import {
  getListCustomerAccessRequestsQueryKey, useListCustomerAccessRequests, useReviewCustomerAccessRequest,
} from '@workspace/api-client-react';
import { useLanguage } from '@/i18n';
import './customer-access.css';

export default function CustomerAccessPage() {
  const auth = useAuth(); const { locale, direction } = useLanguage(); const ar = locale === 'ar';
  const queryClient = useQueryClient(); const [filter, setFilter] = useState('pending'); const [note, setNote] = useState('');
  const [reviewing, setReviewing] = useState<number | null>(null); const [problem, setProblem] = useState(''); const [notice, setNotice] = useState('');
  const allowed = auth.user?.role === 'admin';
  const query = useListCustomerAccessRequests({ query: { enabled: allowed, queryKey: getListCustomerAccessRequestsQueryKey(), retry: false } });
  const review = useReviewCustomerAccessRequest();
  const all = useMemo(() => query.data ?? [], [query.data]);
  const visible = all.filter((item) => filter === 'all' || (filter === 'pending' ? item.status === 'pending' : item.status !== 'pending'));
  const t = (en: string, arText: string) => ar ? arText : en;

  function decide(id: number, decision: 'approve' | 'reject') {
    setProblem('');
    review.mutate({ id, data: { decision, ...(note.trim() ? { note: note.trim() } : {}) } }, {
      onSuccess: () => {
        setReviewing(null); setNote(''); setNotice(decision === 'approve' ? t('Access request approved.', 'تمت الموافقة على طلب الوصول.') : t('Access request rejected.', 'تم رفض طلب الوصول.'));
        void queryClient.invalidateQueries({ queryKey: getListCustomerAccessRequestsQueryKey() });
      },
      onError: (err) => setProblem(err instanceof Error ? err.message : t('Review could not be saved.', 'تعذر حفظ المراجعة.')),
    });
  }
  if (!allowed) return <main className="access-page" dir={direction}><div className="access-denied"><ShieldCheck/><h1>{t('Administrator access required', 'يتطلب صلاحية المسؤول')}</h1><p>{t('Customer access requests can only be reviewed by an administrator.', 'يمكن للمسؤول فقط مراجعة طلبات وصول العملاء.')}</p></div></main>;

  return <main className="access-page" dir={direction}>
    <header className="access-header"><div><span className="access-kicker">{t('IDENTITY & CLIENT LINKS', 'الهويات وروابط العملاء')}</span><h1>{t('Customer access review', 'مراجعة وصول العملاء')}</h1><p>{t('Review account activation and additional client-link requests before access is granted.', 'راجع تفعيل الحسابات وطلبات ربط العملاء الإضافية قبل منح الوصول.')}</p></div><div className="access-header-mark"><ShieldCheck size={24}/><span>{t('ADMIN ONLY', 'للمسؤول فقط')}</span></div></header>
    {problem && <div className="access-alert error" role="alert"><CircleAlert/>{problem}<button onClick={() => setProblem('')} aria-label={t('Dismiss','إغلاق')}><X/></button></div>}
    {notice && <div className="access-alert success" role="status"><Check/>{notice}<button onClick={() => setNotice('')} aria-label={t('Dismiss','إغلاق')}><X/></button></div>}
    <div className="access-metrics"><div><small>{t('TOTAL REQUESTS','إجمالي الطلبات')}</small><b>{all.length}</b></div><div><small>{t('PENDING REVIEW','قيد المراجعة')}</small><b>{all.filter((x) => x.status === 'pending').length}</b></div><div><small>{t('ACCOUNT REQUESTS','طلبات الحساب')}</small><b>{all.filter((x) => x.requestType === 'account').length}</b></div><div><small>{t('CLIENT LINKS','روابط العملاء')}</small><b>{all.filter((x) => x.requestType === 'client_link').length}</b></div></div>
    <section className="access-worklist">
      <div className="access-worklist-head"><div><span className="access-kicker">{t('REVIEW QUEUE', 'قائمة المراجعة')}</span><h2>{t('Requests', 'الطلبات')} <em>{visible.length.toString().padStart(2, '0')}</em></h2></div>
        <label className="access-filter"><Filter size={15}/><span>{t('Show','عرض')}</span><select value={filter} onChange={(e) => setFilter(e.target.value)}><option value="pending">{t('Pending','المعلقة')}</option><option value="all">{t('All requests','كل الطلبات')}</option><option value="reviewed">{t('Reviewed','تمت مراجعتها')}</option></select></label>
      </div>
      {query.isLoading ? <div className="access-loading"><i/><i/><i/></div> : query.isError ? <div className="access-empty"><CircleAlert/><h3>{t('Could not load access requests','تعذر تحميل الطلبات')}</h3><button onClick={() => void query.refetch()}>{t('Retry','إعادة المحاولة')}</button></div> :
        visible.length ? <div className="access-list">{visible.map((item) => <article className="access-request" key={item.id}>
          <div className="access-request-type"><span className={item.requestType === 'account' ? 'type-account' : 'type-link'}>{item.requestType === 'account' ? 'A' : 'L'}</span></div>
          <div className="access-request-main"><div className="access-request-top"><h3>{item.requestType === 'account' ? t('Customer account', 'حساب عميل') : t('Additional client link', 'ربط عميل إضافي')}</h3><span className={`request-status status-${item.status}`}>{item.status === 'pending' ? <Clock3 size={13}/> : item.status === 'approved' ? <Check size={13}/> : <X size={13}/ >}{item.status}</span></div>
            <div className="access-request-data"><div><small>{t('EMAIL','البريد الإلكتروني')}</small><b>{item.email}</b></div><div><small>{t('CLIENT','العميل')}</small><b>{item.clientName}</b></div><div><small>{t('VERIFIED SHIPMENT','الشحنة المتحققة')}</small><b>{item.trackingNumber}</b></div><div><small>{t('REQUESTED','تاريخ الطلب')}</small><b>{new Intl.DateTimeFormat(ar ? 'ar-EG' : 'en-GB', { dateStyle: 'medium' }).format(new Date(item.createdAt))}</b></div></div>
            {item.status === 'pending' && <div className="access-review-actions">{reviewing === item.id ? <><label>{t('Reviewer note (optional)','ملاحظة المراجع (اختياري)')}<input maxLength={500} value={note} onChange={(e) => setNote(e.target.value)}/></label><button className="review-approve" disabled={review.isPending} onClick={() => decide(item.id, 'approve')}><Check size={15}/>{t('Approve','موافقة')}</button><button className="review-reject" disabled={review.isPending} onClick={() => decide(item.id, 'reject')}><X size={15}/>{t('Reject','رفض')}</button><button className="review-cancel" onClick={() => { setReviewing(null); setNote(''); }}>{t('Cancel','إلغاء')}</button></> : <button className="review-open" onClick={() => setReviewing(item.id)}>{t('Review request','مراجعة الطلب')}</button>}</div>}
          </div>
        </article>)}</div> : <div className="access-empty"><ShieldCheck/><h3>{t('Nothing to review','لا توجد طلبات للمراجعة')}</h3><p>{t('New customer access requests will appear here.', 'ستظهر طلبات وصول العملاء الجديدة هنا.')}</p></div>}
    </section>
  </main>;
}
