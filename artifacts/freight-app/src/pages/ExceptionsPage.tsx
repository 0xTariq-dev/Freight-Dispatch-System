import { useEffect, useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@workspace/replit-auth-web";
import {
  getGetExceptionSlaRulesQueryKey,
  getGetDashboardExceptionsQueryKey,
  getListExceptionsQueryKey,
  useAcknowledgeException,
  useGetExceptionSlaRules,
  useListExceptions,
  useUpdateExceptionSlaRules,
} from "@workspace/api-client-react";
import type { ExceptionItem, ExceptionSlaRuleRuleKey, ExceptionType, ListExceptionsParams, ListExceptionsState } from "@workspace/api-client-react";
import { Button } from "@workspace/askolo-design-system/components/reui/ui/button";
import { Input } from "@workspace/askolo-design-system/components/reui/ui/input";
import { AlertCircle, ArrowDownUp, Check, Clock3, RefreshCw, Search, Settings2 } from "lucide-react";
import { toast } from "sonner";
import { useLanguage } from "@/i18n";
import "./ExceptionsPage.css";

const typeKeys: ExceptionType[] = ["overdue_shipment", "due_soon_shipment", "stalled_milestone", "return_approval_overdue", "failed_delivery"];
const ruleKeys: ExceptionSlaRuleRuleKey[] = ["due_soon", "stalled_milestone", "return_approval"];

function localToday() {
  const date = new Date();
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
}

export default function ExceptionsPage() {
  const { locale, direction } = useLanguage();
  const ar = locale === "ar";
  const t = (arabic: string, english: string) => ar ? arabic : english;
  const auth = useAuth();
  const isAdmin = auth.user?.role === "admin";
  const queryClient = useQueryClient();
  const [type, setType] = useState<ExceptionType | "all">(() => {
    const initial = new URLSearchParams(window.location.search).get("type");
    return initial && typeKeys.includes(initial as ExceptionType) ? initial as ExceptionType : "all";
  });
  const [state, setState] = useState<"all" | ListExceptionsState>(() => {
    const initial = new URLSearchParams(window.location.search).get("state");
    return initial === "new" || initial === "acknowledged" ? initial : "all";
  });
  const [searchInput, setSearchInput] = useState(() => new URLSearchParams(window.location.search).get("search") ?? "");
  const [search, setSearch] = useState(searchInput);
  const [offset, setOffset] = useState(0);
  const [ruleValues, setRuleValues] = useState<Record<ExceptionSlaRuleRuleKey, string>>({
    due_soon: "1", stalled_milestone: "24", return_approval: "24",
  });
  const params = useMemo<ListExceptionsParams>(() => ({
    today: localToday(),
    ...(type !== "all" ? { type } : {}),
    ...(state !== "all" ? { state } : {}),
    ...(search.trim() ? { search: search.trim() } : {}),
    limit: 20,
    offset,
  }), [type, state, search, offset]);
  const exceptions = useListExceptions(params, { query: { queryKey: getListExceptionsQueryKey(params), refetchInterval: 60_000 } });
  const sla = useGetExceptionSlaRules({
    query: { queryKey: getGetExceptionSlaRulesQueryKey(), enabled: isAdmin, refetchInterval: 300_000 },
  });
  const acknowledge = useAcknowledgeException();
  const updateRules = useUpdateExceptionSlaRules();

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setSearch(searchInput);
      setOffset(0);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [searchInput]);
  useEffect(() => {
    if (!sla.data?.rules) return;
    setRuleValues((current) => {
      const next = { ...current };
      sla.data.rules.forEach((rule) => { next[rule.ruleKey] = String(rule.thresholdValue); });
      return next;
    });
  }, [sla.data]);

  const data = exceptions.data;
  const number = useMemo(() => new Intl.NumberFormat(ar ? "ar-EG" : "en-US"), [ar]);
  const dateTime = (value: string) => new Intl.DateTimeFormat(ar ? "ar-EG" : "en-US", {
    dateStyle: "medium", timeStyle: "short",
  }).format(new Date(value));
  const hoursLabel = (hours: number) => {
    const value = Math.max(0, hours);
    if (value >= 24) {
      const days = value / 24;
      return `${number.format(Number(days.toFixed(1)))} ${t("يوم", "days")}`;
    }
    return `${number.format(Number(value.toFixed(1)))} ${t("ساعة", "hours")}`;
  };
  const typeLabel = (value: ExceptionItem["type"]) => ({
    overdue_shipment: t("شحنة متأخرة", "Overdue shipment"),
    due_soon_shipment: t("شحنة مستحقة قريباً", "Shipment due soon"),
    stalled_milestone: t("توقف في مرحلة", "Stalled milestone"),
    return_approval_overdue: t("موافقة مرتجع متأخرة", "Return approval overdue"),
    failed_delivery: t("تعذر التسليم", "Failed delivery"),
  })[value];
  const typeCount = (key: ExceptionType) => {
    if (!data) return 0;
    return ({
      overdue_shipment: data.summary.overdueShipments,
      due_soon_shipment: data.summary.dueSoonShipments,
      stalled_milestone: data.summary.stalledMilestones,
      return_approval_overdue: data.summary.returnApprovalsOverdue,
      failed_delivery: data.summary.failedDeliveries,
    })[key];
  };
  const acknowledgeItem = async (item: ExceptionItem) => {
    try {
      await acknowledge.mutateAsync({ exceptionKey: item.id, data: { today: params.today } });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: getListExceptionsQueryKey() }),
        queryClient.invalidateQueries({ queryKey: getGetDashboardExceptionsQueryKey({ today: localToday() }) }),
      ]);
      toast.success(t("تم الإقرار بالاستثناء.", "Exception acknowledged."));
    } catch {
      toast.error(t("تعذر الإقرار بالاستثناء. حاول مرة أخرى.", "Could not acknowledge the exception. Try again."));
    }
  };
  const saveRules = async () => {
    const maxByRule: Record<ExceptionSlaRuleRuleKey, number> = { due_soon: 30, stalled_milestone: 720, return_approval: 720 };
    const rules = ruleKeys.map((ruleKey) => ({ ruleKey, thresholdValue: Number(ruleValues[ruleKey]) }));
    if (rules.some(({ ruleKey, thresholdValue }) => !Number.isInteger(thresholdValue) || thresholdValue < 1 || thresholdValue > maxByRule[ruleKey])) {
      toast.error(t("تحقق من حدود SLA: 1–30 يوماً أو 1–720 ساعة.", "Check SLA limits: 1–30 days or 1–720 hours."));
      return;
    }
    try {
      await updateRules.mutateAsync({ data: { rules } });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: getGetExceptionSlaRulesQueryKey() }),
        queryClient.invalidateQueries({ queryKey: getListExceptionsQueryKey() }),
      ]);
      toast.success(t("تم تحديث حدود SLA.", "SLA thresholds updated."));
    } catch {
      toast.error(t("تعذر تحديث حدود SLA.", "Could not update SLA thresholds."));
    }
  };
  const goToPage = (nextOffset: number) => setOffset(Math.max(0, nextOffset));

  return (
    <div className="page-enter exceptions-page" dir={direction}>
      <header className="exceptions-heading">
        <div>
          <span className="eyebrow">{t("متابعة العمليات", "OPERATIONS CONTROL")}</span>
          <h1>{t("الاستثناءات التشغيلية", "Global Express exceptions")}</h1>
          <p>{t("قائمة موحدة للحالات التي تجاوزت حدود الخدمة أو تقترب منها.", "A shared queue for service exceptions that have crossed or are approaching their thresholds.")}</p>
        </div>
        <Button type="button" variant="outline" onClick={() => void exceptions.refetch()} disabled={exceptions.isFetching} data-testid="button-refresh-exceptions">
          <RefreshCw size={15} aria-hidden="true" />{t("تحديث", "Refresh")}
        </Button>
      </header>

      <section className="exception-summary-grid" aria-label={t("ملخص الاستثناءات", "Exception summary")} data-testid="exception-summary">
        {[
          ["total", t("إجمالي الحالات", "Active exceptions"), data?.summary.total ?? "—"],
          ["new", t("جديدة", "New"), data?.summary.newCount ?? "—"],
          ["acknowledged", t("تم الإقرار", "Acknowledged"), data?.summary.acknowledgedCount ?? "—"],
          ["urgent", t("حالات عاجلة", "Urgent"), data ? data.items.filter((item) => item.severity === "urgent").length : "—"],
        ].map(([key, label, count]) => <article className={`exception-summary-tile exception-summary-${key}`} key={key}>
          <span>{label}</span><strong>{typeof count === "number" ? number.format(count) : count}</strong>
        </article>)}
      </section>

      {isAdmin && <section className="sla-panel" aria-labelledby="sla-heading">
        <div className="sla-panel-title">
          <span className="sla-icon"><Settings2 size={17} aria-hidden="true" /></span>
          <div><h2 id="sla-heading">{t("حدود اتفاقية مستوى الخدمة", "SLA thresholds")}</h2>
            <p>{t("تُطبّق التغييرات على قواعد التنبيه لجميع المستخدمين.", "Changes apply to exception rules for all users.")}</p></div>
        </div>
        {sla.isLoading ? <div className="sla-skeleton" role="status">{t("جارٍ تحميل الحدود…", "Loading thresholds…")}</div> :
          sla.isError ? <div className="sla-error" role="alert"><span>{t("تعذر تحميل حدود SLA.", "Could not load SLA thresholds.")}</span><Button size="sm" variant="outline" onClick={() => void sla.refetch()}>{t("إعادة المحاولة", "Retry")}</Button></div> :
            <div className="sla-controls">
              {ruleKeys.map((ruleKey) => <label className="sla-field" key={ruleKey}>
                <span>{ruleKey === "due_soon" ? t("مستحقة قريباً", "Due soon") : ruleKey === "stalled_milestone" ? t("توقف المرحلة", "Stalled milestone") : t("موافقة المرتجع", "Return approval")}</span>
                <span className="sla-input-wrap">
                  <Input type="number" min={1} max={ruleKey === "due_soon" ? 30 : 720} step={1} value={ruleValues[ruleKey]}
                    aria-label={t(`حد ${ruleKey}`, `${ruleKey} threshold`)}
                    onChange={(event) => setRuleValues((current) => ({ ...current, [ruleKey]: event.target.value }))}
                    data-testid={`input-sla-${ruleKey}`} />
                  <small>{ruleKey === "due_soon" ? t("أيام", "days") : t("ساعة", "hours")}</small>
                </span>
              </label>)}
              <Button type="button" onClick={() => void saveRules()} disabled={updateRules.isPending || sla.isLoading} data-testid="button-save-sla">
                {updateRules.isPending ? t("جارٍ الحفظ…", "Saving…") : t("حفظ الحدود", "Save thresholds")}
              </Button>
            </div>}
      </section>}

      <section className="exceptions-queue" aria-labelledby="queue-heading">
        <div className="queue-heading">
          <div><span className="eyebrow">{t("قائمة العمل", "WORK QUEUE")}</span><h2 id="queue-heading">{t("الحالات النشطة", "Active exceptions")}</h2></div>
          <div className="queue-total" data-testid="text-exception-total">{data ? number.format(data.total) : "—"} <span>{t("حالة", "records")}</span></div>
        </div>
        <div className="exception-filters">
          <label className="exception-search">
            <Search size={16} aria-hidden="true" />
            <span className="sr-only">{t("البحث في الاستثناءات", "Search exceptions")}</span>
            <Input value={searchInput} onChange={(event) => setSearchInput(event.target.value)} placeholder={t("بحث برقم الشحنة أو العميل…", "Search shipment or client…")} data-testid="input-exception-search" />
          </label>
          <label className="exception-select-label"><span>{t("النوع", "Type")}</span>
            <select value={type} onChange={(event) => { setType(event.target.value as typeof type); setOffset(0); }} data-testid="select-exception-type">
              <option value="all">{t("كل الأنواع", "All types")}</option>
              {typeKeys.map((key) => <option key={key} value={key}>{typeLabel(key)}{data ? ` · ${number.format(typeCount(key))}` : ""}</option>)}
            </select>
          </label>
          <label className="exception-select-label"><span>{t("الحالة", "State")}</span>
            <select value={state} onChange={(event) => { setState(event.target.value as typeof state); setOffset(0); }} data-testid="select-exception-state">
              <option value="all">{t("كل الحالات", "All states")}</option><option value="new">{t("جديدة", "New")}</option><option value="acknowledged">{t("تم الإقرار", "Acknowledged")}</option>
            </select>
          </label>
        </div>

        {exceptions.isLoading ? <div className="exception-loading" role="status" aria-label={t("جارٍ تحميل الاستثناءات", "Loading exceptions")}>
          <span /><span /><span /><span />
        </div> : exceptions.isError ? <div className="exception-state exception-state-error" role="alert">
          <AlertCircle size={21} aria-hidden="true" /><strong>{t("تعذر تحميل قائمة الاستثناءات.", "Could not load the exception queue.")}</strong>
          <span>{t("تحقق من الاتصال ثم حاول مرة أخرى.", "Check your connection and try again.")}</span>
          <Button type="button" variant="outline" onClick={() => void exceptions.refetch()}>{t("إعادة المحاولة", "Try again")}</Button>
        </div> : !data?.items.length ? <div className="exception-state" data-testid="empty-exceptions">
          <span className="exception-empty-mark"><Check size={20} aria-hidden="true" /></span>
          <strong>{data?.total ? t("لا توجد حالات أخرى في هذه الصفحة.", "No more records on this page.") : t("كل شيء ضمن المسار.", "Everything is on track.")}</strong>
          <span>{data?.total ? t("تم تحديث القائمة؛ ارجع إلى الصفحة السابقة.", "The queue has updated. Return to the previous page.") : t("لا توجد استثناءات تطابق عوامل التصفية الحالية.", "No exceptions match the current filters.")}</span>
          {data?.total ? <Button type="button" variant="outline" onClick={() => goToPage(offset - data.limit)} data-testid="button-exceptions-empty-previous">{t("الصفحة السابقة", "Previous page")}</Button> : null}
        </div> : <>
          <div className="exception-table-scroll">
            <table className="exception-table">
              <thead><tr>
                <th>{t("الاستثناء", "Exception")}</th><th>{t("الشحنة / العميل", "Shipment / client")}</th>
                <th>{t("العمر / الحد", "Age / threshold")}</th><th>{t("تاريخ الاستحقاق", "Scheduled")}</th>
                <th>{t("الحالة", "State")}</th><th><span className="sr-only">{t("الإجراء", "Action")}</span></th>
              </tr></thead>
              <tbody>{data.items.map((item) => <tr key={item.id} data-testid={`row-exception-${item.id}`}>
                <td><div className="exception-type-cell">
                  <span className={`exception-severity-mark ${item.severity}`}><AlertCircle size={15} aria-hidden="true" /></span>
                  <div><strong>{typeLabel(item.type)}</strong><small>{item.severity === "urgent" ? t("عاجل", "Urgent") : t("تنبيه", "Warning")} · {dateTime(item.triggeredAt)}</small></div>
                </div></td>
                <td><div className="exception-entity"><strong dir="auto">{item.entityLabel}</strong>
                  <small dir="auto">{item.clientName ?? t("عميل غير محدد", "Unassigned client")}{item.itemName ? ` · ${item.itemName}` : ""}</small>
                  {item.lastMilestoneKey && <small>{t("آخر مرحلة", "Last milestone")}: {item.lastMilestoneKey}{item.lastMilestoneAt ? ` · ${dateTime(item.lastMilestoneAt)}` : ""}</small>}
                </div></td>
                <td><div className="exception-age"><strong><Clock3 size={14} aria-hidden="true" />{hoursLabel(item.ageHours)}</strong><small>{t("الحد", "Threshold")}: {number.format(item.thresholdValue)} {item.thresholdUnit === "days" ? t("يوم", "days") : t("ساعة", "hours")}</small></div></td>
                <td>{item.scheduledDate ? <time dateTime={item.scheduledDate}>{new Intl.DateTimeFormat(ar ? "ar-EG" : "en-US", { dateStyle: "medium" }).format(new Date(item.scheduledDate))}</time> : <span className="exception-muted">—</span>}</td>
                <td><span className={`exception-state-pill ${item.state}`} data-testid={`status-exception-${item.id}`}>{item.state === "new" ? t("جديدة", "New") : t("تم الإقرار", "Acknowledged")}</span>
                  {item.acknowledgedBy && <small className="exception-ack-by">{t("بواسطة", "by")} {item.acknowledgedBy}</small>}</td>
                <td>{item.state === "new" ? <Button type="button" size="sm" variant="outline" onClick={() => void acknowledgeItem(item)}
                  disabled={acknowledge.isPending} data-testid={`button-acknowledge-${item.id}`}>{t("إقرار", "Acknowledge")}</Button> : <span className="exception-ack-check" aria-label={t("تم الإقرار", "Acknowledged")}><Check size={16} aria-hidden="true" /></span>}</td>
              </tr>)}</tbody>
            </table>
          </div>
          <footer className="exception-pagination">
            <span>{t("عرض", "Showing")} {number.format(data.total ? offset + 1 : 0)}–{number.format(Math.min(offset + data.items.length, data.total))} {t("من", "of")} {number.format(data.total)}</span>
            <div>
              <Button type="button" size="sm" variant="outline" disabled={offset === 0 || exceptions.isFetching} onClick={() => goToPage(offset - data.limit)} data-testid="button-exceptions-previous">{t("السابق", "Previous")}</Button>
              <Button type="button" size="sm" variant="outline" disabled={offset + data.items.length >= data.total || exceptions.isFetching} onClick={() => goToPage(offset + data.limit)} data-testid="button-exceptions-next">{t("التالي", "Next")}</Button>
            </div>
          </footer>
        </>}
      </section>
      <p className="exception-footnote"><ArrowDownUp size={14} aria-hidden="true" />{t("الإقرار مشترك بين أعضاء الفريق ولا يغيّر حالة الشحنة أو المرتجع.", "Acknowledgement is shared across the team and does not change shipment or return status.")}</p>
    </div>
  );
}
