import { useCallback, useEffect, useMemo, useState } from "react";
import { Button } from "@workspace/askolo-design-system/components/reui/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@workspace/askolo-design-system/components/reui/ui/alert-dialog";
import { Input } from "@workspace/askolo-design-system/components/reui/ui/input";
import { useLanguage } from "@/i18n";

type Transaction = {
  id: number;
  source: string;
  externalId: string | null;
  reference: string | null;
  occurredAt: string;
  amount: number;
  currency: string;
  direction: string;
  description: string | null;
  suggestedReceiptId: number | null;
  matchedReceiptId: number | null;
  matchStatus: string;
};
type ReceiptChoice = { id: number; receiptNumber: string; clientName: string; totalAmount: number; status: string };
type ImportRecord = { id: number; originalFileName: string; fileSizeBytes: number; rowCount: number; importedAt: string; expiresAt: string };
type Summary = { receiptCount: number; receiptValue: number; netRevenue: number; paidCount: number; refundedValue: number; pendingMatches: number; confirmedMatches: number };

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    credentials: "include",
    ...init,
    headers: { "Content-Type": "application/json", ...init?.headers },
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.error || "Request failed");
  return body as T;
}

function toBase64(buffer: ArrayBuffer) {
  const bytes = new Uint8Array(buffer);
  let binary = "";
  for (let offset = 0; offset < bytes.length; offset += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
  }
  return btoa(binary);
}

