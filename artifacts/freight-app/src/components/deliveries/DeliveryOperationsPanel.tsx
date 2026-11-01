import { useCallback, useEffect, useRef, useState } from "react";
import type { FormEvent, PointerEvent } from "react";
import { CircleCheck, X } from "lucide-react";
import { Button } from "@workspace/askolo-design-system/components/reui/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@workspace/askolo-design-system/components/reui/ui/dialog";
import { Input } from "@workspace/askolo-design-system/components/reui/ui/input";
import { Textarea } from "@workspace/askolo-design-system/components/reui/ui/textarea";
import { useAuth } from "@workspace/replit-auth-web";
import { useLanguage } from "@/i18n";

type Milestone = {
  id: number;
  milestoneKey: string;
  locationName: string | null;
  notes: string | null;
  occurredAt: string;
};
type Proof = {
  id: number;
  version: number;
  recipientName: string;
  notes: string | null;
  signatureSource: string | null;
  signatureDataUrl: string | null;
  photoDataUrl: string | null;
  correctionReason: string | null;
  createdAt: string;
} | null;

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    credentials: "include",
    ...init,
    headers: { "Content-Type": "application/json", ...init?.headers },
  });
  const body = await response.json().catch(() => null);
  if (!response.ok) throw new Error(body?.error || "Request failed");
  return body as T;
}

function fileToDataUrl(file: File, maxSize: number): Promise<string> {
  if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
    return Promise.reject(new Error("Choose a PNG, JPEG, or WebP image."));
  }
  if (file.size > maxSize) return Promise.reject(new Error("Image exceeds the allowed size."));
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Unable to read selected image."));
    reader.onload = () => typeof reader.result === "string" ? resolve(reader.result) : reject(new Error("Invalid image data."));
    reader.readAsDataURL(file);
  });
}

function SignaturePad({ onChange, disabled }: { onChange: (data: string | null) => void; disabled: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const hasInk = useRef(false);
  const position = (event: PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: (event.clientX - rect.left) * (canvas.width / rect.width),
      y: (event.clientY - rect.top) * (canvas.height / rect.height),
    };
  };
  const start = (event: PointerEvent<HTMLCanvasElement>) => {
    if (disabled || !canvasRef.current) return;
    event.preventDefault();
    canvasRef.current.setPointerCapture(event.pointerId);
    const point = position(event);
    const context = canvasRef.current.getContext("2d");
    if (!context) return;
    context.beginPath();
    context.moveTo(point.x, point.y);
    context.lineWidth = 3;
    context.lineCap = "round";
    context.strokeStyle = "#172b2a";
    drawing.current = true;
    hasInk.current = true;
  };
  const draw = (event: PointerEvent<HTMLCanvasElement>) => {
    if (!drawing.current || !canvasRef.current) return;
    event.preventDefault();
    const point = position(event);
    const context = canvasRef.current.getContext("2d");
    if (!context) return;
    context.lineTo(point.x, point.y);
    context.stroke();
  };
  const finish = () => {
    if (!drawing.current || !canvasRef.current) return;
    drawing.current = false;
    onChange(hasInk.current ? canvasRef.current.toDataURL("image/png") : null);
  };
  const clear = () => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");
    if (canvas && context) context.clearRect(0, 0, canvas.width, canvas.height);
    drawing.current = false;
    hasInk.current = false;
    onChange(null);
  };
  return <div className="signature-pad-wrap">
    <canvas
      ref={canvasRef}
      width={640}
      height={180}
      aria-label="Draw recipient signature"
      onPointerDown={start}
      onPointerMove={draw}
      onPointerUp={finish}
      onPointerCancel={finish}
      className="signature-pad"
      style={{ touchAction: "none" }}
    />
    <Button type="button" size="sm" variant="outline" onClick={clear} disabled={disabled}>Clear</Button>
  </div>;
}

const stageLabels: Record<string, [string, string]> = {
  shipment_created: ["إنشاء الشحنة", "Shipment created"],
  picked_up: ["استلام الشحنة", "Picked up"],
  hub_arrived: ["الوصول إلى مركز", "Arrived at hub"],
  hub_departed: ["المغادرة من مركز", "Departed hub"],
  out_for_delivery: ["خرجت للتسليم", "Out for delivery"],
  failed_delivery: ["تعذر التسليم", "Delivery attempt failed"],
  delivered: ["تم التسليم", "Delivered"],
};

