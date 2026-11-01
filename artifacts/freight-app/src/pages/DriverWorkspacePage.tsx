import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@workspace/replit-auth-web';
import {
  getGetDriverWorkspaceQueryKey, getListDeliveriesQueryKey, useAssignDeliveryDriver,
  useGetDriverWorkspace, useListDeliveries, useListEligibleDrivers, useRecordDriverMilestone,
  useReportDriverDeliveryFailure, useSubmitDriverProof,
} from '@workspace/api-client-react';
import type { DriverOfflineAction } from '@/lib/driver-offline-vault';
import type { DriverMilestoneRequestMilestoneKey, DriverProofRequest, DriverWorkspaceShipment, SaveDeliveryProofRequestSignatureSource } from '@workspace/api-client-react';
import {
  cacheDriverWorkspace, clearDriverVault, enqueueDriverAction, getCachedDriverWorkspace,
  getPendingDriverActions, initializeDriverVault, isDriverVaultInitialized, isDriverVaultUnlocked,
  lockDriverVault, markDriverVaultOnline, removeSyncedDriverAction, unlockDriverVault,
} from '@/lib/driver-offline-vault';
import { ArrowRight, Check, CircleAlert, Cloud, CloudOff, Download, LocateFixed, LockKeyhole, PackageCheck, Phone, Radio, RefreshCw, ShieldCheck, Smartphone, Truck, UnlockKeyhole } from 'lucide-react';
import './driver-workspace.css';

type GpsBits = { latitude?: number; longitude?: number; accuracyMeters?: number; gpsOverrideReason?: string };
type CachedWorkspace = { shipments: DriverWorkspaceShipment[] };

