import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@workspace/replit-auth-web';
import { useLanguage } from '@/i18n';
import {
  getGetDriverWorkspaceQueryKey,
  useGetDriverWorkspace, useRecordDriverMilestone,
  useReportDriverDeliveryFailure, useSubmitDriverProof,
} from '@workspace/api-client-react';
import type { DriverOfflineAction } from '@/lib/driver-offline-vault';
import type { DriverMilestoneRequestMilestoneKey, DriverProofRequest, DriverWorkspaceShipment, SaveDeliveryProofRequestSignatureSource } from '@workspace/api-client-react';
import {
  cacheDriverWorkspace, enqueueDriverAction, getCachedDriverWorkspace,
  clearDriverVaultForHandoff, clearLegacyPinDriverVault, getDriverVaultStatus, getPendingDriverActions, initializeManagedDriverVault,
  isDriverVaultUnlocked, isDriverVaultWithinOfflineWindow, lockDriverVault, markDriverVaultOnline,
  removeSyncedDriverAction, unlockManagedDriverVault,
} from '@/lib/driver-offline-vault';
import {
  getDriverInstallState, promptDriverInstall, subscribeToDriverInstallState,
} from '@/lib/driver-install-prompt';
import { ArrowRight, Check, CircleAlert, Cloud, CloudOff, Download, LayoutDashboard, LocateFixed, LockKeyhole, LogOut, PackageCheck, Phone, Radio, RefreshCw, ShieldCheck, Smartphone, Truck, UnlockKeyhole } from 'lucide-react';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@workspace/askolo-design-system/components/reui/ui/alert-dialog';
import './driver-workspace.css';
import { getDriverCutoverHref, getPortalHref } from '@/lib/portal-routing';

type GpsBits = { latitude?: number; longitude?: number; accuracyMeters?: number; gpsOverrideReason?: string };
type CachedWorkspace = { shipments: DriverWorkspaceShipment[] };
type Translate = (english: string, arabic: string) => string;

