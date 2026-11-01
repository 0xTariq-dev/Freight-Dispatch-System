import { useEffect, useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowRight, Check, ChevronRight, CircleAlert, Clock3, Globe2, KeyRound, PackageCheck, ShieldCheck, Truck, UserRound, X } from 'lucide-react';
import {
  getGetCustomerPortalAccountQueryKey, getListCustomerPortalShipmentsQueryKey, getListCustomerPortalRequestsQueryKey,
  useCreateCustomerAccessRequest, useCreateCustomerShipmentRequest, useGetCustomerPortalAccount,
  useGetCustomerPortalShipment, useListCustomerPortalRequests, useListCustomerPortalShipments,
  useLoginCustomerPortal, useLogoutCustomerPortal, useRequestCustomerClientLinkCode,
  useRequestCustomerPortalSignInLink, useRequestCustomerTrackingCode, useVerifyCustomerClientLinkCode,
  useVerifyCustomerPortalSignInLink, useVerifyCustomerTrackingCode,
} from '@workspace/api-client-react';
import type { CustomerPortalShipment, CustomerPortalShipmentDetail, CustomerShipmentRequestInput, GuestTrackingView } from '@workspace/api-client-react';
import { useLanguage } from '@/i18n';
import { getPortalHref } from '@/lib/portal-routing';
import './customer-portal.css';

const dateLabel = (value?: string | null, locale: string = 'en') => value
  ? new Intl.DateTimeFormat(locale === 'ar' ? 'ar-EG' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value))
  : '—';