export function DeliveryOperationsPanel({
  deliveryId,
  status,
  onChanged,
  proofDialogOpen: controlledProofDialogOpen,
  onProofDialogOpenChange,
  onProofStatusChange,
}: {
  deliveryId: number;
  status: string;
  onChanged?: () => void;
  proofDialogOpen?: boolean;
  onProofDialogOpenChange?: (open: boolean) => void;
  onProofStatusChange?: (hasProof: boolean | null) => void;
}) {
  const auth = useAuth();
  const { locale, direction } = useLanguage();
  const ar = locale === "ar";
  const t = useCallback((arabic: string, english: string) => ar ? arabic : english, [ar]);
  const [milestones, setMilestones] = useState<Milestone[]>([]);
  const [proof, setProof] = useState<Proof>(null);
  const [localProofDialogOpen, setLocalProofDialogOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [milestoneKey, setMilestoneKey] = useState("picked_up");
  const [locationName, setLocationName] = useState("");
  const [milestoneNotes, setMilestoneNotes] = useState("");
  const [recipientName, setRecipientName] = useState("");
  const [proofNotes, setProofNotes] = useState("");
  const [signatureDataUrl, setSignatureDataUrl] = useState<string | null>(null);
  const [signatureSource, setSignatureSource] = useState<"drawn" | "uploaded">("drawn");
  const [photoDataUrl, setPhotoDataUrl] = useState<string | null>(null);
  const [correctionReason, setCorrectionReason] = useState("");
  const isAdmin = auth.user?.role === "admin";
  const canAddMilestone = status !== "delivered" && status !== "cancelled";
  const isProofDialogOpen = controlledProofDialogOpen ?? localProofDialogOpen;
  const setProofDialogOpen = (open: boolean) => {
    if (controlledProofDialogOpen === undefined) setLocalProofDialogOpen(open);
    onProofDialogOpenChange?.(open);
  };

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    onProofStatusChange?.(null);
    try {
      const [events, currentProof] = await Promise.all([
        requestJson<Milestone[]>(`/api/deliveries/${deliveryId}/milestones`),
        requestJson<Proof>(`/api/deliveries/${deliveryId}/proof`),
      ]);
      setMilestones(events);
      setProof(currentProof);
      onProofStatusChange?.(Boolean(currentProof));
      if (currentProof) {
        setRecipientName(currentProof.recipientName);
        setProofNotes(currentProof.notes ?? "");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : t("تعذر تحميل بيانات التسليم.", "Unable to load delivery data."));
    } finally {
      setLoading(false);
    }
  }, [deliveryId, onProofStatusChange, t]);
  useEffect(() => { void load(); }, [load]);

  const addMilestone = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await requestJson(`/api/deliveries/${deliveryId}/milestones`, {
        method: "POST",
        body: JSON.stringify({
          milestoneKey,
          locationName: locationName.trim() || undefined,
          notes: milestoneNotes.trim() || undefined,
        }),
      });
      setLocationName("");
      setMilestoneNotes("");
      setNotice(t("تم تسجيل المرحلة.", "Milestone recorded."));
      await load();
      onChanged?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : t("تعذر تسجيل المرحلة.", "Unable to record milestone."));
    } finally {
      setBusy(false);
    }
  };

  const submitProof = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await requestJson(`/api/deliveries/${deliveryId}/proof`, {
        method: "POST",
        body: JSON.stringify({
          recipientName,
          notes: proofNotes,
          signatureSource: signatureDataUrl ? signatureSource : undefined,
          signatureDataUrl: signatureDataUrl ?? undefined,
          photoDataUrl: photoDataUrl ?? undefined,
          correctionReason: proof ? correctionReason : undefined,
        }),
      });
      setCorrectionReason("");
      setSignatureDataUrl(null);
      setPhotoDataUrl(null);
      setNotice(t("تم حفظ إثبات التسليم.", "Proof of delivery saved."));
      await load();
      onChanged?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : t("تعذر حفظ إثبات التسليم.", "Unable to save proof."));
    } finally {
      setBusy(false);
    }
  };

  return <>
    <section className="delivery-operations-panel">
    <div className="panel-heading"><div><h2>{t("مراحل التسليم وإثباته", "Delivery milestones and proof")}</h2>
      <p className="muted">{t("يجب تسجيل إثبات التسليم قبل تحويل الحالة إلى تم التسليم.", "Proof must be recorded before the shipment can be marked delivered.")}</p></div></div>
    {error && <div role="alert" className="notice notice-error">{error}</div>}
    {notice && <div role="status" className="notice notice-success">{notice}</div>}
    {loading ? <div className="compact-empty">{t("جارٍ تحميل سجل التسليم…", "Loading delivery history…")}</div> : <>
      <ol className="delivery-milestone-list">
        {milestones.map((milestone) => <li key={milestone.id}>
          <span className="milestone-dot" aria-hidden="true"/>
          <div><strong>{stageLabels[milestone.milestoneKey]?.[ar ? 0 : 1] ?? milestone.milestoneKey}</strong>
            <small>{new Intl.DateTimeFormat(ar ? "ar-EG" : "en-US", { dateStyle: "medium", timeStyle: "short" }).format(new Date(milestone.occurredAt))}</small>
            {milestone.locationName && <span>{milestone.locationName}</span>}
            {milestone.notes && <p>{milestone.notes}</p>}
          </div>
        </li>)}
      </ol>
      {canAddMilestone && <form className="delivery-milestone-form" onSubmit={addMilestone}>
        <label>{t("المرحلة", "Milestone")}<select value={milestoneKey} onChange={(event) => setMilestoneKey(event.target.value)}>
          <option value="picked_up">{stageLabels.picked_up[ar ? 0 : 1]}</option>
          <option value="hub_arrived">{stageLabels.hub_arrived[ar ? 0 : 1]}</option>
          <option value="hub_departed">{stageLabels.hub_departed[ar ? 0 : 1]}</option>
          <option value="out_for_delivery">{stageLabels.out_for_delivery[ar ? 0 : 1]}</option>
        </select></label>
        <label>{t("المركز أو الموقع", "Hub or location")}<Input maxLength={160} value={locationName} onChange={(event) => setLocationName(event.target.value)} /></label>
        <label className="delivery-milestone-notes">{t("ملاحظة", "Note")}<Input maxLength={1000} value={milestoneNotes} onChange={(event) => setMilestoneNotes(event.target.value)} /></label>
        <Button type="submit" disabled={busy}>{t("تسجيل المرحلة", "Record milestone")}</Button>
      </form>}

      <div className="delivery-proof-block">
        <div className="delivery-proof-compact">
          <div className="delivery-proof-compact-copy">
            <strong>{proof
              ? <><CircleCheck size={16} aria-hidden="true"/>{t("إثبات التسليم مسجل", "Proof of delivery recorded")}</>
              : t("إثبات التسليم مطلوب", "Proof of delivery required")}</strong>
            <span>{proof
              ? t("تم حفظ سجل إثبات التسليم. افتح لعرض التفاصيل.", "Proof details are saved. Open to review them.")
              : t("أضف اسم المستلم وتوقيعاً أو صورة قبل اعتماد التسليم.", "Add the recipient name and a signature or photo before marking delivered.")}</span>
          </div>
          <Button
            type="button"
            variant={proof ? "outline" : "default"}
            disabled={loading || (status === "cancelled" && !proof)}
            onClick={() => setProofDialogOpen(true)}
          >
            {proof
              ? isAdmin ? t("عرض أو تصحيح الإثبات", "View or correct proof") : t("عرض الإثبات", "View proof")
              : t("إضافة إثبات التسليم", "Add delivery proof")}
          </Button>
        </div>
      </div>
    </>}
    </section>

    <Dialog open={isProofDialogOpen} onOpenChange={setProofDialogOpen}>
      <DialogContent className="delivery-proof-dialog" dir={direction} showCloseButton={false}>
        <DialogHeader className="modal-header">
          <div>
            <span className="eyebrow">{t("بيانات الشحنة", "Shipment record")}</span>
            <DialogTitle className="modal-title">{t("إثبات التسليم", "Proof of delivery")}</DialogTitle>
          </div>
          <DialogClose aria-label={t("إغلاق", "Close")} render={<Button type="button" variant="ghost" size="icon-sm" className="icon-button"/>}>
            <X size={19}/><span className="sr-only">{t("إغلاق", "Close")}</span>
          </DialogClose>
        </DialogHeader>
        <div className="delivery-proof-dialog-body">
          <p className="delivery-proof-requirement">
            {t("لتغيير حالة الشحنة إلى تم التسليم، احفظ اسم المستلم مع توقيع أو صورة إثبات.", "To mark this shipment delivered, save the recipient name with a signature or delivery photo.")}
          </p>
          {error && <div role="alert" className="notice notice-error">{error}</div>}
          {notice && <div role="status" className="notice notice-success">{notice}</div>}
          {loading ? <div className="compact-empty">{t("جارٍ تحميل سجل التسليم…", "Loading delivery history…")}</div> : <>
            {proof && <div className="delivery-proof-summary">
              <div><strong>{t("تم الاستلام بواسطة", "Received by")}: {proof.recipientName}</strong>
                <small>{new Intl.DateTimeFormat(ar ? "ar-EG" : "en-US", { dateStyle: "medium", timeStyle: "short" }).format(new Date(proof.createdAt))} · {t("إصدار", "Version")} {proof.version}</small>
              </div>
              {proof.notes && <p>{proof.notes}</p>}
              {proof.correctionReason && <small>{t("سبب التصحيح", "Correction reason")}: {proof.correctionReason}</small>}
              <div className="delivery-proof-media">
                {proof.signatureDataUrl && <figure><img src={proof.signatureDataUrl} alt={t("توقيع المستلم", "Recipient signature")} /><figcaption>{t("التوقيع", "Signature")}</figcaption></figure>}
                {proof.photoDataUrl && <figure><img src={proof.photoDataUrl} alt={t("صورة إثبات التسليم", "Delivery proof photo")} /><figcaption>{t("صورة التسليم", "Delivery photo")}</figcaption></figure>}
              </div>
            </div>}
            {(!proof || isAdmin) && status !== "cancelled" && <form className="delivery-proof-form" onSubmit={submitProof}>
              <h3>{proof ? t("تصحيح إثبات التسليم", "Correct proof of delivery") : t("إضافة إثبات التسليم", "Add proof of delivery")}</h3>
              {proof && <p className="muted">{t("سيُحفظ التصحيح كإصدار جديد مع الاحتفاظ بالسجل السابق.", "The correction will create a new version and preserve the previous record.")}</p>}
              <div className="form-grid">
                <label>{t("اسم المستلم", "Recipient name")}<Input required minLength={2} maxLength={100} autoFocus={!proof} value={recipientName} onChange={(event) => setRecipientName(event.target.value)} /></label>
                <label className="wide">{t("ملاحظات التسليم", "Delivery notes")}<Textarea rows={2} maxLength={1000} value={proofNotes} onChange={(event) => setProofNotes(event.target.value)} /></label>
              </div>
              <div className="proof-input-grid">
                <div><label>{t("توقيع المستلم", "Recipient signature")}</label>
                  <div className="proof-signature-options">
                    <div><span>{t("ارسم على الجهاز", "Draw on device")}</span><SignaturePad disabled={busy} onChange={(value) => { setSignatureDataUrl(value); setSignatureSource("drawn"); }} /></div>
                    <label>{t("أو ارفع صورة توقيع", "Or upload signature image")}<input type="file" accept="image/png,image/jpeg,image/webp" disabled={busy} onChange={async (event) => { const file = event.target.files?.[0]; if (!file) return; try { setSignatureDataUrl(await fileToDataUrl(file, 1_000_000)); setSignatureSource("uploaded"); } catch (err) { setError(err instanceof Error ? err.message : "Invalid image"); } finally { event.currentTarget.value = ""; } }} /></label>
                  </div>
                </div>
                <label>{t("صورة التسليم", "Delivery photo")}<input type="file" accept="image/png,image/jpeg,image/webp" disabled={busy} onChange={async (event) => { const file = event.target.files?.[0]; if (!file) return; try { setPhotoDataUrl(await fileToDataUrl(file, 3_000_000)); } catch (err) { setError(err instanceof Error ? err.message : "Invalid image"); } finally { event.currentTarget.value = ""; } }} />
                  {photoDataUrl && <img className="proof-upload-preview" src={photoDataUrl} alt={t("معاينة صورة التسليم", "Delivery photo preview")} />}
                </label>
              </div>
              {proof && <label>{t("سبب التصحيح (مطلوب)", "Correction reason (required)")}<Input required minLength={8} maxLength={500} value={correctionReason} onChange={(event) => setCorrectionReason(event.target.value)} /></label>}
              <div className="modal-actions">
                <Button type="button" variant="outline" onClick={() => setProofDialogOpen(false)} disabled={busy}>{t("إغلاق", "Close")}</Button>
                <Button type="submit" disabled={busy || !recipientName.trim()}>{busy ? t("جارٍ الحفظ…", "Saving…") : proof ? t("حفظ التصحيح", "Save correction") : t("حفظ إثبات التسليم", "Save proof of delivery")}</Button>
              </div>
            </form>}
            {status === "cancelled" && !proof && <p className="muted">{t("لا يمكن إضافة إثبات لشحنة ملغاة.", "Proof cannot be added to a cancelled shipment.")}</p>}
            {proof && !isAdmin && <div className="modal-actions">
              <Button type="button" variant="outline" onClick={() => setProofDialogOpen(false)}>{t("إغلاق", "Close")}</Button>
            </div>}
          </>}
        </div>
      </DialogContent>
    </Dialog>
  </>;
}