function uniqueId() { return typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`; }
function getInstallInstructions(t: Translate, serviceWorkerState: 'checking' | 'registered' | 'unsupported' | 'failed') {
  if (serviceWorkerState === 'checking') {
    return t('Offline app setup is still starting. Wait a moment and try again.', 'ما زال إعداد التطبيق دون اتصال جارياً. انتظر قليلًا ثم حاول مجددًا.');
  }
  if (serviceWorkerState !== 'registered') {
    return t('This browser could not prepare the offline driver app. Reload while connected, or open this page in an up-to-date supported browser.', 'تعذر على هذا المتصفح تجهيز تطبيق السائق دون اتصال. أعد التحميل أثناء الاتصال أو افتح الصفحة في متصفح حديث ومدعوم.');
  }
  const userAgent = navigator.userAgent;
  const isIOS = /iPhone|iPad|iPod/i.test(userAgent)
    || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  if (isIOS) {
    return t('In Safari, tap Share, then choose “Add to Home Screen”.', 'في Safari، اضغط «مشاركة» ثم اختر «إضافة إلى الشاشة الرئيسية».');
  }
  const isSafari = /Safari/i.test(userAgent) && !/Chrome|Chromium|CriOS|Edg|OPR|Firefox/i.test(userAgent);
  if (isSafari) {
    return t('In Safari, open the File menu and choose “Add to Dock”.', 'في Safari، افتح قائمة File واختر «Add to Dock».');
  }
  if (/Chrome|Chromium|Edg/i.test(userAgent)) {
    return t('Open your browser menu and choose “Install app” or “Add to Home Screen”.', 'افتح قائمة المتصفح واختر «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية».');
  }
  return t('This browser does not offer app installation. Open the driver page in Chrome, Edge, or Safari on a supported device.', 'لا يتيح هذا المتصفح تثبيت التطبيقات. افتح صفحة السائق في Chrome أو Edge أو Safari على جهاز مدعوم.');
}

async function getGps(reason: string, t: Translate): Promise<GpsBits> {
  if (!navigator.geolocation) {
    if (!reason.trim()) throw new Error(t('Add a reason when location is unavailable.', 'أضف سببًا عند تعذّر تحديد الموقع.'));
    return { gpsOverrideReason: reason.trim() };
  }
  try {
    const pos = await new Promise<GeolocationPosition>((resolve, reject) => navigator.geolocation.getCurrentPosition(resolve, reject, { enableHighAccuracy: true, timeout: 9000, maximumAge: 0 }));
    return { latitude: pos.coords.latitude, longitude: pos.coords.longitude, accuracyMeters: Math.round(pos.coords.accuracy) };
  } catch {
    if (!reason.trim()) throw new Error(t('Location was unavailable. Add a reason to continue.', 'تعذّر تحديد الموقع. أضف سببًا للمتابعة.'));
    return { gpsOverrideReason: reason.trim() };
  }
}

export default function DriverWorkspacePage({ offlineOnly = false }: { offlineOnly?: boolean }) {
  const auth = useAuth();
  const queryClient = useQueryClient();
  const { locale } = useLanguage();
  const t = useCallback<Translate>((en, arText) => locale === 'ar' ? arText : en, [locale]);
  const dir = locale === 'ar' ? 'rtl' : 'ltr';
  const userId = auth.user?.id ?? localStorage.getItem('ge-driver-vault-user') ?? '';
  const userName = auth.user?.firstName ? `${auth.user.firstName} ${auth.user.lastName ?? ''}`.trim() : t('Driver', 'السائق');
  const authenticated = Boolean(auth.isAuthenticated && auth.user);
  const workspace = useGetDriverWorkspace({ query: { enabled: authenticated && !offlineOnly, queryKey: getGetDriverWorkspaceQueryKey(), retry: false } });
  const milestoneMutation = useRecordDriverMilestone();
  const proofMutation = useSubmitDriverProof();
  const failureMutation = useReportDriverDeliveryFailure();
  const milestoneSyncRef = useRef(milestoneMutation.mutateAsync);
  const proofSyncRef = useRef(proofMutation.mutateAsync);
  const failureSyncRef = useRef(failureMutation.mutateAsync);
  milestoneSyncRef.current = milestoneMutation.mutateAsync;
  proofSyncRef.current = proofMutation.mutateAsync;
  failureSyncRef.current = failureMutation.mutateAsync;
  const [unlocked, setUnlocked] = useState(() => isDriverVaultUnlocked(userId));
  const [pinMode, setPinMode] = useState<'initialize' | 'handoff' | 'expired'>('initialize');
  const [vaultStatusLoading, setVaultStatusLoading] = useState(true);
  const [endingShift, setEndingShift] = useState(false);
  const [legacyCacheCleared, setLegacyCacheCleared] = useState(false);
  const [cached, setCached] = useState<CachedWorkspace | null>(null);
  const [pending, setPending] = useState<DriverOfflineAction[]>([]);
  const [vaultQueueLoaded, setVaultQueueLoaded] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const syncingRef = useRef(false);
  const [offline, setOffline] = useState(!navigator.onLine);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [selected, setSelected] = useState<DriverWorkspaceShipment | null>(null);
  const [gpsReason, setGpsReason] = useState('');
  const [notes, setNotes] = useState('');
  const [proofName, setProofName] = useState('');
  const [proofNotes, setProofNotes] = useState('');
  const [proofPhoto, setProofPhoto] = useState('');
  const [proofSignature, setProofSignature] = useState('');
  const [signatureSource, setSignatureSource] = useState<SaveDeliveryProofRequestSignatureSource | null>(null);
  const [failureReason, setFailureReason] = useState('');
  const [failureNotes, setFailureNotes] = useState('');
  const [installState, setInstallState] = useState(getDriverInstallState);
  const [serviceWorkerState, setServiceWorkerState] = useState<'checking' | 'registered' | 'unsupported' | 'failed'>('checking');
  const [confirmNewOriginVault, setConfirmNewOriginVault] = useState(false);
  const [confirmHandoffOpen, setConfirmHandoffOpen] = useState(false);

  const shipments = useMemo(() => offline || offlineOnly || workspace.isError
    ? cached?.shipments ?? [] : workspace.data?.shipments ?? [], [offline, offlineOnly, workspace.isError, cached, workspace.data]);
  const canInitializeVault = authenticated && !offline && !offlineOnly
    && workspace.isFetchedAfterMount && !workspace.isFetching && !workspace.isError;
  const cutoverHref = getDriverCutoverHref();
  const isLegacyDriverOrigin = Boolean(cutoverHref && new URL(cutoverHref).origin !== window.location.origin);

  useEffect(() => {
    let cancelled = false;
    if (!userId) {
      setVaultStatusLoading(false);
      return () => { cancelled = true; };
    }
    setVaultStatusLoading(true);
    void (async () => {
      try {
        const status = await getDriverVaultStatus();
        if (cancelled) return;
        if (!status) {
          setUnlocked(false);
          setConfirmNewOriginVault(false);
          setPinMode('initialize');
          return;
        }
        if (status.userId !== userId) {
          setUnlocked(false);
          setPinMode('handoff');
          return;
        }
        if (status.mode === 'legacy-pin') {
          setUnlocked(false);
          if (!canInitializeVault) {
            setPinMode('expired');
            setError(t('Connect and load this driver’s assignments online before replacing the old local PIN cache. Server records are unchanged.', 'اتصل بالإنترنت وحمّل تعيينات هذا السائق قبل استبدال الذاكرة المحلية القديمة المحمية برمز PIN. لم تتغير سجلات الخادم.'));
            return;
          }
          await clearLegacyPinDriverVault(userId);
          if (cancelled) return;
          setLegacyCacheCleared(true);
          setConfirmNewOriginVault(false);
          setPinMode('initialize');
          return;
        }
        if (isDriverVaultUnlocked(userId)) {
          setUnlocked(true);
          return;
        }
        const opened = await unlockManagedDriverVault(userId, canInitializeVault);
        if (cancelled) {
          if (opened) lockDriverVault();
          return;
        }
        if (opened) {
          setUnlocked(true);
          localStorage.setItem('ge-driver-vault-user', userId);
        } else {
          setUnlocked(false);
          setPinMode('expired');
          setError(t('Offline access expired. Sign in online to refresh this device.', 'انتهت صلاحية الوصول دون اتصال. سجّل الدخول عبر الإنترنت لتجديد الوصول على هذا الجهاز.'));
        }
      } catch {
        if (!cancelled) {
          setUnlocked(false);
          setError(t('Unable to read this device’s offline vault. Keep its data intact and reconnect before trying again.', 'تعذرت قراءة الخزنة دون اتصال على هذا الجهاز. احتفظ ببياناتها كما هي وأعد الاتصال قبل المحاولة مجددًا.'));
        }
      } finally {
        if (!cancelled) setVaultStatusLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [userId, authenticated, canInitializeVault, t]);
  useEffect(() => {
    const syncOnline = () => setOffline(!navigator.onLine);
    window.addEventListener('online', syncOnline); window.addEventListener('offline', syncOnline);
    return () => {
      window.removeEventListener('online', syncOnline);
      window.removeEventListener('offline', syncOnline);
    };
  }, []);
  useEffect(() => subscribeToDriverInstallState(setInstallState), []);
  useEffect(() => {
    if (!('serviceWorker' in navigator)) {
      setServiceWorkerState('unsupported');
      return;
    }
    const basePath = import.meta.env.BASE_URL.endsWith('/') ? import.meta.env.BASE_URL : `${import.meta.env.BASE_URL}/`;
    void navigator.serviceWorker.register(`${basePath}ge-driver-sw.js`, { scope: basePath })
      .then(() => setServiceWorkerState('registered'))
      .catch(() => setServiceWorkerState('failed'));
  }, []);
  useEffect(() => {
    if (!authenticated || !userId || !unlocked || !workspace.data || offline
      || !workspace.isFetchedAfterMount || workspace.isFetching || workspace.isError) return;
    void (async () => { await cacheDriverWorkspace(workspace.data, userId); await markDriverVaultOnline(userId); setCached(workspace.data); })().catch(() => undefined);
  }, [authenticated, userId, unlocked, workspace.data, workspace.isFetchedAfterMount, workspace.isFetching, workspace.isError, offline]);
  useEffect(() => {
    if (!unlocked || !userId) return;
    void getCachedDriverWorkspace<CachedWorkspace>(userId).then(setCached).catch(() => undefined);
    void getPendingDriverActions(userId).then((actions) => {
      setPending(actions);
      setVaultQueueLoaded(true);
    }).catch(() => setVaultQueueLoaded(false));
  }, [unlocked, userId]);
  useEffect(() => {
    if (!unlocked || !userId) return;
    let checking = false;
    const checkWindow = async () => {
      if (checking || await isDriverVaultWithinOfflineWindow(userId)) return;
      checking = true;
      lockDriverVault();
      setUnlocked(false);
      setError(t('Offline access expired. Sign in online and unlock again to refresh it.', 'انتهت صلاحية الوصول دون اتصال. سجّل الدخول عبر الإنترنت ثم افتح الخزنة لتجديدها.'));
      checking = false;
    };
    const interval = window.setInterval(() => void checkWindow(), 60_000);
    document.addEventListener('visibilitychange', checkWindow);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', checkWindow);
    };
  }, [unlocked, userId, t]);

  const refreshVault = useCallback(async () => {
    if (!userId || !unlocked) return;
    setPending(await getPendingDriverActions(userId));
    setVaultQueueLoaded(true);
    setCached(await getCachedDriverWorkspace<CachedWorkspace>(userId));
  }, [userId, unlocked]);
  const syncQueue = useCallback(async () => {
    if (!navigator.onLine || !userId || !unlocked || syncingRef.current) return;
    syncingRef.current = true;
    setSyncing(true);
    let syncedAny = false;
    let failed = false;
    try {
      const queue = await getPendingDriverActions(userId);
      if (!queue.length) {
        setPending([]);
        setVaultQueueLoaded(true);
        return;
      }
      for (const action of queue) {
        try {
          if (action.kind === 'milestone') await milestoneSyncRef.current({ id: action.deliveryId, data: action.payload as never });
          else if (action.kind === 'failure') await failureSyncRef.current({ id: action.deliveryId, data: action.payload as never });
          else await proofSyncRef.current({ id: action.deliveryId, data: action.payload as never });
          await removeSyncedDriverAction(action.id, userId);
          syncedAny = true;
        } catch {
          failed = true;
          break;
        }
      }
      if (syncedAny) await markDriverVaultOnline(userId);
      await refreshVault();
      if (failed) {
        setError(syncedAny
          ? t('Some actions synced, but others did not. The remaining work and proof files stay encrypted here; retry sync.', 'تمت مزامنة بعض التحديثات، وتعذرت مزامنة البقية. ستبقى التحديثات وملفات الإثبات المتبقية مشفّرة هنا؛ أعد المحاولة.')
          : t('Sync failed. Pending actions and proof files remain encrypted on this device; retry when connected.', 'تعذرت المزامنة. ستبقى التحديثات وملفات الإثبات مشفّرة على هذا الجهاز؛ أعد المحاولة عند الاتصال.'));
      } else if (syncedAny) {
        await queryClient.invalidateQueries({ queryKey: getGetDriverWorkspaceQueryKey() });
        setError('');
        setMessage(t('Offline actions synchronized. Synced proof files were removed from this device.', 'تمت مزامنة التحديثات وحُذفت ملفات الإثبات التي تمت مزامنتها من هذا الجهاز.'));
      }
    } catch {
      setError(t('Sync could not finish. Pending actions and proof files remain on this device; retry when connected.', 'تعذر إكمال المزامنة. ستبقى التحديثات وملفات الإثبات على هذا الجهاز؛ أعد المحاولة عند الاتصال.'));
      await refreshVault().catch(() => undefined);
    } finally {
      syncingRef.current = false;
      setSyncing(false);
    }
  }, [userId, unlocked, refreshVault, queryClient, t]);
  useEffect(() => { if (!offline && unlocked) void syncQueue(); }, [offline, unlocked, syncQueue]);

  async function openNewDriverPortal(event: React.MouseEvent<HTMLAnchorElement>) {
    event.preventDefault();
    if (!cutoverHref || !userId || !unlocked) return;
    if (!navigator.onLine) {
      setError(t('Reconnect before moving to the new driver address.', 'أعد الاتصال بالإنترنت قبل الانتقال إلى عنوان السائق الجديد.'));
      return;
    }
    try {
      const latestQueue = await getPendingDriverActions(userId);
      setPending(latestQueue);
      setVaultQueueLoaded(true);
      if (latestQueue.length) {
        setError(t('Sync the remaining actions and proof files before moving to the new driver address.', 'زامن التحديثات وملفات الإثبات المتبقية قبل الانتقال إلى عنوان السائق الجديد.'));
        return;
      }
      window.location.assign(cutoverHref);
    } catch {
      setError(t('Could not verify this device’s queue. Stay here and retry before moving.', 'تعذر التحقق من قائمة الانتظار على هذا الجهاز. ابق هنا وأعد المحاولة قبل الانتقال.'));
    }
  }

  async function unlock(event: React.FormEvent) {
    event.preventDefault(); setError('');
    if (!userId) { setError(t('A driver account could not be identified for this offline vault. Sign in online once.', 'تعذّر تحديد حساب السائق لهذه الخزنة. سجّل الدخول أولًا أثناء الاتصال بالإنترنت.')); return; }
    try {
      if (pinMode === 'handoff') return;
      if (pinMode === 'expired') {
        throw new Error(t('Sign in online to refresh device-managed access. Your saved server data is unchanged.', 'سجّل الدخول عبر الإنترنت لتجديد الوصول المُدار على الجهاز. لم تتغير بيانات الخادم المحفوظة.'));
      }
      if (!canInitializeVault || !confirmNewOriginVault) {
        throw new Error(t('Load your assignments online and confirm that the previous driver address has no queued work first.', 'حمّل تعييناتك عبر الإنترنت وأكّد خلو عنوان السائق السابق من العمل المعلّق أولًا.'));
      }
      await initializeManagedDriverVault(userId);
      localStorage.setItem('ge-driver-vault-user', userId);
      setUnlocked(true);
      const data = await getCachedDriverWorkspace<CachedWorkspace>(userId);
      setCached(data);
      setMessage(t('Offline access is ready on this device.', 'أصبح الوصول دون اتصال جاهزًا على هذا الجهاز.'));
    } catch (err) { setError(err instanceof Error ? err.message : t('Unable to unlock the driver vault.', 'تعذّر فتح خزنة السائق.')); }
  }
  async function endDriverShift() {
    setError('');
    if (!authenticated || !userId) {
      setError(t('Sign in online before preparing this device for another driver.', 'سجّل الدخول عبر الإنترنت قبل تجهيز هذا الجهاز لسائق آخر.'));
      setConfirmHandoffOpen(false);
      return;
    }
    if (!navigator.onLine) {
      setError(t('Reconnect and sync before ending this shift or handing off the device.', 'أعد الاتصال وزامن العمل قبل إنهاء الوردية أو تسليم الجهاز.'));
      setConfirmHandoffOpen(false);
      return;
    }
    setEndingShift(true);
    try {
      await syncQueue();
      const remaining = await getPendingDriverActions(userId);
      setPending(remaining);
      if (remaining.length) {
        setError(t('This device still has unsynced work. Keep it with this driver and retry sync before handoff.', 'ما زال على هذا الجهاز عمل لم تتم مزامنته. أبقه مع هذا السائق وأعد المزامنة قبل التسليم.'));
        setConfirmHandoffOpen(false);
        return;
      }
      await clearDriverVaultForHandoff(userId);
      localStorage.removeItem('ge-driver-vault-user');
      setCached(null);
      setPending([]);
      setUnlocked(false);
      lockDriverVault();
      setConfirmHandoffOpen(false);
      await auth.logout();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('Could not prepare this device for handoff. Its offline data remains in place.', 'تعذر تجهيز هذا الجهاز للتسليم. بقيت بياناته دون اتصال كما هي.'));
      setConfirmHandoffOpen(false);
    } finally {
      setEndingShift(false);
    }
  }
  async function submitMilestone(shipment: DriverWorkspaceShipment, milestoneKey: DriverMilestoneRequestMilestoneKey) {
    setError(''); try {
      const gps = await getGps(gpsReason, t);
      const payload = { milestoneKey, notes: notes.trim() || undefined, occurredAt: new Date().toISOString(), ...gps, clientSubmissionId: uniqueId() };
      if (offline || !navigator.onLine) {
        await enqueueDriverAction({ id: payload.clientSubmissionId, deliveryId: shipment.id, kind: 'milestone', payload, queuedAt: new Date().toISOString() }, userId);
        setMessage(t('Milestone saved securely for sync.', 'حُفظت المرحلة بأمان للمزامنة.')); await refreshVault();
      } else {
        await milestoneMutation.mutateAsync({ id: shipment.id, data: payload });
        await markDriverVaultOnline(userId); setMessage(t('Shipment milestone recorded.', 'تم تسجيل مرحلة الشحنة.'));
        await queryClient.invalidateQueries({ queryKey: getGetDriverWorkspaceQueryKey() });
      }
      setGpsReason(''); setNotes('');
    } catch (err) { setError(err instanceof Error ? err.message : t('Could not record milestone.', 'تعذّر تسجيل المرحلة.')); }
  }
  async function submitFailure(event: React.FormEvent) {
    event.preventDefault(); if (!selected) return;
    setError(''); try {
      const gps = await getGps(gpsReason, t); const clientSubmissionId = uniqueId();
      const payload = { reason: failureReason, notes: failureNotes || undefined, occurredAt: new Date().toISOString(), ...gps, clientSubmissionId };
      if (offline || !navigator.onLine) {
        await enqueueDriverAction({ id: clientSubmissionId, deliveryId: selected.id, kind: 'failure', payload, queuedAt: new Date().toISOString() }, userId);
        setMessage(t('Failed-delivery report queued securely.', 'حُفظ بلاغ تعذّر التسليم بأمان للمزامنة.'));
      } else {
        await failureMutation.mutateAsync({ id: selected.id, data: payload });
        await markDriverVaultOnline(userId); setMessage(t('Failed delivery reported.', 'تم تسجيل بلاغ تعذّر التسليم.'));
        await queryClient.invalidateQueries({ queryKey: getGetDriverWorkspaceQueryKey() });
      }
      setFailureReason(''); setFailureNotes(''); setGpsReason(''); await refreshVault();
    } catch (err) { setError(err instanceof Error ? err.message : t('Could not report the delivery failure.', 'تعذّر تسجيل بلاغ تعذّر التسليم.'));
    }
  }
  async function submitProof(event: React.FormEvent) {
    event.preventDefault(); if (!selected) return;
    setError('');
    if (!proofSignature || !signatureSource) { setError(t('Capture or upload the recipient signature before submitting proof.', 'وقّع المستلم أو ارفع صورة التوقيع قبل إرسال الإثبات.')); return; }
    if (!proofPhoto) { setError(t('A delivery photo is required before submitting proof.', 'صورة التسليم مطلوبة قبل إرسال الإثبات.')); return; }
    const clientSubmissionId = uniqueId();
    try {
      const gps = await getGps(gpsReason, t);
      const payload: DriverProofRequest = {
        recipientName: proofName.trim(),
        notes: proofNotes.trim() || undefined,
        signatureSource,
        signatureDataUrl: proofSignature,
        photoDataUrl: proofPhoto,
        occurredAt: new Date().toISOString(),
        ...gps,
        clientSubmissionId,
      };
      if (offline || !navigator.onLine) {
        await enqueueDriverAction({ id: clientSubmissionId, deliveryId: selected.id, kind: 'proof', payload: { ...payload }, queuedAt: new Date().toISOString() }, userId);
        setMessage(t('Proof of delivery is encrypted and queued for sync.', 'إثبات التسليم مشفّر ومحفوظ للمزامنة.'));
      } else {
        await proofMutation.mutateAsync({ id: selected.id, data: payload });
        await markDriverVaultOnline(userId); setMessage(t('Proof of delivery submitted.', 'تم إرسال إثبات التسليم.'));
        await queryClient.invalidateQueries({ queryKey: getGetDriverWorkspaceQueryKey() });
      }
      setProofName(''); setProofNotes(''); setProofPhoto(''); setProofSignature(''); setSignatureSource(null); setGpsReason(''); await refreshVault();
    } catch (err) { setError(err instanceof Error ? err.message : t('Could not submit proof of delivery.', 'تعذّر إرسال إثبات التسليم.'));
    }
  }
  async function selectPhoto(file?: File) {
    if (!file) { setProofPhoto(''); return; }
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 3_000_000) { setProofPhoto(''); setError(t('Choose a PNG, JPEG or WebP image under 3 MB.', 'اختر صورة PNG أو JPEG أو WebP بحجم أقل من ٣ ميجابايت.')); return; }
    const reader = new FileReader(); reader.onload = () => setProofPhoto(String(reader.result)); reader.readAsDataURL(file);
  }
  async function selectSignature(file?: File) {
    if (!file) { setProofSignature(''); setSignatureSource(null); return; }
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 1_000_000) { setProofSignature(''); setSignatureSource(null); setError(t('Choose a PNG, JPEG or WebP signature image under 1 MB.', 'اختر صورة توقيع PNG أو JPEG أو WebP بحجم أقل من ١ ميجابايت.')); return; }
    const reader = new FileReader();
    reader.onload = () => { setProofSignature(String(reader.result)); setSignatureSource('uploaded'); };
    reader.onerror = () => setError(t('Unable to read that signature image.', 'تعذّرت قراءة صورة التوقيع.'));
    reader.readAsDataURL(file);
  }
  async function install() {
    if (!installState.available) {
      setMessage(getInstallInstructions(t, serviceWorkerState));
      return;
    }
    try {
      const choice = await promptDriverInstall();
      if (choice === 'accepted') {
        setMessage(t('Driver app installed.', 'تم تثبيت تطبيق السائق.'));
      } else if (choice === 'dismissed') {
        setMessage(t('Installation was dismissed. You can try again from the browser menu.', 'تم إلغاء التثبيت. يمكنك المحاولة مجدداً من قائمة المتصفح.'));
      } else {
        setMessage(getInstallInstructions(t, serviceWorkerState));
      }
    } catch {
      setMessage(t('The install prompt could not open. Use your browser menu to install the app.', 'تعذر فتح نافذة التثبيت. استخدم قائمة المتصفح لتثبيت التطبيق.'));
    }
  }
  if (!unlocked) {
    if (vaultStatusLoading) {
      return <main className="driver-app" dir={dir}><div className="driver-login-brand"><span><Truck/></span><b>GLOBAL EXPRESS <i>/ DRIVER</i></b></div><div className="driver-state"><i/><i/><i/>{t('Preparing this device’s offline workspace…', 'جارٍ تجهيز مساحة العمل دون اتصال على هذا الجهاز…')}</div></main>;
    }
    const vaultTitle = pinMode === 'initialize'
      ? t('Enable offline access', 'تفعيل الوصول دون اتصال')
      : pinMode === 'handoff'
        ? t('This device belongs to another driver', 'هذا الجهاز مخصص لسائق آخر')
        : t('Refresh offline access', 'تجديد الوصول دون اتصال');
    return <main className="driver-app" dir={dir}><div className="driver-login-brand"><span><Truck/></span><b>GLOBAL EXPRESS <i>/ DRIVER</i></b></div>
      <section className="vault-card"><div className="vault-emblem"><LockKeyhole size={26}/></div><span className="driver-eyebrow">{t('DEVICE-MANAGED OFFLINE ACCESS', 'وصول دون اتصال مُدار على الجهاز')}</span><h1>{vaultTitle}</h1>
        {pinMode === 'initialize' && <p>{t('This device creates its own encryption key. No driver-created PIN is needed. Keep the device protected with its screen lock; queued updates and proof stay encrypted here until they sync.', 'ينشئ هذا الجهاز مفتاح التشفير الخاص به دون الحاجة إلى رمز PIN ينشئه السائق. احمِ الجهاز بقفل الشاشة؛ تبقى التحديثات والإثباتات المعلّقة مشفّرة حتى تتم مزامنتها.')}</p>}
        {pinMode === 'expired' && <p>{t('Offline access expires 24 hours after the last online validation. Sign in while connected to refresh access. Saved offline work remains on this device.', 'تنتهي صلاحية الوصول دون اتصال بعد ٢٤ ساعة من آخر تحقق عبر الإنترنت. سجّل الدخول أثناء الاتصال لتجديده. يبقى العمل المحفوظ على هذا الجهاز.')}</p>}
        {pinMode === 'handoff' && <p>{t('The saved shipments and offline key belong to the previous driver. They are preserved. The previous driver must sign in, sync all queued work, then end their shift before another driver can use this device.', 'تخص الشحنات المحفوظة ومفتاح العمل دون اتصال السائق السابق، وقد تم الاحتفاظ بها. يجب على السائق السابق تسجيل الدخول ومزامنة كل العمل المعلّق ثم إنهاء ورديته قبل أن يستخدم سائق آخر هذا الجهاز.')}</p>}
        {legacyCacheCleared && pinMode === 'initialize' && <div className="driver-warning" role="status"><Check/>{t('The old PIN-protected local cache was cleared after online validation. Synced server records were not changed.', 'تم حذف الذاكرة المحلية القديمة المحمية برمز PIN بعد التحقق عبر الإنترنت. لم تتغير السجلات التي تمت مزامنتها على الخادم.')}</div>}
        {pinMode === 'initialize' && <div className="driver-warning origin-vault-warning" role="note"><CircleAlert/>{t('This driver address has separate browser storage. Queued milestones, proof photos and signatures on the previous address do not transfer. Return to that address and sync until its queue is empty before enabling offline access here.', 'يستخدم عنوان بوابة السائق هذا مساحة تخزين منفصلة في المتصفح. لا تنتقل المراحل أو صور الإثبات أو التوقيعات المعلّقة من العنوان السابق. ارجع إلى العنوان السابق وزامن العمل حتى يصبح خاليًا من التحديثات قبل تفعيل الوصول دون اتصال هنا.')}</div>}
        {pinMode === 'initialize' && !canInitializeVault && <div className="driver-warning"><CircleAlert/>{t('Sign in to the staff workspace online and load your assignments before setting up offline access.', 'سجّل الدخول إلى مساحة الموظفين عبر الإنترنت وحمّل تعييناتك قبل إعداد الوصول دون اتصال.')}</div>}
        {pinMode === 'initialize' && <form onSubmit={unlock} className="driver-form">
          <label className="origin-vault-confirm"><input type="checkbox" checked={confirmNewOriginVault} onChange={(event) => setConfirmNewOriginVault(event.target.checked)}/><span>{t('I confirmed the previous driver address has no queued work, or I have no previous offline workspace.', 'أؤكد أن بوابة السائق السابقة لا تحتوي على عمل بانتظار المزامنة، أو أنني لا أملك مساحة عمل سابقة دون اتصال.')}</span></label>
          {error && <div className="driver-error" role="alert">{error}</div>}<button className="driver-primary" disabled={!userId || !canInitializeVault || !confirmNewOriginVault || endingShift}>{t('Enable on this device', 'تفعيل على هذا الجهاز')}<UnlockKeyhole size={17}/></button>
        </form>}
        {pinMode === 'expired' && <>{error && <div className="driver-error" role="alert">{error}</div>}<a className="driver-primary" href="/login">{t('Sign in online', 'تسجيل الدخول عبر الإنترنت')}<ArrowRight size={17}/></a></>}
        {pinMode === 'handoff' && <>{error && <div className="driver-error" role="alert">{error}</div>}<button className="driver-primary" onClick={() => void auth.logout()}>{t('Sign out for previous driver', 'تسجيل الخروج للسائق السابق')}<LogOut size={17}/></button></>}
        <div className="vault-foot"><ShieldCheck size={16}/>{t('Proof media is removed from this device after successful sync.', 'تُحذف ملفات الإثبات من هذا الجهاز بعد نجاح المزامنة.')}</div>
        <a className="vault-signin" href="/login">{t('Staff sign in', 'دخول الموظفين')}</a>
      </section></main>;
  }
  if (workspace.isLoading && !offline && !offlineOnly) return <main className="driver-app" dir={dir}><div className="driver-state"><i/><i/><i/>{t('Loading assigned shipments…', 'جارٍ تحميل الشحنات المعيّنة…')}</div></main>;
  if (workspace.isError && !cached) return <main className="driver-app" dir={dir}><div className="driver-state"><CircleAlert/><h2>{t('Driver workspace unavailable', 'مساحة عمل السائق غير متاحة')}</h2><button className="driver-secondary" onClick={() => void workspace.refetch()}>{t('Try again', 'حاول مجددًا')}</button></div></main>;

  return <main className="driver-app" dir={dir}>
    <header className="driver-header"><div className="driver-login-brand"><span><Truck/></span><b>GLOBAL EXPRESS <i>/ DRIVER</i></b></div>
      <div className={`driver-connectivity ${offline ? 'is-offline' : ''}`}>{offline ? <CloudOff size={16}/> : <Cloud size={16}/>}<span>{offline ? t('Offline mode', 'دون اتصال') : t('Connected', 'متصل')}</span></div>
      {auth.user?.role === 'admin' && <a className="driver-lock" href={getPortalHref('app')} aria-label={t('Open staff app', 'فتح تطبيق الموظفين')}><LayoutDashboard size={16}/><span>{t('Staff app', 'تطبيق الموظفين')}</span></a>}
      {!installState.installed && <button className="driver-install" data-service-worker-state={serviceWorkerState} onClick={install} aria-label={t('Install driver app', 'تثبيت تطبيق السائق')}><Download size={16}/><span>{installState.available ? t('Install app', 'تثبيت التطبيق') : t('Install options', 'خيارات التثبيت')}</span></button>}
      {authenticated && <button className="driver-lock" disabled={endingShift || offline || syncing || pending.length > 0} onClick={() => setConfirmHandoffOpen(true)} aria-label={t('End shift and prepare device handoff', 'إنهاء الوردية وتجهيز الجهاز للتسليم')}><LogOut size={16}/><span>{t('End shift', 'إنهاء الوردية')}</span></button>}
    </header>
    <section className="driver-welcome"><div><span className="driver-eyebrow">{t('TODAY’S ROUTE', 'مسار اليوم')}</span><h1>{t('Good day', 'مرحبًا')}, {userName.split(' ')[0]}.</h1><p>{offline ? t('Your last encrypted assignment list is available below.', 'قائمة التعيينات المشفّرة الأخيرة متاحة أدناه.') : t('Your assigned active shipments, ready for the next milestone.', 'الشحنات النشطة المعيّنة لك جاهزة لتحديث المرحلة التالية.')}</p></div><div className="route-indicator"><Radio size={18}/><span>{shipments.length} {t('active', 'نشطة')} <i>·</i> {pending.length} {t('queued', 'بانتظار المزامنة')}</span></div></section>
    {message && <div className="driver-message" role="status"><Check size={16}/>{message}<button onClick={() => setMessage('')} aria-label={t('Dismiss message', 'إغلاق الرسالة')}>×</button></div>}
    {error && <div className="driver-error driver-notice" role="alert"><CircleAlert size={16}/>{error}<button onClick={() => setError('')} aria-label={t('Dismiss error', 'إغلاق الخطأ')}>×</button></div>}
    {isLegacyDriverOrigin && cutoverHref && <section className="origin-cutover" aria-labelledby="origin-cutover-title">
      <div><span className="driver-eyebrow">{t('DRIVER ADDRESS CHANGE', 'تغيير عنوان بوابة السائق')}</span><h2 id="origin-cutover-title">{t('Sync this device before moving', 'زامن هذا الجهاز قبل الانتقال')}</h2>
        <p>{!vaultQueueLoaded
          ? t('Checking this device’s encrypted queue. Keep this page open until the check finishes.', 'جارٍ التحقق من قائمة الانتظار المشفّرة على هذا الجهاز. أبقِ الصفحة مفتوحة حتى يكتمل التحقق.')
          : offline
            ? t('Reconnect before opening the new driver address. Any queued milestones or proof files must sync here first.', 'أعد الاتصال قبل فتح عنوان السائق الجديد. يجب مزامنة أي مراحل أو ملفات إثبات معلّقة هنا أولًا.')
          : pending.length
            ? t(`This device still has ${pending.length} queued action${pending.length === 1 ? '' : 's'}, including any proof media. Keep working here and sync before opening the new driver address.`, `يوجد ${pending.length} تحديثات معلّقة على هذا الجهاز، بما فيها ملفات الإثبات. أكمل العمل هنا وزامن قبل فتح عنوان السائق الجديد.`)
            : t('No queued actions remain on this address. Open the new driver portal, then confirm the previous queue is clear before enabling its device-managed vault.', 'لا توجد تحديثات معلّقة على هذا العنوان. افتح بوابة السائق الجديدة، ثم أكّد خلو قائمة الانتظار السابقة قبل تفعيل الخزنة المُدارة على الجهاز.')}</p>
      </div>
      <a className={`driver-secondary origin-cutover-link ${!vaultQueueLoaded || offline || syncing || pending.length ? 'is-disabled' : ''}`} href={!vaultQueueLoaded || offline || syncing || pending.length ? undefined : cutoverHref} aria-disabled={!vaultQueueLoaded || offline || syncing || pending.length > 0} tabIndex={!vaultQueueLoaded || offline || syncing || pending.length ? -1 : undefined} onClick={openNewDriverPortal}>
        {!vaultQueueLoaded ? t('Checking queued work', 'جارٍ التحقق من العمل المعلّق') : syncing ? t('Syncing queued work', 'جارٍ مزامنة العمل المعلّق') : offline ? t('Reconnect before moving', 'أعد الاتصال قبل الانتقال') : pending.length ? t('Sync queued work first', 'زامن العمل المعلّق أولًا') : t('Open new driver portal', 'افتح بوابة السائق الجديدة')}<ArrowRight size={16}/>
      </a>
    </section>}
    {pending.length > 0 && <div className="sync-banner"><div><CloudOff size={18}/><span><b>{pending.length} {t(pending.length === 1 ? 'action waiting to sync' : 'actions waiting to sync', pending.length === 1 ? 'تحديث بانتظار المزامنة' : 'تحديثات بانتظار المزامنة')}</b><small>{t('Encrypted on this device', 'مشفّرة على هذا الجهاز')}</small></span></div><button disabled={offline || syncing} onClick={() => void syncQueue()}><RefreshCw size={15}/>{syncing ? t('Syncing…', 'جارٍ التزامن…') : t('Sync now', 'زامن الآن')}</button></div>}
    {shipments.length ? <section className="driver-shipment-list"><div className="driver-section-head"><div><span className="driver-eyebrow">{t('ASSIGNED ACTIVE', 'الشحنات النشطة المعيّنة')}</span><h2>{t('Shipments in your care', 'الشحنات بعهدتك')}</h2></div><span>{shipments.length.toString().padStart(2, '0')}</span></div>
      {shipments.map((shipment) => <DriverShipmentCard key={shipment.id} shipment={shipment} selected={selected?.id === shipment.id} onSelect={() => setSelected(selected?.id === shipment.id ? null : shipment)} onMilestone={submitMilestone} gpsReason={gpsReason} setGpsReason={setGpsReason} notes={notes} setNotes={setNotes} onProof={submitProof} proofName={proofName} setProofName={setProofName} proofNotes={proofNotes} setProofNotes={setProofNotes} proofPhoto={proofPhoto} selectPhoto={selectPhoto} proofSignature={proofSignature} signatureSource={signatureSource} onSignatureChange={(data, source) => { setProofSignature(data ?? ''); setSignatureSource(source); }} selectSignature={selectSignature} onFailure={submitFailure} failureReason={failureReason} setFailureReason={setFailureReason} failureNotes={failureNotes} setFailureNotes={setFailureNotes} pending={pending} locale={document.documentElement.lang} t={t}/>)}
    </section> : <section className="driver-empty"><PackageCheck size={27}/><h2>{t('No active assignments', 'لا توجد تعيينات نشطة')}</h2><p>{t('New assigned shipments will appear here when dispatch updates your route.', 'ستظهر الشحنات الجديدة هنا بعد تحديث الموزّع لمسارك.')}</p></section>}
    <footer className="driver-foot"><span><Smartphone size={16}/> {t('Offline workspace encrypted with this device’s key', 'مساحة العمل دون اتصال مشفّرة بمفتاح هذا الجهاز')}</span><span>{t('Protect this device with its screen lock. Location is captured only when you submit an update.', 'احمِ هذا الجهاز بقفل الشاشة. يُسجّل الموقع عند إرسال تحديث فقط.')}</span>{offlineOnly && <a href="/login">{t('Sign in online', 'تسجيل الدخول عبر الإنترنت')}</a>}</footer>
    <AlertDialog open={confirmHandoffOpen} onOpenChange={(open) => { if (!endingShift) setConfirmHandoffOpen(open); }}>
      <AlertDialogContent size="sm">
        <AlertDialogHeader>
          <AlertDialogTitle>{t('End shift and prepare this device?', 'إنهاء الوردية وتجهيز هذا الجهاز؟')}</AlertDialogTitle>
          <AlertDialogDescription>{t(
            'This signs out the current driver and removes their saved offline data from this device. It can proceed only after all queued updates and proof have synchronized.',
            'سيؤدي ذلك إلى تسجيل خروج السائق الحالي وإزالة بياناته المحفوظة دون اتصال من هذا الجهاز. لا يمكن المتابعة قبل مزامنة كل التحديثات والإثباتات المعلّقة.',
          )}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={endingShift} onClick={() => setConfirmHandoffOpen(false)}>{t('Cancel', 'إلغاء')}</AlertDialogCancel>
          <AlertDialogAction
            disabled={endingShift || offline || syncing || pending.length > 0}
            onClick={(event) => { event.preventDefault(); void endDriverShift(); }}
          >
            {endingShift ? t('Preparing…', 'جارٍ التجهيز…') : t('End shift and clear this device', 'إنهاء الوردية ومسح بيانات هذا الجهاز')}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
    </main>;
}
function DriverShipmentCard(props: {
  shipment: DriverWorkspaceShipment; selected: boolean; onSelect: () => void; onMilestone: (s: DriverWorkspaceShipment, m: string) => void;
  gpsReason: string; setGpsReason: (v: string) => void; notes: string; setNotes: (v: string) => void; onProof: (e: React.FormEvent) => void;
  proofName: string; setProofName: (v: string) => void; proofNotes: string; setProofNotes: (v: string) => void; proofPhoto: string; selectPhoto: (f?: File) => void;
  proofSignature: string; signatureSource: SaveDeliveryProofRequestSignatureSource | null;
  onSignatureChange: (data: string | null, source: SaveDeliveryProofRequestSignatureSource | null) => void; selectSignature: (f?: File) => void;
  onFailure: (e: React.FormEvent) => void; failureReason: string; setFailureReason: (v: string) => void; failureNotes: string; setFailureNotes: (v: string) => void;
  pending: DriverOfflineAction[]; locale: string; t: Translate;
}) {
  const { shipment: s, selected, onSelect } = props;
  const t = props.t;
  const phoneHref = s.clientPhone.replace(/[^\d+(). -]/g, '');
  const milestones: [DriverMilestoneRequestMilestoneKey, string, string][] = [
    ['picked_up', 'Picked up', 'تم الاستلام'],
    ['hub_arrived', 'Arrived at hub', 'وصل إلى المركز'],
    ['hub_departed', 'Departed hub', 'غادر المركز'],
    ['out_for_delivery', 'Out for delivery', 'خرج للتسليم'],
  ];
  const completed = new Set(s.milestones.map((m) => m.milestoneKey));
  const statusLabel = s.status === 'pending' ? t('Pending', 'قيد الانتظار')
    : s.status === 'in_transit' ? t('In transit', 'قيد التوصيل') : s.statusLabel;
  return <article className={`driver-shipment-card ${selected ? 'expanded' : ''}`}>
    <button className="driver-shipment-summary" onClick={onSelect} aria-expanded={selected}>
      <span className="driver-shipment-mark"><Truck size={20}/></span><span className="driver-shipment-content"><span className="driver-tracking">{s.trackingNumber}<small>{s.clientName}</small></span><span className="driver-shipment-status"><b>{statusLabel}</b><small>{new Intl.DateTimeFormat(props.locale === 'ar' ? 'ar-EG' : 'en-GB', { dateStyle: 'medium' }).format(new Date(s.scheduledDate))}</small></span></span><span className="driver-chevron">{selected ? '−' : '+'}</span>
    </button>
    <div className="driver-route-line"><span><i>{t('FROM', 'من')}</i>{s.originAddress}</span><b aria-hidden="true"/><span><i>{t('TO', 'إلى')}</i>{s.destinationAddress}</span></div>
    {selected && <div className="driver-expanded">
      <div className="driver-contact"><div><small>{t('CLIENT CONTACT', 'بيانات العميل')}</small><b>{s.clientName}</b></div>{phoneHref && <a href={`tel:${phoneHref}`}><Phone size={15}/>{s.clientPhone}</a>}</div>
      {s.notes && <p className="driver-shipment-notes">{s.notes}</p>}
      <div className="driver-milestones"><h3>{t('Update shipment milestone', 'تحديث مرحلة الشحنة')}</h3><div className="milestone-actions">{milestones.map(([key, en, ar]) => <button key={key} className={completed.has(key) ? 'done' : ''} disabled={completed.has(key)} onClick={() => props.onMilestone(s, key)}><span>{completed.has(key) ? <Check size={15}/> : null}</span>{t(en, ar)}</button>)}</div>
        <label className="driver-field">{t('Notes for this update', 'ملاحظات التحديث')}<textarea maxLength={1000} rows={2} value={props.notes} onChange={(e) => props.setNotes(e.target.value)} placeholder={t('Optional shipment update', 'تحديث اختياري للشحنة')}/></label>
        <label className="driver-field">{t('GPS override reason', 'سبب تعذّر تحديد الموقع')} <span>{t('Only required if location access is unavailable', 'مطلوب فقط عند تعذّر الوصول إلى الموقع')}</span><input maxLength={500} value={props.gpsReason} onChange={(e) => props.setGpsReason(e.target.value)} placeholder={t('Reason if GPS is unavailable', 'اذكر السبب إذا تعذّر تحديد الموقع')}/></label>
        <div className="gps-privacy"><LocateFixed size={15}/> {t('GPS is captured once per submitted action. No continuous tracking.', 'يُسجّل الموقع مرة واحدة عند إرسال كل تحديث، دون تتبّع مستمر.')}</div>
      </div>
      <div className="driver-actions-grid">
        <form className="driver-action-form" onSubmit={props.onProof}><h3><PackageCheck size={17}/> {t('Proof of delivery', 'إثبات التسليم')}</h3><label>{t('Recipient name', 'اسم المستلم')}<input required minLength={2} maxLength={100} value={props.proofName} onChange={(e) => props.setProofName(e.target.value)}/></label><label>{t('Delivery notes', 'ملاحظات التسليم')}<textarea maxLength={1000} rows={2} value={props.proofNotes} onChange={(e) => props.setProofNotes(e.target.value)}/></label>
          <SignatureCapture value={props.proofSignature} source={props.signatureSource} onChange={props.onSignatureChange} onUpload={props.selectSignature} t={t}/>
          <label className="photo-upload">{t('Required delivery photo', 'صورة التسليم مطلوبة')} <input type="file" accept="image/jpeg,image/png,image/webp" capture="environment" aria-required="true" onChange={(e) => props.selectPhoto(e.currentTarget.files?.[0])}/><small>{props.proofPhoto ? t('Photo ready · encrypted until sync', 'الصورة جاهزة · مشفّرة حتى المزامنة') : t('Required · image up to 3 MB', 'مطلوبة · صورة حتى ٣ ميجابايت')}</small></label><button className="driver-primary" disabled={!props.proofSignature || !props.proofPhoto}>{t('Submit proof', 'إرسال الإثبات')}</button></form>
        <form className="driver-action-form failure-form" onSubmit={props.onFailure}><h3><CircleAlert size={17}/> {t('Report failed delivery', 'الإبلاغ عن تعذّر التسليم')}</h3><label>{t('Reason', 'السبب')}<select required value={props.failureReason} onChange={(e) => props.setFailureReason(e.target.value)}><option value="">{t('Choose a reason', 'اختر سببًا')}</option><option value="recipient_unavailable">{t('Recipient unavailable', 'المستلم غير متاح')}</option><option value="address_issue">{t('Address issue', 'مشكلة في العنوان')}</option><option value="access_issue">{t('Access issue', 'تعذّر الوصول')}</option><option value="other">{t('Other', 'أخرى')}</option></select></label><label>{t('Additional notes', 'ملاحظات إضافية')}<textarea maxLength={1000} rows={2} value={props.failureNotes} onChange={(e) => props.setFailureNotes(e.target.value)}/></label><button className="driver-secondary">{t('Submit failure report', 'إرسال بلاغ التعذّر')}</button></form>
      </div>
    </div>}
  </article>;
}

function SignatureCapture({ value, source, onChange, onUpload, t }: {
  value: string; source: SaveDeliveryProofRequestSignatureSource | null;
  onChange: (data: string | null, source: SaveDeliveryProofRequestSignatureSource | null) => void;
  onUpload: (file?: File) => void;
  t: Translate;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawing = useRef(false);
  const hasStroke = useRef(false);
  const changeRef = useRef(onChange);
  changeRef.current = onChange;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const scale = window.devicePixelRatio || 1;
    canvas.width = Math.max(1, Math.round(rect.width * scale));
    canvas.height = Math.max(1, Math.round(rect.height * scale));
    const context = canvas.getContext('2d');
    if (context) {
      context.scale(scale, scale);
      context.lineWidth = 2.6;
      context.lineCap = 'round';
      context.lineJoin = 'round';
      context.strokeStyle = getComputedStyle(canvas).color;
    }
  }, []);

  function point(event: React.PointerEvent<HTMLCanvasElement>) {
    const rect = event.currentTarget.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  }
  function start(event: React.PointerEvent<HTMLCanvasElement>) {
    event.preventDefault();
    const canvas = event.currentTarget;
    canvas.setPointerCapture(event.pointerId);
    const position = point(event);
    const context = canvas.getContext('2d');
    if (context) {
      context.beginPath();
      context.moveTo(position.x, position.y);
      context.lineTo(position.x + 0.01, position.y + 0.01);
      context.stroke();
    }
    drawing.current = true;
    hasStroke.current = true;
  }
  function move(event: React.PointerEvent<HTMLCanvasElement>) {
    if (!drawing.current) return;
    event.preventDefault();
    const position = point(event);
    const context = event.currentTarget.getContext('2d');
    context?.lineTo(position.x, position.y);
    context?.stroke();
  }
  function finish(event: React.PointerEvent<HTMLCanvasElement>) {
    if (!drawing.current) return;
    drawing.current = false;
    if (hasStroke.current && canvasRef.current) changeRef.current(canvasRef.current.toDataURL('image/png'), 'drawn');
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
  }
  function clear() {
    const canvas = canvasRef.current;
    const context = canvas?.getContext('2d');
    if (canvas && context) context.clearRect(0, 0, canvas.width, canvas.height);
    drawing.current = false;
    hasStroke.current = false;
    changeRef.current(null, null);
  }
  return <fieldset className="signature-capture">
    <legend>{t('Recipient signature', 'توقيع المستلم')} <span aria-hidden="true">*</span></legend>
    <p id="signature-instructions">{t('Draw with touch, stylus or mouse, or upload an image of the recipient signature.', 'ارسم التوقيع باللمس أو القلم أو الفأرة، أو ارفع صورة لتوقيع المستلم.')}</p>
    <div className={`signature-pad-wrap ${value ? 'has-signature' : ''}`}>
      {source === 'uploaded' && value && <img className="signature-preview" src={value} alt={t('Uploaded recipient signature preview', 'معاينة صورة توقيع المستلم')}/>}
      <canvas ref={canvasRef} className="signature-canvas" aria-label={t('Draw recipient signature in this area', 'ارسم توقيع المستلم هنا')} aria-describedby="signature-instructions" onPointerDown={start} onPointerMove={move} onPointerUp={finish} onPointerCancel={finish}/>
      {!value && <span className="signature-placeholder" aria-hidden="true">{t('Sign here', 'وقّع هنا')}</span>}
    </div>
    <div className="signature-controls"><label className="signature-upload">{t('Upload signature image', 'رفع صورة التوقيع')}<input type="file" accept="image/png,image/jpeg,image/webp" onChange={(event) => onUpload(event.currentTarget.files?.[0])}/></label><button type="button" className="signature-clear" onClick={clear} disabled={!value}>{t('Clear signature', 'مسح التوقيع')}</button></div>
    <small className="signature-source-status" role="status">{value
      ? t(`Signature captured (${source === 'drawn' ? 'drawn' : 'uploaded'}).`, `تم تسجيل التوقيع (${source === 'drawn' ? 'مرسوم' : 'مرفوع'}).`)
      : t('Signature required before POD can be submitted.', 'التوقيع مطلوب قبل إرسال إثبات التسليم.')}</small>
  </fieldset>;
}