export default function CustomerPortalPage() {
  const { locale, direction } = useLanguage();
  const ar = locale === 'ar';
  const queryClient = useQueryClient();
  const [trackingNumber, setTrackingNumber] = useState('');
  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [guest, setGuest] = useState<GuestTrackingView | null>(null);
  const [accountMode, setAccountMode] = useState<'login' | 'link' | 'activate'>(() => new URLSearchParams(window.location.search).has('token') ? 'activate' : 'login');
  const [password, setPassword] = useState('');
  const [linkToken, setLinkToken] = useState(() => new URLSearchParams(window.location.search).get('token') ?? '');
  const [newPassword, setNewPassword] = useState('');
  const [notice, setNotice] = useState('');
  const [problem, setProblem] = useState('');
  const [selected, setSelected] = useState<CustomerPortalShipment | null>(null);
  const [requestType, setRequestType] = useState<CustomerShipmentRequestInput['type']>('return');
  const [requestReason, setRequestReason] = useState('');
  const [requestedAddress, setRequestedAddress] = useState('');
  const [requestedDate, setRequestedDate] = useState('');
  const [showRequest, setShowRequest] = useState(false);
  const [linkTracking, setLinkTracking] = useState('');
  const [linkCode, setLinkCode] = useState('');
  const [linkCodeSent, setLinkCodeSent] = useState(false);

  const login = useLoginCustomerPortal();
  const emailLink = useRequestCustomerPortalSignInLink();
  const verifyLink = useVerifyCustomerPortalSignInLink();
  const logout = useLogoutCustomerPortal();
  const requestCode = useRequestCustomerTrackingCode();
  const verifyCode = useVerifyCustomerTrackingCode();
  const requestAccess = useCreateCustomerAccessRequest();
  const requestClientCode = useRequestCustomerClientLinkCode();
  const verifyClientCode = useVerifyCustomerClientLinkCode();
  const createRequest = useCreateCustomerShipmentRequest();
  const hasPortalSession = sessionStorage.getItem('ge-customer-session') === '1';
  const account = useGetCustomerPortalAccount({ query: { enabled: hasPortalSession, queryKey: getGetCustomerPortalAccountQueryKey(), retry: false } });
  const shipmentsQuery = useListCustomerPortalShipments({ query: { enabled: hasPortalSession, queryKey: getListCustomerPortalShipmentsQueryKey() } });
  const requestsQuery = useListCustomerPortalRequests({ query: { enabled: hasPortalSession, queryKey: getListCustomerPortalRequestsQueryKey() } });
  const detail = useGetCustomerPortalShipment(selected?.id ?? 0, { query: { enabled: Boolean(selected && hasPortalSession), queryKey: ['/api/customer-portal/shipments', selected?.id ?? 0], retry: false } });
  const shipments = useMemo(() => shipmentsQuery.data ?? [], [shipmentsQuery.data]);

  useEffect(() => {
    if (new URLSearchParams(window.location.search).has('token')) window.history.replaceState({}, '', window.location.pathname);
  }, []);

  const fail = (error: unknown) => setProblem(error instanceof Error ? error.message : (ar ? 'تعذر إكمال الطلب. حاول مرة أخرى.' : 'We could not complete that request. Please try again.'));
  const signedIn = hasPortalSession && !account.isError;
  const beginSession = () => {
    sessionStorage.setItem('ge-customer-session', '1');
    setGuest(null);
    setNotice(ar ? 'تم تسجيل الدخول بنجاح.' : 'You are signed in.');
    void queryClient.invalidateQueries({ queryKey: getGetCustomerPortalAccountQueryKey() });
    void queryClient.invalidateQueries({ queryKey: getListCustomerPortalShipmentsQueryKey() });
    void queryClient.invalidateQueries({ queryKey: getListCustomerPortalRequestsQueryKey() });
  };
  const sendTrackingCode = (event: React.FormEvent) => {
    event.preventDefault(); setProblem(''); setNotice('');
    requestCode.mutate({ data: { trackingNumber } }, { onSuccess: (result) => { setOtpSent(true); setNotice(result.message); }, onError: fail });
  };
  const requestAccountAccess = () => {
    setProblem('');
    requestAccess.mutate(undefined, {
      onSuccess: (result) => setNotice(result.message || (ar ? 'تم إرسال طلب فتح الحساب للمراجعة.' : 'Your account access request has been sent for review.')),
      onError: fail,
    });
  };
  const confirmTrackingCode = (event: React.FormEvent) => {
    event.preventDefault(); setProblem('');
    verifyCode.mutate({ data: { trackingNumber, code: otp } }, { onSuccess: setGuest, onError: fail });
  };
  const submitLogin = (event: React.FormEvent) => {
    event.preventDefault(); setProblem('');
    login.mutate({ data: { email, password } }, { onSuccess: beginSession, onError: fail });
  };
  const sendSignInLink = (event: React.FormEvent) => {
    event.preventDefault(); setProblem('');
    emailLink.mutate({ data: { email } }, { onSuccess: (result) => setNotice(result.message), onError: fail });
  };
  const verifySignInLink = (event: React.FormEvent) => {
    event.preventDefault(); setProblem('');
    verifyLink.mutate({ data: { token: linkToken, ...(newPassword ? { password: newPassword } : {}) } }, { onSuccess: beginSession, onError: fail });
  };
  const submitCustomerRequest = (event: React.FormEvent) => {
    event.preventDefault();
    if (!selected || requestReason.trim().length < 5) return;
    const data: CustomerShipmentRequestInput = {
      type: requestType, reason: requestReason.trim(),
      ...(requestType === 'address_change' && requestedAddress ? { requestedAddress } : {}),
      ...(requestType === 'date_change' && requestedDate ? { requestedDate } : {}),
    };
    createRequest.mutate({ id: selected.id, data }, { onSuccess: () => {
      setShowRequest(false); setRequestReason(''); setNotice(ar ? 'تم إرسال طلبك للمراجعة.' : 'Your request has been sent for review.');
      void queryClient.invalidateQueries({ queryKey: getListCustomerPortalRequestsQueryKey() });
      void queryClient.invalidateQueries({ queryKey: getListCustomerPortalShipmentsQueryKey() });
    }, onError: fail });
  };
  const sendClientLinkCode = (event: React.FormEvent) => {
    event.preventDefault(); setProblem('');
    requestClientCode.mutate({ data: { trackingNumber: linkTracking } }, { onSuccess: (result) => { setLinkCodeSent(true); setNotice(result.message); }, onError: fail });
  };
  const verifyClientLinkCode = (event: React.FormEvent) => {
    event.preventDefault(); setProblem('');
    verifyClientCode.mutate({ data: { trackingNumber: linkTracking, code: linkCode } }, {
      onSuccess: (result) => {
        requestAccess.mutate(undefined, { onSuccess: (accessResult) => { setNotice(accessResult.message || result.message); setLinkTracking(''); setLinkCode(''); setLinkCodeSent(false); }, onError: fail });
      }, onError: fail,
    });
  };
  const signOut = () => logout.mutate(undefined, { onSettled: () => {
    sessionStorage.removeItem('ge-customer-session'); setSelected(null); setGuest(null);
    void queryClient.invalidateQueries({ queryKey: getGetCustomerPortalAccountQueryKey() });
  } });
  const t = (en: string, arText: string) => ar ? arText : en;

  return <main className="customer-portal" dir={direction}>
    <header className="portal-top">
      <a href={getPortalHref('customers')} className="portal-brand"><span className="portal-brand-mark"><Globe2 size={19}/></span><span>GLOBAL <b>EXPRESS</b></span></a>
      <div className="portal-top-meta"><span className="portal-security"><ShieldCheck size={16}/>{t('Private shipment access', 'وصول خاص للشحنات')}</span><span className="portal-locale">{ar ? 'العربية' : 'EN'}</span></div>
    </header>
    <section className="portal-intro">
      <div><span className="portal-kicker">{t('CUSTOMER SHIPPING DESK', 'مكتب شحن العملاء')}</span><h1>{signedIn ? t('Your shipments, in one place.', 'شحناتك، في مكان واحد.') : t('A clearer view of every delivery.', 'رؤية أوضح لكل شحنة.')}</h1>
        <p>{signedIn ? t('Track progress, review receipts and tell us what you need.', 'تابع التقدم والإيصالات وأخبرنا بما تحتاج.') : t('Follow a shipment securely or sign in to manage your delivery history.', 'تابع شحنتك بأمان أو سجّل الدخول لإدارة سجل التوصيل.')}</p></div>
      <div className="portal-intro-art" aria-hidden="true"><span className="portal-orbit orbit-one"/><span className="portal-orbit orbit-two"/><div className="portal-art-box"><PackageCheck size={36}/></div><i className="portal-dot dot-a"/><i className="portal-dot dot-b"/></div>
    </section>
    {problem && <div className="portal-alert error" role="alert"><CircleAlert size={17}/>{problem}<button aria-label={t('Dismiss error','إغلاق التنبيه')} onClick={() => setProblem('')}><X size={16}/></button></div>}
    {notice && <div className="portal-alert success" role="status"><Check size={17}/>{notice}<button aria-label={t('Dismiss notice','إغلاق الإشعار')} onClick={() => setNotice('')}><X size={16}/></button></div>}
    {signedIn ? <section className="portal-account">
      <div className="portal-account-head"><div className="portal-avatar"><UserRound size={20}/></div><div><span className="portal-kicker">{t('SIGNED-IN ACCOUNT', 'حساب مسجل')}</span><h2>{account.data?.email ?? email}</h2><p>{t('Linked clients', 'العملاء المرتبطون')}: {account.data?.clients?.map((c) => c.name).join(' · ') || t('Loading account…', 'جارٍ تحميل الحساب…')}</p></div><button className="portal-button secondary" onClick={signOut} disabled={logout.isPending}>{t('Sign out', 'تسجيل الخروج')}</button></div>
      <div className="portal-section-title"><div><span className="portal-kicker">{t('SHIPMENT HISTORY · 12 MONTHS', 'سجل الشحنات · ١٢ شهراً')}</span><h2>{t('Linked shipments', 'الشحنات المرتبطة')}</h2></div><span className="portal-count">{shipments.length} {t('shipments', 'شحنة')}</span></div>
      {shipmentsQuery.isLoading ? <div className="portal-skeleton" aria-label={t('Loading shipments','جارٍ تحميل الشحنات')}><i/><i/><i/></div> :
       shipmentsQuery.isError ? <div className="portal-empty"><CircleAlert/><h3>{t('Shipment history is unavailable', 'سجل الشحنات غير متاح')}</h3><button className="portal-button secondary" onClick={() => void shipmentsQuery.refetch()}>{t('Try again', 'إعادة المحاولة')}</button></div> :
       shipments.length ? <div className="portal-shipment-layout"><div className="shipment-list">{shipments.map((shipment) => <button key={shipment.id} className={`shipment-row ${selected?.id === shipment.id ? 'selected' : ''}`} onClick={() => setSelected(shipment)} data-testid={`shipment-row-${shipment.id}`}>
        <span className="shipment-row-icon"><Truck size={19}/></span><span className="shipment-row-main"><b>{shipment.trackingNumber}</b><small>{shipment.clientName} · {dateLabel(shipment.scheduledDate, locale)}</small></span><span className="shipment-row-status">{shipment.statusLabel}</span><ChevronRight size={17}/></button>)}</div>
        <div className="shipment-detail">{selected ? <ShipmentDetail detail={detail.data} loading={detail.isLoading} locale={locale} onRequest={() => setShowRequest(true)} /> : <div className="portal-empty"><PackageCheck size={30}/><h3>{t('Choose a shipment', 'اختر شحنة')}</h3><p>{t('Select a record to view its route, timeline and available actions.', 'اختر سجلاً لعرض المسار والجدول الزمني والإجراءات المتاحة.')}</p></div>}</div></div>
        : <div className="portal-empty"><PackageCheck/><h3>{t('No linked shipments yet', 'لا توجد شحنات مرتبطة بعد')}</h3><p>{t('You can request access to another client account below.', 'يمكنك طلب الوصول إلى حساب عميل آخر أدناه.')}</p></div>}
      <div className="portal-lower-grid">
        <section className="portal-subpanel"><span className="portal-kicker">{t('LINK ANOTHER CLIENT', 'ربط عميل آخر')}</span><h3>{t('Request additional access', 'طلب وصول إضافي')}</h3><p>{t('Verify a shipment number to request a secure link to that client.', 'تحقق من رقم شحنة لطلب ربط آمن بهذا العميل.')}</p>
          <form onSubmit={linkCodeSent ? verifyClientLinkCode : sendClientLinkCode} className="portal-inline-form">
            <label>{t('Tracking number', 'رقم التتبع')}<input required minLength={4} maxLength={80} value={linkTracking} onChange={(e) => setLinkTracking(e.target.value)} /></label>
            {linkCodeSent && <label>{t('6-digit code', 'رمز من ٦ أرقام')}<input required pattern="[0-9]{6}" inputMode="numeric" value={linkCode} onChange={(e) => setLinkCode(e.target.value)} /></label>}
            <button className="portal-button" disabled={requestClientCode.isPending || verifyClientCode.isPending || requestAccess.isPending}>{linkCodeSent ? t('Verify & request', 'تحقق واطلب') : t('Send verification code', 'إرسال رمز التحقق')}</button>
          </form>
        </section>
        <section className="portal-subpanel request-history"><span className="portal-kicker">{t('REQUEST HISTORY', 'سجل الطلبات')}</span><h3>{t('Shipment requests', 'طلبات الشحن')}</h3>
          {requestsQuery.isLoading ? <p>{t('Loading requests…', 'جارٍ تحميل الطلبات…')}</p> : requestsQuery.isError ? <button className="text-action" onClick={() => void requestsQuery.refetch()}>{t('Reload requests', 'إعادة تحميل الطلبات')}</button> : (requestsQuery.data?.length ?? 0) === 0 ? <p>{t('No requests submitted.', 'لا توجد طلبات مرسلة.')}</p> : <ul>{requestsQuery.data?.map((r) => <li key={r.id}><b>{r.trackingNumber}</b><span>{r.type.replaceAll('_', ' ')} · {r.status}</span><small>{dateLabel(r.createdAt, locale)}</small></li>)}</ul>}
        </section>
      </div>
      </section> : guest ? <GuestView data={guest} locale={locale} onReset={() => { setGuest(null); setOtp(''); setOtpSent(false); }} onRequestAccess={requestAccountAccess} accessBusy={requestAccess.isPending} t={t}/> :
      <section className="portal-entry-grid">
        <article className="portal-card guest-card"><span className="portal-kicker">{t('QUICK TRACKING', 'تتبع سريع')}</span><h2>{t('Track one shipment', 'تتبع شحنة واحدة')}</h2><p>{t('We’ll send a one-time code to the email on the shipment. Guest view includes status and delivery summary only.', 'سنرسل رمزاً لمرة واحدة إلى البريد المسجل للشحنة. يعرض التتبع الحالة وملخص التسليم فقط.')}</p>
          <form onSubmit={otpSent ? confirmTrackingCode : sendTrackingCode} className="portal-form">
            <label>{t('Tracking number', 'رقم التتبع')}<input required minLength={4} maxLength={80} autoComplete="off" value={trackingNumber} onChange={(e) => setTrackingNumber(e.target.value)} placeholder="GE-000000" /></label>
            {otpSent && <label>{t('Verification code', 'رمز التحقق')}<input required pattern="[0-9]{6}" inputMode="numeric" autoComplete="one-time-code" value={otp} onChange={(e) => setOtp(e.target.value)} placeholder="000000" /></label>}
            <button className="portal-button" disabled={requestCode.isPending || verifyCode.isPending}>{otpSent ? t('View shipment status', 'عرض حالة الشحنة') : t('Send secure code', 'إرسال رمز آمن')}<ArrowRight size={16}/></button>
          </form>
          <div className="portal-privacy-note"><ShieldCheck size={16}/>{t('No proof images, contact details or receipts are shown in guest tracking.', 'لا تظهر صور الإثبات أو بيانات الاتصال أو الإيصالات في التتبع كضيف.')}</div>
        </article>
        <article className="portal-card sign-in-card"><span className="portal-kicker">{t('CLIENT ACCOUNT', 'حساب العميل')}</span><h2>{accountMode === 'activate' ? t('Activate your access', 'تفعيل وصولك') : t('Welcome back', 'مرحباً بعودتك')}</h2><p>{t('Sign in to see linked-client history, receipt status and shipment options.', 'سجّل الدخول لعرض سجل العملاء المرتبطين وحالة الإيصالات وخيارات الشحن.')}</p>
          {accountMode === 'login' ? <form onSubmit={submitLogin} className="portal-form">
            <label>{t('Email address', 'البريد الإلكتروني')}<input required type="email" maxLength={254} autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} /></label>
            <label>{t('Password', 'كلمة المرور')}<input required type="password" maxLength={128} autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} /></label>
            <button className="portal-button dark-button" disabled={login.isPending}><KeyRound size={16}/>{t('Sign in', 'تسجيل الدخول')}</button>
          </form> : accountMode === 'link' ? <form onSubmit={sendSignInLink} className="portal-form">
            <label>{t('Email address', 'البريد الإلكتروني')}<input required type="email" maxLength={254} autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} /></label>
            <button className="portal-button dark-button" disabled={emailLink.isPending}>{t('Email me a sign-in link', 'إرسال رابط الدخول')}</button>
          </form> : <form onSubmit={verifySignInLink} className="portal-form">
            <label>{t('Secure email-link token', 'رمز رابط البريد الآمن')}<input required minLength={32} maxLength={256} value={linkToken} onChange={(e) => setLinkToken(e.target.value)} /></label>
            <label>{t('Create password (activation)', 'إنشاء كلمة مرور (التفعيل)')}<input type="password" minLength={12} maxLength={128} autoComplete="new-password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} /></label>
            <button className="portal-button dark-button" disabled={verifyLink.isPending}>{t('Verify and continue', 'تحقق وتابع')}</button>
          </form>}
          <div className="portal-auth-links">
            <button className="text-action" onClick={() => setAccountMode(accountMode === 'link' ? 'login' : 'link')}>{accountMode === 'link' ? t('Use password instead', 'استخدم كلمة المرور') : t('Email me a sign-in link', 'أرسل رابط تسجيل الدخول')}</button>
            <button className="text-action" onClick={() => setAccountMode(accountMode === 'activate' ? 'login' : 'activate')}>{accountMode === 'activate' ? t('Back to sign in', 'العودة لتسجيل الدخول') : t('Activate an approved account', 'تفعيل حساب معتمد')}</button>
          </div>
          <div className="portal-activation"><Clock3 size={16}/>{t('New account and client links are reviewed before shipment details are unlocked.', 'تتم مراجعة الحسابات وروابط العملاء قبل إتاحة تفاصيل الشحنات.')}</div>
        </article>
      </section>}
    <footer className="portal-footer"><span>GLOBAL EXPRESS <i>·</i> {t('Shipment visibility, with care.', 'وضوح الشحنات، باهتمام.')}</span><a href={getPortalHref('app')}>{t('Staff sign in', 'دخول الموظفين')}</a></footer>
    {showRequest && selected && <RequestDialog shipment={selected} locale={locale} type={requestType} setType={setRequestType} reason={requestReason} setReason={setRequestReason} address={requestedAddress} setAddress={setRequestedAddress} date={requestedDate} setDate={setRequestedDate} busy={createRequest.isPending} close={() => setShowRequest(false)} submit={submitCustomerRequest}/>}
  </main>;
}