function uniqueId() { return typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`; }
async function getGps(reason: string): Promise<GpsBits> {
  if (!navigator.geolocation) {
    if (!reason.trim()) throw new Error('Add a reason when location is unavailable.');
    return { gpsOverrideReason: reason.trim() };
  }
  try {
    const pos = await new Promise<GeolocationPosition>((resolve, reject) => navigator.geolocation.getCurrentPosition(resolve, reject, { enableHighAccuracy: true, timeout: 9000, maximumAge: 0 }));
    return { latitude: pos.coords.latitude, longitude: pos.coords.longitude, accuracyMeters: Math.round(pos.coords.accuracy) };
  } catch {
    if (!reason.trim()) throw new Error('Location was unavailable. Add a reason to continue.');
    return { gpsOverrideReason: reason.trim() };
  }
}

export default function DriverWorkspacePage({ offlineOnly = false }: { offlineOnly?: boolean }) {
  const auth = useAuth();
  const queryClient = useQueryClient();
  const userId = auth.user?.id ?? localStorage.getItem('ge-driver-vault-user') ?? '';
  const userName = auth.user?.firstName ? `${auth.user.firstName} ${auth.user.lastName ?? ''}`.trim() : 'Driver';
  const authenticated = Boolean(auth.isAuthenticated && auth.user);
  const canAssign = Boolean(auth.user?.role === 'admin' || auth.user?.permissions?.deliveries?.includes('manage'));
  const workspace = useGetDriverWorkspace({ query: { enabled: authenticated && !offlineOnly, queryKey: getGetDriverWorkspaceQueryKey(), retry: false } });
  const deliveries = useListDeliveries(undefined, { query: { enabled: canAssign, queryKey: getListDeliveriesQueryKey() } });
  const eligibleDrivers = useListEligibleDrivers({ query: { enabled: canAssign, queryKey: ['/api/drivers/eligible'] } });
  const assign = useAssignDeliveryDriver();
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
  const [vaultExists, setVaultExists] = useState(false);
  const [pin, setPin] = useState('');
  const [pinMode, setPinMode] = useState<'unlock' | 'initialize'>('unlock');
  const [cached, setCached] = useState<CachedWorkspace | null>(null);
  const [pending, setPending] = useState<DriverOfflineAction[]>([]);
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
  const [dispatchDelivery, setDispatchDelivery] = useState('');
  const [dispatchDriver, setDispatchDriver] = useState('');
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [installReady, setInstallReady] = useState(false);

  const shipments = useMemo(() => offline || offlineOnly ? cached?.shipments ?? [] : workspace.data?.shipments ?? [], [offline, offlineOnly, cached, workspace.data]);
  const t = (en: string, arText: string) => document.documentElement.lang === 'ar' ? arText : en;
  const dir = document.documentElement.dir || 'ltr';

  useEffect(() => {
    if (userId) {
      localStorage.setItem('ge-driver-vault-user', userId);
      void isDriverVaultInitialized(userId).then((value) => { setVaultExists(value); if (!value) setPinMode('initialize'); });
    }
  }, [userId]);
  useEffect(() => {
    const syncOnline = () => setOffline(!navigator.onLine);
    window.addEventListener('online', syncOnline); window.addEventListener('offline', syncOnline);
    const beforeInstall = (event: Event) => { event.preventDefault(); setInstallPrompt(event as BeforeInstallPromptEvent); setInstallReady(true); };
    window.addEventListener('beforeinstallprompt', beforeInstall);
    return () => { window.removeEventListener('online', syncOnline); window.removeEventListener('offline', syncOnline); window.removeEventListener('beforeinstallprompt', beforeInstall); };
  }, []);
  useEffect(() => {
    if ('serviceWorker' in navigator) {
      const basePath = import.meta.env.BASE_URL.endsWith('/') ? import.meta.env.BASE_URL : `${import.meta.env.BASE_URL}/`;
      void navigator.serviceWorker.register(`${basePath}ge-driver-sw.js`, { scope: basePath }).catch(() => undefined);
    }
  }, []);
  useEffect(() => {
    if (!authenticated || !userId || !unlocked || !workspace.data || offline) return;
    void (async () => { await cacheDriverWorkspace(workspace.data, userId); await markDriverVaultOnline(userId); setCached(workspace.data); })().catch(() => undefined);
  }, [authenticated, userId, unlocked, workspace.data, offline]);
  useEffect(() => {
    if (!unlocked || !userId) return;
    void getCachedDriverWorkspace<CachedWorkspace>(userId).then(setCached).catch(() => undefined);
    void getPendingDriverActions(userId).then(setPending).catch(() => undefined);
  }, [unlocked, userId]);

  const refreshVault = useCallback(async () => {
    if (!userId || !unlocked) return;
    setPending(await getPendingDriverActions(userId));
    setCached(await getCachedDriverWorkspace<CachedWorkspace>(userId));
  }, [userId, unlocked]);
  const syncQueue = useCallback(async () => {
    if (!navigator.onLine || !userId || !unlocked) return;
    const queue = await getPendingDriverActions(userId);
    for (const action of queue) {
      try {
        if (action.kind === 'milestone') await milestoneSyncRef.current({ id: action.deliveryId, data: action.payload as never });
        else if (action.kind === 'failure') await failureSyncRef.current({ id: action.deliveryId, data: action.payload as never });
        else await proofSyncRef.current({ id: action.deliveryId, data: action.payload as never });
        await removeSyncedDriverAction(action.id, userId);
      } catch { break; }
    }
    await markDriverVaultOnline(userId);
    await refreshVault();
    await queryClient.invalidateQueries({ queryKey: getGetDriverWorkspaceQueryKey() });
    setMessage('Offline actions synchronized. Local proof data was removed after successful sync.');
  }, [userId, unlocked, refreshVault, queryClient]);
  useEffect(() => { if (!offline && unlocked) void syncQueue(); }, [offline, unlocked, syncQueue]);

  async function unlock(event: React.FormEvent) {
    event.preventDefault(); setError('');
    if (!userId) { setError('A driver account could not be identified for this offline vault. Sign in online once.'); return; }
    try {
      const success = pinMode === 'initialize' ? (await initializeDriverVault(pin, userId), true) : await unlockDriverVault(pin, userId);
      if (!success) throw new Error('PIN did not unlock the vault or online validation is older than 24 hours.');
      setUnlocked(true); setVaultExists(true); setPin('');
      const data = await getCachedDriverWorkspace<CachedWorkspace>(userId);
      setCached(data);
      if (data?.shipments) setMessage('Encrypted offline workspace unlocked.');
    } catch (err) { setError(err instanceof Error ? err.message : 'Unable to unlock the driver vault.'); }
  }
  async function submitMilestone(shipment: DriverWorkspaceShipment, milestoneKey: DriverMilestoneRequestMilestoneKey) {
    setError(''); try {
      const gps = await getGps(gpsReason);
      const payload = { milestoneKey, notes: notes.trim() || undefined, occurredAt: new Date().toISOString(), ...gps, clientSubmissionId: uniqueId() };
      if (offline || !navigator.onLine) {
        await enqueueDriverAction({ id: payload.clientSubmissionId, deliveryId: shipment.id, kind: 'milestone', payload, queuedAt: new Date().toISOString() }, userId);
        setMessage('Milestone saved securely for sync.'); await refreshVault();
      } else {
        await milestoneMutation.mutateAsync({ id: shipment.id, data: payload });
        await markDriverVaultOnline(userId); setMessage('Shipment milestone recorded.');
        await queryClient.invalidateQueries({ queryKey: getGetDriverWorkspaceQueryKey() });
      }
      setGpsReason(''); setNotes('');
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not record milestone.'); }
  }
  async function submitFailure(event: React.FormEvent) {
    event.preventDefault(); if (!selected) return;
    setError(''); try {
      const gps = await getGps(gpsReason); const clientSubmissionId = uniqueId();
      const payload = { reason: failureReason, notes: failureNotes || undefined, occurredAt: new Date().toISOString(), ...gps, clientSubmissionId };
      if (offline || !navigator.onLine) {
        await enqueueDriverAction({ id: clientSubmissionId, deliveryId: selected.id, kind: 'failure', payload, queuedAt: new Date().toISOString() }, userId);
        setMessage('Failed-delivery report queued securely.');
      } else {
        await failureMutation.mutateAsync({ id: selected.id, data: payload });
        await markDriverVaultOnline(userId); setMessage('Failed delivery reported.');
        await queryClient.invalidateQueries({ queryKey: getGetDriverWorkspaceQueryKey() });
      }
      setFailureReason(''); setFailureNotes(''); setGpsReason(''); await refreshVault();
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not report the delivery failure.'); }
  }
  async function submitProof(event: React.FormEvent) {
    event.preventDefault(); if (!selected) return;
    setError('');
    if (!proofSignature || !signatureSource) { setError('Capture or upload the recipient signature before submitting proof.'); return; }
    if (!proofPhoto) { setError('A delivery photo is required before submitting proof.'); return; }
    const clientSubmissionId = uniqueId();
    try {
      const gps = await getGps(gpsReason);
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
        setMessage('Proof of delivery is encrypted and queued for sync.');
      } else {
        await proofMutation.mutateAsync({ id: selected.id, data: payload });
        await markDriverVaultOnline(userId); setMessage('Proof of delivery submitted.');
        await queryClient.invalidateQueries({ queryKey: getGetDriverWorkspaceQueryKey() });
      }
      setProofName(''); setProofNotes(''); setProofPhoto(''); setProofSignature(''); setSignatureSource(null); setGpsReason(''); await refreshVault();
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not submit proof of delivery.'); }
  }
  async function selectPhoto(file?: File) {
    if (!file) { setProofPhoto(''); return; }
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 3_000_000) { setProofPhoto(''); setError('Choose a PNG, JPEG or WebP image under 3 MB.'); return; }
    const reader = new FileReader(); reader.onload = () => setProofPhoto(String(reader.result)); reader.readAsDataURL(file);
  }
  async function selectSignature(file?: File) {
    if (!file) { setProofSignature(''); setSignatureSource(null); return; }
    if (!file.type.startsWith('image/') || file.size > 1_000_000) { setProofSignature(''); setSignatureSource(null); setError('Choose a signature image under 1 MB.'); return; }
    const reader = new FileReader();
    reader.onload = () => { setProofSignature(String(reader.result)); setSignatureSource('uploaded'); };
    reader.onerror = () => setError('Unable to read that signature image.');
    reader.readAsDataURL(file);
  }
  async function install() {
    if (installPrompt) { await installPrompt.prompt(); setInstallPrompt(null); }
    else setMessage('Use your browser menu and choose “Install app” or “Add to Home Screen”.');
  }
  async function dispatch(event: React.FormEvent) {
    event.preventDefault();
    if (!dispatchDelivery) return;
    try {
      await assign.mutateAsync({ data: { deliveryId: Number(dispatchDelivery), driverUserId: dispatchDriver || null } });
      setMessage(dispatchDriver ? 'Driver assigned to shipment.' : 'Driver assignment cleared.');
      await queryClient.invalidateQueries({ queryKey: getGetDriverWorkspaceQueryKey() });
      await queryClient.invalidateQueries({ queryKey: getListDeliveriesQueryKey() });
    } catch (err) { setError(err instanceof Error ? err.message : 'Assignment failed.'); }
  }

  if (!unlocked && (offlineOnly || offline || !authenticated || !vaultExists || workspace.isError)) {
    return <main className="driver-app" dir={dir}><div className="driver-login-brand"><span><Truck/></span><b>GLOBAL EXPRESS <i>/ DRIVER</i></b></div>
      <section className="vault-card"><div className="vault-emblem"><LockKeyhole size={26}/></div><span className="driver-eyebrow">ENCRYPTED OFFLINE ACCESS</span><h1>{pinMode === 'initialize' ? 'Set up your offline vault' : 'Unlock your driver workspace'}</h1>
        <p>{pinMode === 'initialize' ? 'Create a 6–12 digit PIN. Assigned active shipments will be stored encrypted on this device.' : 'Offline access expires 24 hours after your last successful online validation.'}</p>
        {!userId && <div className="driver-warning"><CircleAlert/>Sign in to the staff workspace online once before setting up offline access.</div>}
        <form onSubmit={unlock} className="driver-form"><label htmlFor="driver-pin">Offline PIN</label><input id="driver-pin" type="password" inputMode="numeric" pattern="[0-9]{6,12}" minLength={6} maxLength={12} autoComplete="off" required value={pin} onChange={(e) => setPin(e.target.value)} placeholder="6–12 digits"/>
          {error && <div className="driver-error" role="alert">{error}</div>}<button className="driver-primary" disabled={!userId}>{pinMode === 'initialize' ? 'Create encrypted vault' : 'Unlock workspace'}<UnlockKeyhole size={17}/></button></form>
        <div className="vault-foot"><ShieldCheck size={16}/> Proof media is removed from this device after successful sync.</div>
        <a className="vault-signin" href="/login">Staff sign in</a>
      </section></main>;
  }
  if (!unlocked) return <main className="driver-app" dir={dir}><div className="driver-state">Unlock the offline vault to continue.</div></main>;
  if (workspace.isLoading && !offline && !offlineOnly) return <main className="driver-app" dir={dir}><div className="driver-state"><i/><i/><i/>Loading assigned shipments…</div></main>;
  if (workspace.isError && !cached) return <main className="driver-app" dir={dir}><div className="driver-state"><CircleAlert/><h2>Driver workspace unavailable</h2><button className="driver-secondary" onClick={() => void workspace.refetch()}>Try again</button></div></main>;

  return <main className="driver-app" dir={dir}>
    <header className="driver-header"><div className="driver-login-brand"><span><Truck/></span><b>GLOBAL EXPRESS <i>/ DRIVER</i></b></div>
      <div className={`driver-connectivity ${offline ? 'is-offline' : ''}`}>{offline ? <CloudOff size={16}/> : <Cloud size={16}/>}<span>{offline ? 'Offline mode' : 'Connected'}</span></div>
      <button className="driver-install" onClick={install} aria-label="Install driver app"><Download size={16}/><span>{installReady ? 'Install app' : 'Install'}</span></button>
      <button className="driver-lock" onClick={() => { lockDriverVault(); setUnlocked(false); }}><LockKeyhole size={16}/><span>Lock</span></button>
    </header>
    <section className="driver-welcome"><div><span className="driver-eyebrow">TODAY’S ROUTE</span><h1>Good day, {userName.split(' ')[0]}.</h1><p>{offline ? 'Your last encrypted assignment list is available below.' : 'Your assigned active shipments, ready for the next milestone.'}</p></div><div className="route-indicator"><Radio size={18}/><span>{shipments.length} active <i>·</i> {pending.length} queued</span></div></section>
    {message && <div className="driver-message" role="status"><Check size={16}/>{message}<button onClick={() => setMessage('')} aria-label="Dismiss message">×</button></div>}
    {error && <div className="driver-error driver-notice" role="alert"><CircleAlert size={16}/>{error}<button onClick={() => setError('')} aria-label="Dismiss error">×</button></div>}
    {pending.length > 0 && <div className="sync-banner"><div><CloudOff size={18}/><span><b>{pending.length} action{pending.length === 1 ? '' : 's'} waiting to sync</b><small>Encrypted on this device</small></span></div><button disabled={offline} onClick={() => void syncQueue()}><RefreshCw size={15}/>Sync now</button></div>}
    {canAssign && <section className="dispatch-panel"><div className="dispatch-title"><div><span className="driver-eyebrow">DISPATCH</span><h2>Driver assignment</h2></div><span>DELIVERIES · MANAGE</span></div>
      <form onSubmit={dispatch}><label>Shipment<select required value={dispatchDelivery} onChange={(e) => setDispatchDelivery(e.target.value)}><option value="">Choose shipment</option>{(deliveries.data ?? []).filter((d) => d.status !== 'delivered' && d.status !== 'cancelled').map((d) => <option key={d.id} value={d.id}>{d.trackingNumber} — {d.clientName}</option>)}</select></label>
        <label>Driver<select value={dispatchDriver} onChange={(e) => setDispatchDriver(e.target.value)}><option value="">Unassign driver</option>{(eligibleDrivers.data ?? []).map((driver) => <option key={driver.id} value={driver.id}>{driver.name}{driver.email ? ` · ${driver.email}` : ''}</option>)}</select></label>
        <button className="driver-primary" disabled={!dispatchDelivery || assign.isPending}>Save assignment<ArrowRight size={16}/></button></form>
    </section>}
    {shipments.length ? <section className="driver-shipment-list"><div className="driver-section-head"><div><span className="driver-eyebrow">ASSIGNED ACTIVE</span><h2>Shipments in your care</h2></div><span>{shipments.length.toString().padStart(2, '0')}</span></div>
      {shipments.map((shipment) => <DriverShipmentCard key={shipment.id} shipment={shipment} selected={selected?.id === shipment.id} onSelect={() => setSelected(selected?.id === shipment.id ? null : shipment)} onMilestone={submitMilestone} gpsReason={gpsReason} setGpsReason={setGpsReason} notes={notes} setNotes={setNotes} onProof={submitProof} proofName={proofName} setProofName={setProofName} proofNotes={proofNotes} setProofNotes={setProofNotes} proofPhoto={proofPhoto} selectPhoto={selectPhoto} proofSignature={proofSignature} signatureSource={signatureSource} onSignatureChange={(data, source) => { setProofSignature(data ?? ''); setSignatureSource(source); }} selectSignature={selectSignature} onFailure={submitFailure} failureReason={failureReason} setFailureReason={setFailureReason} failureNotes={failureNotes} setFailureNotes={setFailureNotes} pending={pending} locale={document.documentElement.lang}/>)}
    </section> : <section className="driver-empty"><PackageCheck size={27}/><h2>No active assignments</h2><p>New assigned shipments will appear here when dispatch updates your route.</p></section>}
    <footer className="driver-foot"><span><Smartphone size={16}/> Offline workspace encrypted with your PIN</span><span>Location is captured only when you submit an update.</span>{offlineOnly && <a href="/login">Sign in online</a>}</footer>
  </main>;
}

type BeforeInstallPromptEvent = Event & { prompt: () => Promise<void> };
function DriverShipmentCard(props: {
  shipment: DriverWorkspaceShipment; selected: boolean; onSelect: () => void; onMilestone: (s: DriverWorkspaceShipment, m: string) => void;
  gpsReason: string; setGpsReason: (v: string) => void; notes: string; setNotes: (v: string) => void; onProof: (e: React.FormEvent) => void;
  proofName: string; setProofName: (v: string) => void; proofNotes: string; setProofNotes: (v: string) => void; proofPhoto: string; selectPhoto: (f?: File) => void;
  proofSignature: string; signatureSource: SaveDeliveryProofRequestSignatureSource | null;
  onSignatureChange: (data: string | null, source: SaveDeliveryProofRequestSignatureSource | null) => void; selectSignature: (f?: File) => void;
  onFailure: (e: React.FormEvent) => void; failureReason: string; setFailureReason: (v: string) => void; failureNotes: string; setFailureNotes: (v: string) => void;
  pending: DriverOfflineAction[]; locale: string;
}) {
  const { shipment: s, selected, onSelect } = props;
  const phoneHref = s.clientPhone.replace(/[^\d+(). -]/g, '');
  const milestones: [DriverMilestoneRequestMilestoneKey, string][] = [
    ['picked_up', 'Picked up'], ['hub_arrived', 'Arrived at hub'], ['hub_departed', 'Departed hub'], ['out_for_delivery', 'Out for delivery'],
  ];
  const completed = new Set(s.milestones.map((m) => m.milestoneKey));
  return <article className={`driver-shipment-card ${selected ? 'expanded' : ''}`}>
    <button className="driver-shipment-summary" onClick={onSelect} aria-expanded={selected}>
      <span className="driver-shipment-mark"><Truck size={20}/></span><span className="driver-shipment-content"><span className="driver-tracking">{s.trackingNumber}<small>{s.clientName}</small></span><span className="driver-shipment-status"><b>{s.statusLabel}</b><small>{new Intl.DateTimeFormat(props.locale === 'ar' ? 'ar-EG' : 'en-GB', { dateStyle: 'medium' }).format(new Date(s.scheduledDate))}</small></span></span><span className="driver-chevron">{selected ? '−' : '+'}</span>
    </button>
    <div className="driver-route-line"><span><i>FROM</i>{s.originAddress}</span><b aria-hidden="true"/><span><i>TO</i>{s.destinationAddress}</span></div>
    {selected && <div className="driver-expanded">
      <div className="driver-contact"><div><small>CLIENT CONTACT</small><b>{s.clientName}</b></div>{phoneHref && <a href={`tel:${phoneHref}`}><Phone size={15}/>{s.clientPhone}</a>}</div>
      {s.notes && <p className="driver-shipment-notes">{s.notes}</p>}
      <div className="driver-milestones"><h3>Update shipment milestone</h3><div className="milestone-actions">{milestones.map(([key, label]) => <button key={key} className={completed.has(key) ? 'done' : ''} disabled={completed.has(key)} onClick={() => props.onMilestone(s, key)}><span>{completed.has(key) ? <Check size={15}/> : null}</span>{label}</button>)}</div>
        <label className="driver-field">Notes for this update<textarea maxLength={1000} rows={2} value={props.notes} onChange={(e) => props.setNotes(e.target.value)} placeholder="Optional shipment update"/></label>
        <label className="driver-field">GPS override reason <span>Only required if location access is unavailable</span><input maxLength={500} value={props.gpsReason} onChange={(e) => props.setGpsReason(e.target.value)} placeholder="Reason if GPS is unavailable"/></label>
        <div className="gps-privacy"><LocateFixed size={15}/> GPS is captured once per submitted action. No continuous tracking.</div>
      </div>
      <div className="driver-actions-grid">
        <form className="driver-action-form" onSubmit={props.onProof}><h3><PackageCheck size={17}/> Proof of delivery</h3><label>Recipient name<input required minLength={2} maxLength={100} value={props.proofName} onChange={(e) => props.setProofName(e.target.value)}/></label><label>Delivery notes<textarea maxLength={1000} rows={2} value={props.proofNotes} onChange={(e) => props.setProofNotes(e.target.value)}/></label>
          <SignatureCapture value={props.proofSignature} source={props.signatureSource} onChange={props.onSignatureChange} onUpload={props.selectSignature}/>
          <label className="photo-upload">Required delivery photo <input type="file" accept="image/jpeg,image/png,image/webp" capture="environment" aria-required="true" onChange={(e) => props.selectPhoto(e.currentTarget.files?.[0])}/><small>{props.proofPhoto ? 'Photo ready · encrypted until sync' : 'Required · image up to 3 MB'}</small></label><button className="driver-primary" disabled={!props.proofSignature || !props.proofPhoto}>Submit proof</button></form>
        <form className="driver-action-form failure-form" onSubmit={props.onFailure}><h3><CircleAlert size={17}/> Report failed delivery</h3><label>Reason<select required value={props.failureReason} onChange={(e) => props.setFailureReason(e.target.value)}><option value="">Choose a reason</option><option value="recipient_unavailable">Recipient unavailable</option><option value="address_issue">Address issue</option><option value="access_issue">Access issue</option><option value="other">Other</option></select></label><label>Additional notes<textarea maxLength={1000} rows={2} value={props.failureNotes} onChange={(e) => props.setFailureNotes(e.target.value)}/></label><button className="driver-secondary">Submit failure report</button></form>
      </div>
    </div>}
  </article>;
}

function SignatureCapture({ value, source, onChange, onUpload }: {
  value: string; source: SaveDeliveryProofRequestSignatureSource | null;
  onChange: (data: string | null, source: SaveDeliveryProofRequestSignatureSource | null) => void;
  onUpload: (file?: File) => void;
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
    <legend>Recipient signature <span aria-hidden="true">*</span></legend>
    <p id="signature-instructions">Draw with touch, stylus or mouse, or upload an image of the recipient signature.</p>
    <div className={`signature-pad-wrap ${value ? 'has-signature' : ''}`}>
      {source === 'uploaded' && value && <img className="signature-preview" src={value} alt="Uploaded recipient signature preview"/>}
      <canvas ref={canvasRef} className="signature-canvas" aria-label="Draw recipient signature in this area" aria-describedby="signature-instructions" onPointerDown={start} onPointerMove={move} onPointerUp={finish} onPointerCancel={finish}/>
      {!value && <span className="signature-placeholder" aria-hidden="true">Sign here</span>}
    </div>
    <div className="signature-controls"><label className="signature-upload">Upload signature image<input type="file" accept="image/png,image/jpeg,image/webp" onChange={(event) => onUpload(event.currentTarget.files?.[0])}/></label><button type="button" className="signature-clear" onClick={clear} disabled={!value}>Clear signature</button></div>
    <small className="signature-source-status" role="status">{value ? `Signature captured (${source}).` : 'Signature required before POD can be submitted.'}</small>
  </fieldset>;
}