export default function ReconciliationPage() {
  const { locale } = useLanguage();
  const ar = locale === "ar";
  const t = useCallback((arabic: string, english: string) => ar ? arabic : english, [ar]);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [receipts, setReceipts] = useState<ReceiptChoice[]>([]);
  const [imports, setImports] = useState<ImportRecord[]>([]);
  const [from, setFrom] = useState(() => {
    const date = new Date();
    date.setDate(date.getDate() - 30);
    return date.toISOString().slice(0, 10);
  });
  const [to, setTo] = useState(() => new Date().toISOString().slice(0, 10));
  const [paymobReference, setPaymobReference] = useState("");
  const [receiptSelection, setReceiptSelection] = useState<Record<number, string>>({});
  const [pendingMatch, setPendingMatch] = useState<Transaction | null>(null);
  const [sourceFilter, setSourceFilter] = useState("all");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [nextSummary, nextTransactions, nextImports, nextReceipts] = await Promise.all([
        requestJson<Summary>("/api/reconciliation/summary"),
        requestJson<Transaction[]>("/api/reconciliation/transactions"),
        requestJson<ImportRecord[]>("/api/reconciliation/imports"),
        requestJson<ReceiptChoice[]>("/api/receipts"),
      ]);
      setSummary(nextSummary);
      setTransactions(nextTransactions);
      setImports(nextImports);
      setReceipts(nextReceipts);
    } catch (err) {
      setError(err instanceof Error ? err.message : t("تعذر تحميل بيانات التسوية.", "Unable to load reconciliation data."));
    } finally {
      setLoading(false);
    }
  }, [t]);
  useEffect(() => { void load(); }, [load]);

  const filteredTransactions = useMemo(
    () => sourceFilter === "all" ? transactions : transactions.filter((item) => item.source === sourceFilter),
    [sourceFilter, transactions],
  );
  const money = (amount: number, currency = "EGP") => new Intl.NumberFormat(ar ? "ar-EG" : "en-US", {
    style: "currency",
    currency,
    maximumFractionDigits: 2,
  }).format(amount);
  const dateTime = (value: string) => new Intl.DateTimeFormat(ar ? "ar-EG" : "en-US", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
  const statusName = (status: string) => ({
    unmatched: t("غير مطابق", "Unmatched"),
    suggested: t("مطابقة مقترحة", "Suggested"),
    confirmed: t("تمت المطابقة", "Confirmed"),
    ignored: t("تم التجاهل", "Dismissed"),
  }[status] ?? status);
  const sourceName = (source: string) => ({
    bank_csv: t("كشف بنكي", "Bank CSV"),
    stripe: "Stripe",
    paymob: "Paymob",
  }[source] ?? source);

  const importCsv = async (file?: File) => {
    if (!file) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      if (file.size > 5 * 1024 * 1024) throw new Error(t("الحد الأقصى لملف CSV هو 5 ميجابايت.", "CSV files are limited to 5 MB."));
      const mimeType = file.type === "text/plain" || file.type === "application/vnd.ms-excel" ? file.type : "text/csv";
      const result = await requestJson<{ duplicate: boolean; importId: number; rowCount: number }>("/api/reconciliation/imports", {
        method: "POST",
        body: JSON.stringify({ originalFileName: file.name, mimeType, fileBase64: toBase64(await file.arrayBuffer()) }),
      });
      setNotice(result.duplicate
        ? t(`هذا الملف مستورد مسبقاً (${result.rowCount} معاملة).`, `This file was already imported (${result.rowCount} transactions).`)
        : t(`تم استيراد ${result.rowCount} معاملة.`, `Imported ${result.rowCount} transactions.`));
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : t("تعذر استيراد الملف.", "Unable to import statement."));
    } finally {
      setBusy(false);
    }
  };

  const syncStripe = async () => {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await requestJson<{ insertedCount: number }>("/api/reconciliation/providers/stripe/sync", {
        method: "POST",
        body: JSON.stringify({ from, to }),
      });
      setNotice(t(`تمت مزامنة ${result.insertedCount} معاملة من Stripe.`, `Synced ${result.insertedCount} Stripe transactions.`));
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : t("تعذرت مزامنة Stripe.", "Stripe sync failed."));
    } finally {
      setBusy(false);
    }
  };

  const lookupPaymob = async () => {
    if (!paymobReference.trim()) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await requestJson<{ duplicate: boolean }>("/api/reconciliation/providers/paymob/lookup", {
        method: "POST",
        body: JSON.stringify({ reference: paymobReference.trim() }),
      });
      setNotice(result.duplicate
        ? t("هذه المعاملة موجودة بالفعل.", "That Paymob transaction is already listed.")
        : t("تم جلب المعاملة وإعداد اقتراح المطابقة.", "Transaction retrieved; a match suggestion is ready."));
      setPaymobReference("");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : t("تعذر جلب معاملة Paymob.", "Paymob lookup failed."));
    } finally {
      setBusy(false);
    }
  };

  const confirmMatch = async (transaction: Transaction) => {
    const receiptId = Number(receiptSelection[transaction.id] || transaction.suggestedReceiptId);
    if (!Number.isInteger(receiptId) || receiptId < 1) {
      setError(t("اختر إيصالاً أولاً.", "Choose a receipt first."));
      return;
    }
    setBusy(true);
    setError("");
    try {
      await requestJson(`/api/reconciliation/transactions/${transaction.id}/confirm`, {
        method: "POST",
        body: JSON.stringify({ receiptId }),
      });
      setNotice(t("تم تأكيد المطابقة.", "Match confirmed."));
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : t("تعذر تأكيد المطابقة.", "Unable to confirm match."));
    } finally {
      setBusy(false);
    }
  };
  const dismiss = async (transaction: Transaction) => {
    setBusy(true);
    setError("");
    try {
      await requestJson(`/api/reconciliation/transactions/${transaction.id}/dismiss`, { method: "POST", body: "{}" });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : t("تعذر تجاهل المعاملة.", "Unable to dismiss transaction."));
    } finally {
      setBusy(false);
    }
  };

  return <div className="page-enter reconciliation-page" dir={ar ? "rtl" : "ltr"}>
    <div className="toolbar reconciliation-toolbar">
      <div><span className="eyebrow">{t("المالية", "Finance")}</span><h1>{t("التسوية المالية", "Financial reconciliation")}</h1>
        <p className="muted">{t("اقتراحات المطابقة لا تغيّر حالة الإيصال أو المدفوعات تلقائياً؛ اعتمدها يدوياً بعد المراجعة.", "Suggested matches never change receipt or payment status automatically; review and confirm them manually.")}</p></div>
      <Button type="button" variant="outline" onClick={() => void load()} disabled={loading}>{t("تحديث", "Refresh")}</Button>
    </div>
    {error && <div role="alert" className="notice notice-error">{error}</div>}
    {notice && <div role="status" className="notice notice-success">{notice}</div>}
    <div className="reconciliation-stats">
      <article><span>{t("الإيصالات", "Receipts")}</span><strong>{summary?.receiptCount ?? "—"}</strong><small>{money(summary?.receiptValue ?? 0)}</small></article>
      <article><span>{t("صافي الإيراد", "Net revenue")}</span><strong>{money(summary?.netRevenue ?? 0)}</strong><small>{t("بعد خصم الاستردادات", "After refunds")}</small></article>
      <article><span>{t("الإيصالات المدفوعة", "Paid receipts")}</span><strong>{summary?.paidCount ?? "—"}</strong><small>{t("الحالة الداخلية المسجلة", "Internal status records")}</small></article>
      <article><span>{t("المبالغ المستردة", "Refunded")}</span><strong>{money(summary?.refundedValue ?? 0)}</strong><small>{t("تُخصم عند احتساب صافي الإيراد", "Deducted from net revenue")}</small></article>
      <article><span>{t("مطابقات بانتظار المراجعة", "Matches awaiting review")}</span><strong>{summary?.pendingMatches ?? "—"}</strong><small>{t("المؤكدة", "Confirmed")}: {summary?.confirmedMatches ?? "—"}</small></article>
    </div>

    <section className="reconciliation-source-grid" aria-label={t("مصادر المعاملات", "Transaction sources")}>
      <article className="reconciliation-source-card">
        <h2>{t("استيراد كشف بنكي", "Import bank statement")}</h2>
        <p>{t("CSV حتى 5 ميجابايت. يُحتفظ بالملف الأصلي لمدة 12 شهراً ثم يُحذف تلقائياً.", "CSV up to 5 MB. Original files are retained for 12 months and then purged.")}</p>
        <label className="file-picker">{t("اختيار ملف CSV", "Choose CSV file")}<input type="file" accept=".csv,text/csv,text/plain" disabled={busy} onChange={(event) => { void importCsv(event.target.files?.[0]); event.currentTarget.value = ""; }} /></label>
        <ul className="import-history">{imports.map((item) => <li key={item.id}>
          <span><strong>{item.originalFileName}</strong><small>{item.rowCount} {t("معاملة", "rows")} · {t("ينتهي", "expires")} {new Date(item.expiresAt).toLocaleDateString(ar ? "ar-EG" : "en-US")}</small></span>
          <a href={`/api/reconciliation/imports/${item.id}/file`}>{t("تنزيل", "Download")}</a>
        </li>)}</ul>
      </article>
      <article className="reconciliation-source-card">
        <h2>Stripe</h2>
        <p>{t("مزامنة معاملات الدفع والاسترداد من حساب Stripe للفترة المختارة. تُجلب حتى 1,000 معاملة لكل نوع في المزامنة.", "Sync payment and refund transactions from Stripe for the selected range. Each sync reads up to 1,000 entries of each type.")}</p>
        <div className="reconciliation-date-range"><label>{t("من", "From")}<Input type="date" value={from} onChange={(event) => setFrom(event.target.value)} /></label><label>{t("إلى", "To")}<Input type="date" value={to} onChange={(event) => setTo(event.target.value)} /></label></div>
        <Button type="button" onClick={() => void syncStripe()} disabled={busy}>{t("مزامنة Stripe", "Sync Stripe")}</Button>
      </article>
      <article className="reconciliation-source-card">
        <h2>Paymob</h2>
        <p>{t("ابحث برقم الطلب أو المرجع التجاري؛ يوفر Paymob استعلاماً بالمرجع وليس موجزاً عاماً بالفترة.", "Look up by order or merchant reference; Paymob exposes reference inquiries rather than a general date feed.")}</p>
        <label>{t("مرجع الطلب أو المعاملة", "Order or transaction reference")}<Input value={paymobReference} maxLength={120} onChange={(event) => setPaymobReference(event.target.value)} /></label>
        <Button type="button" variant="outline" onClick={() => void lookupPaymob()} disabled={busy || !paymobReference.trim()}>{t("البحث في Paymob", "Look up Paymob")}</Button>
      </article>
    </section>

    <section className="reconciliation-transactions">
      <div className="panel-heading"><div><h2>{t("المعاملات الخارجية", "External transactions")}</h2><p className="muted">{t("طابق كل معاملة مع إيصال، أو تجاهلها إذا لم تكن مرتبطة.", "Match each transaction to a receipt, or dismiss it if it is unrelated.")}</p></div>
        <select aria-label={t("تصفية حسب المصدر", "Filter by source")} value={sourceFilter} onChange={(event) => setSourceFilter(event.target.value)}>
          <option value="all">{t("كل المصادر", "All sources")}</option><option value="bank_csv">Bank CSV</option><option value="stripe">Stripe</option><option value="paymob">Paymob</option>
        </select>
      </div>
      {loading ? <div className="compact-empty">{t("جارٍ تحميل المعاملات…", "Loading transactions…")}</div> : <div className="reconciliation-table-wrap">
        <table className="reconciliation-table">
          <thead><tr><th>{t("المصدر", "Source")}</th><th>{t("التاريخ", "Date")}</th><th>{t("المرجع", "Reference")}</th><th>{t("النوع", "Type")}</th><th>{t("المبلغ", "Amount")}</th><th>{t("الحالة", "Status")}</th><th>{t("الإيصال", "Receipt")}</th><th>{t("الإجراء", "Action")}</th></tr></thead>
          <tbody>{filteredTransactions.map((transaction) => {
            const selected = receiptSelection[transaction.id] || String(transaction.suggestedReceiptId ?? "");
            const linkedReceipt = receipts.find((receipt) => receipt.id === transaction.matchedReceiptId);
            return <tr key={transaction.id}>
              <td>{sourceName(transaction.source)}</td>
              <td>{dateTime(transaction.occurredAt)}</td>
              <td className="reconciliation-reference" title={transaction.externalId ?? transaction.reference ?? ""}>{transaction.reference ?? transaction.externalId ?? "—"}</td>
              <td>{transaction.direction === "refund" ? t("استرداد", "Refund") : t("دفع", "Payment")}</td>
              <td>{money(transaction.amount, transaction.currency)}</td>
              <td><span className={`reconciliation-status ${transaction.matchStatus}`}>{statusName(transaction.matchStatus)}</span></td>
              <td>{linkedReceipt ? linkedReceipt.receiptNumber : transaction.matchStatus === "confirmed" ? "—" : <select aria-label={t("اختيار إيصال", "Choose receipt")} value={selected} onChange={(event) => setReceiptSelection((state) => ({ ...state, [transaction.id]: event.target.value }))}>
                <option value="">{t("اختر إيصالاً", "Choose receipt")}</option>
                {receipts.map((receipt) => <option key={receipt.id} value={receipt.id}>{receipt.receiptNumber} · {receipt.clientName}</option>)}
              </select>}</td>
              <td className="reconciliation-actions">{transaction.matchStatus === "confirmed" || transaction.matchStatus === "ignored" ? "—" : <>
                <Button type="button" size="sm" onClick={() => setPendingMatch(transaction)} disabled={busy || !selected}>{t("تأكيد", "Confirm")}</Button>
                <Button type="button" size="sm" variant="ghost" onClick={() => void dismiss(transaction)} disabled={busy}>{t("تجاهل", "Dismiss")}</Button>
              </>}</td>
            </tr>;
          })}</tbody>
        </table>
        {!filteredTransactions.length && <div className="compact-empty">{t("لا توجد معاملات لهذا المصدر.", "No transactions for this source yet.")}</div>}
      </div>}
    </section>
    <AlertDialog open={Boolean(pendingMatch)} onOpenChange={(open) => { if (!open) setPendingMatch(null); }}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t("تأكيد مطابقة المعاملة", "Confirm transaction match")}</AlertDialogTitle>
          <AlertDialogDescription>
            {pendingMatch && t(
              `تأكيد ربط مبلغ ${money(pendingMatch.amount, pendingMatch.currency)} بالإيصال ${receipts.find((receipt) => receipt.id === Number(receiptSelection[pendingMatch.id] || pendingMatch.suggestedReceiptId))?.receiptNumber ?? ""}؟`,
              `Link ${money(pendingMatch.amount, pendingMatch.currency)} to receipt ${receipts.find((receipt) => receipt.id === Number(receiptSelection[pendingMatch.id] || pendingMatch.suggestedReceiptId))?.receiptNumber ?? ""}?`,
            )}
            {" "}{t("لن يتغير وضع الإيصال تلقائياً.", "The receipt status will not change automatically.")}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{t("إلغاء", "Cancel")}</AlertDialogCancel>
          <AlertDialogAction onClick={() => {
            if (pendingMatch) void confirmMatch(pendingMatch);
            setPendingMatch(null);
          }}>{t("تأكيد المطابقة", "Confirm match")}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </div>;
}