function GuestView({ data, locale, onReset, onRequestAccess, accessBusy, t }: { data: GuestTrackingView; locale: string; onReset: () => void; onRequestAccess: () => void; accessBusy: boolean; t: (en: string, arText: string) => string }) {
  return <section className="guest-result">
    <div className="guest-result-head"><div><span className="portal-kicker">{t('SINGLE-SHIPMENT VIEW', 'عرض شحنة واحدة')}</span><h2>{data.trackingNumber}</h2></div><span className="portal-status">{data.statusLabel}</span></div>
    <div className="guest-summary"><div><small>{t('Scheduled delivery', 'موعد التسليم')}</small><b>{dateLabel(data.scheduledDate, locale)}</b></div><div><small>{t('Recipient', 'المستلم')}</small><b>{data.recipientName || t('Not recorded', 'غير مسجل')}</b></div><div><small>{t('Delivered at', 'وقت التسليم')}</small><b>{dateLabel(data.deliveredAt, locale)}</b></div></div>
    <Timeline entries={data.timeline} locale={locale} t={t}/>
    <div className="guest-actions"><button className="portal-button" onClick={onRequestAccess} disabled={accessBusy}>{t('Request a customer account', 'طلب حساب عميل')}</button><button className="portal-button secondary" onClick={onReset}>{t('Track another shipment', 'تتبع شحنة أخرى')}</button></div>
  </section>;
}

function ShipmentDetail({ detail, loading, locale, onRequest }: { detail?: CustomerPortalShipmentDetail; loading: boolean; locale: string; onRequest: () => void }) {
  const ar = locale === 'ar'; const t = (en: string, arText: string) => ar ? arText : en;
  if (loading) return <div className="portal-skeleton"><i/><i/><i/></div>;
  if (!detail) return <div className="portal-empty"><CircleAlert/><p>{t('Select a shipment to load details.', 'اختر شحنة لتحميل التفاصيل.')}</p></div>;
  return <><div className="detail-top"><div><span className="portal-kicker">{detail.clientName}</span><h3>{detail.trackingNumber}</h3></div><span className="portal-status">{detail.statusLabel}</span></div>
    <div className="address-grid"><div><small>{t('ORIGIN', 'نقطة الانطلاق')}</small><b>{detail.originAddress}</b></div><div><small>{t('DESTINATION', 'الوجهة')}</small><b>{detail.destinationAddress}</b></div></div>
    <div className="receipt-row"><span>{t('Receipt & refund status', 'حالة الإيصال والاسترداد')}</span><div>{(detail.receiptStatuses ?? []).length ? detail.receiptStatuses?.map((r, index) => <b key={`${r}-${index}`} className="receipt-chip">{r.replaceAll('_', ' ')}</b>) : <b className="receipt-chip">{t('No receipt issued', 'لم يصدر إيصال')}</b>}</div></div>
    <Timeline entries={detail.timeline} locale={locale} t={t}/>
    <div className="detail-recipient"><span>{t('Recipient summary', 'ملخص المستلم')}</span><b>{detail.recipientName || t('Not recorded', 'غير مسجل')} · {dateLabel(detail.deliveredAt, locale)}</b></div>
    <button className="portal-button" onClick={onRequest}>{t('Request a shipment change', 'طلب تعديل على الشحنة')}<ArrowRight size={16}/></button>
  </>;
}

function Timeline({ entries, locale, t }: { entries: { milestoneKey: string; label: string; occurredAt: string; notes?: string | null }[]; locale: string; t: (en: string, arText: string) => string }) {
  return <div className="portal-timeline"><h3>{t('Shipment timeline', 'الجدول الزمني للشحنة')}</h3>{entries.length ? <ol>{entries.map((entry, i) => <li className={i === 0 ? 'current' : ''} key={`${entry.milestoneKey}-${entry.occurredAt}`}><span className="timeline-marker"/><div><b>{entry.label}</b><small>{dateLabel(entry.occurredAt, locale)}</small>{entry.notes && <p>{entry.notes}</p>}</div></li>)}</ol> : <p className="timeline-empty">{t('No milestones recorded yet.', 'لم تسجل محطات بعد.')}</p>}</div>;
}

function RequestDialog({ shipment, locale, type, setType, reason, setReason, address, setAddress, date, setDate, busy, close, submit }: {
  shipment: CustomerPortalShipment; locale: string; type: CustomerShipmentRequestInput['type']; setType: (v: CustomerShipmentRequestInput['type']) => void; reason: string; setReason: (v: string) => void; address: string; setAddress: (v: string) => void; date: string; setDate: (v: string) => void; busy: boolean; close: () => void; submit: (e: React.FormEvent) => void;
}) {
  const ar = locale === 'ar'; const t = (en: string, arText: string) => ar ? arText : en;
  return <div className="portal-modal-backdrop" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) close(); }}><section className="portal-modal" role="dialog" aria-modal="true" aria-labelledby="request-title" dir={ar ? 'rtl' : 'ltr'}>
    <button className="modal-close" onClick={close} aria-label={t('Close','إغلاق')}><X/></button><span className="portal-kicker">{shipment.trackingNumber}</span><h2 id="request-title">{t('Request a shipment change', 'طلب تعديل على الشحنة')}</h2>
    <form onSubmit={submit} className="portal-form">
      <label>{t('Request type', 'نوع الطلب')}<select value={type} onChange={(e) => setType(e.target.value as CustomerShipmentRequestInput['type'])}><option value="return">{t('Return', 'إرجاع')}</option><option value="address_change">{t('Address change', 'تغيير العنوان')}</option><option value="date_change">{t('Delivery date change', 'تغيير موعد التسليم')}</option><option value="cancellation">{t('Cancellation', 'إلغاء')}</option></select></label>
      {type === 'address_change' && <label>{t('Requested address', 'العنوان المطلوب')}<input required maxLength={500} value={address} onChange={(e) => setAddress(e.target.value)}/></label>}
      {type === 'date_change' && <label>{t('Requested date', 'الموعد المطلوب')}<input required type="date" value={date} onChange={(e) => setDate(e.target.value)}/></label>}
      <label>{t('Reason (at least 5 characters)', 'السبب (٥ أحرف على الأقل)')}<textarea required minLength={5} maxLength={1000} rows={4} value={reason} onChange={(e) => setReason(e.target.value)}/></label>
      <div className="modal-actions"><button type="button" className="portal-button secondary" onClick={close}>{t('Cancel','إلغاء')}</button><button className="portal-button" disabled={busy || reason.trim().length < 5}>{busy ? t('Sending…','جارٍ الإرسال…') : t('Submit request','إرسال الطلب')}</button></div>
    </form>
  </section></div>;
}
