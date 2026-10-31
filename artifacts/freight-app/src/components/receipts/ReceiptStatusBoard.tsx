import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Badge } from '@workspace/askolo-design-system/components/reui/badge';
import { Button } from '@workspace/askolo-design-system/components/reui/ui/button';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@workspace/askolo-design-system/components/reui/ui/alert-dialog';
import { getListReceiptsQueryKey, useMarkReceiptPaid } from '@workspace/api-client-react';
import type { Receipt } from '@workspace/api-client-react';
import { Check, CircleDollarSign, ReceiptText } from 'lucide-react';
import { formatMoney, useLanguage } from '@/i18n';
import { Kanban, KanbanBoard, KanbanColumn, KanbanColumnContent, KanbanItem, KanbanItemHandle, KanbanOverlay, type KanbanCommitMeta } from '@/components/reui/kanban';
import './receipts.css';

export type ReceiptStatusBoardProps = {
  receipts: Receipt[];
  onOpenReceipt: (receipt: Receipt) => void;
};

type ReceiptBoard = Record<Receipt['status'], Receipt[]>;
type PendingPayment = { receipt: Receipt; previous: ReceiptBoard };
const statuses: Receipt['status'][] = ['issued', 'paid', 'refund_partial', 'refund_full'];
const localized = (locale: 'ar' | 'en', ar: string, en: string) => locale === 'ar' ? ar : en;
const statusLabel = (status: Receipt['status'], locale: 'ar' | 'en') => ({
  issued: localized(locale, 'صادر', 'Issued'),
  paid: localized(locale, 'مدفوع', 'Paid'),
  refund_partial: localized(locale, 'مسترد جزئياً', 'Partial refund'),
  refund_full: localized(locale, 'مسترد بالكامل', 'Full refund'),
}[status]);
const groupReceipts = (receipts: Receipt[]): ReceiptBoard => statuses.reduce((board, status) => {
  board[status] = receipts.filter(receipt => receipt.status === status);
  return board;
}, { issued: [], paid: [], refund_partial: [], refund_full: [] } as ReceiptBoard);

export function ReceiptStatusBoard({ receipts, onOpenReceipt }: ReceiptStatusBoardProps) {
  const { locale, direction } = useLanguage();
  const [board, setBoard] = useState<ReceiptBoard>(() => groupReceipts(receipts));
  const [pendingPayment, setPendingPayment] = useState<PendingPayment | null>(null);
  const [error, setError] = useState('');
  const queryClient = useQueryClient();
  const markPaid = useMarkReceiptPaid();
  useEffect(() => setBoard(groupReceipts(receipts)), [receipts]);
  const count = statuses.reduce((sum, status) => sum + (board[status]?.length ?? 0), 0);

  const onCommit = (_next: Record<string, Receipt[]>, meta: KanbanCommitMeta<Receipt>) => {
    const previous = meta.previousValue as ReceiptBoard;
    setBoard(previous);
    if (meta.kind !== 'item') return;
    const from = meta.activeContainer as Receipt['status'];
    const to = meta.overContainer as Receipt['status'];
    const receipt = previous[from]?.find(item => item.id === Number(meta.event.active.id));
    if (from === 'issued' && to === 'paid' && receipt) {
      setPendingPayment({ receipt, previous });
      setError('');
      return;
    }
    if (from !== to) {
      setError(localized(locale, 'تُحدّث حالات الاسترداد بعد اعتماد المرتجع وتسجيل المبلغ فقط.', 'Refund statuses change only after a return is approved and its refund is recorded.'));
    }
  };
  const confirmPayment = async () => {
    if (!pendingPayment || markPaid.isPending) return;
    const { receipt, previous } = pendingPayment;
    setError('');
    try {
      await markPaid.mutateAsync({ id: receipt.id });
      await queryClient.invalidateQueries({ queryKey: getListReceiptsQueryKey() });
      setPendingPayment(null);
    } catch {
      setBoard(previous);
      setError(localized(locale, 'تعذر تسجيل السداد. حاول مرة أخرى.', 'Could not record payment. Please try again.'));
      setPendingPayment(null);
    }
  };
  const accessibleMove = (receipt: Receipt) => setPendingPayment({ receipt, previous: board });
  const cancelPayment = () => {
    if (!pendingPayment || markPaid.isPending) return;
    setBoard(pendingPayment.previous);
    setPendingPayment(null);
  };

  const titles = {
    issued: { hint: localized(locale, 'بانتظار تسجيل السداد', 'Awaiting manual payment record'), icon: ReceiptText },
    paid: { hint: localized(locale, 'تم تسجيل السداد', 'Payment recorded'), icon: Check },
    refund_partial: { hint: localized(locale, 'إجراء إرجاع معتمد', 'Approved return action'), icon: CircleDollarSign },
    refund_full: { hint: localized(locale, 'إجراء إرجاع معتمد', 'Approved return action'), icon: CircleDollarSign },
  };
  return <section className="receipt-board-shell" dir={direction} aria-label={localized(locale, 'لوحة حالات الإيصالات', 'Receipt status board')} data-testid="receipt-status-board">
    <div className="receipt-board-summary"><div><span className="receipt-eyebrow">{localized(locale, 'متابعة التحصيل', 'COLLECTIONS')}</span><h2>{localized(locale, 'حالة الإيصالات', 'Receipt status')}</h2></div><Badge variant="outline" data-testid="text-receipt-count">{count} {localized(locale, 'إيصالات', 'receipts')}</Badge></div>
    {error && <p className="receipt-form-error" role="alert" data-testid="status-payment-error">{error}</p>}
    <div className="receipt-board-viewport">
      <Kanban value={board} onValueChange={value => setBoard(value as ReceiptBoard)} onValueCommit={onCommit} restoreOnCancel getItemValue={receipt => String(receipt.id)} className="receipt-kanban" aria-label={localized(locale, 'اسحب إيصالاً صادراً إلى مدفوع لتسجيله', 'Move an issued receipt to Paid to record it')}>
        <KanbanBoard className="receipt-board-grid">
          {statuses.map(status => {
            const Icon = titles[status].icon;
            const rows = board[status] ?? [];
            return <KanbanColumn key={status} value={status} className={`receipt-column receipt-column-${status}`}>
              <header className="receipt-column-heading"><span className={`receipt-status-mark mark-${status}`}><Icon size={16} aria-hidden="true"/></span><span><h3>{statusLabel(status, locale)}</h3><small>{titles[status].hint}</small></span><Badge variant="outline" size="sm">{rows.length}</Badge></header>
              <KanbanColumnContent value={status} className="receipt-column-content" aria-label={`${statusLabel(status, locale)}: ${rows.length}`} tabIndex={0}>
                {rows.map(receipt => <KanbanItem key={receipt.id} value={String(receipt.id)} disabled={receipt.status !== 'issued'} className={`receipt-kanban-item ${receipt.status !== 'issued' ? 'is-locked' : ''}`} data-testid={`card-receipt-${receipt.id}`}>
                  <KanbanItemHandle cursor={receipt.status === 'issued'} className="receipt-kanban-handle">
                    <article className="receipt-card">
                      <div className="receipt-card-top"><button type="button" className="receipt-open-button" onPointerDown={event => event.stopPropagation()} onClick={event => { event.stopPropagation(); onOpenReceipt(receipt); }} aria-label={localized(locale, `فتح الإيصال ${receipt.receiptNumber}`, `Open receipt ${receipt.receiptNumber}`)} data-testid={`button-open-receipt-${receipt.id}`}>{receipt.receiptNumber}</button><Badge variant="outline" className={`receipt-status-pill receipt-status-${status}`}>{statusLabel(status, locale)}</Badge></div>
                      <strong className="receipt-card-client">{receipt.clientName}</strong>
                      <div className="receipt-card-meta"><span>{receipt.deliveryIds?.length ?? 1} {localized(locale, 'شحنات', 'shipments')}</span><span dir="auto">{receipt.trackingNumber ?? (receipt.deliveryIds?.length > 1 ? localized(locale, 'إيصال مجمّع', 'Combined receipt') : `#${receipt.deliveryId}`)}</span></div>
                      <div className="receipt-card-bottom"><span>{localized(locale, 'الصافي', 'Net amount')}</span><strong>{formatMoney(receipt.netAmount, locale)}</strong></div>
                      {receipt.status === 'issued' && <Button type="button" variant="outline" size="sm" className="receipt-mark-paid-button" onPointerDown={event => event.stopPropagation()} onClick={event => { event.stopPropagation(); accessibleMove(receipt); }} data-testid={`button-record-payment-${receipt.id}`}>{localized(locale, 'تسجيل السداد', 'Record payment')}</Button>}
                    </article>
                  </KanbanItemHandle>
                </KanbanItem>)}
                {!rows.length && <div className="receipt-column-empty">{localized(locale, 'لا توجد إيصالات', 'No receipts here')}</div>}
              </KanbanColumnContent>
            </KanbanColumn>;
          })}
        </KanbanBoard>
        <KanbanOverlay className="receipt-kanban-overlay"/>
      </Kanban>
    </div>
    <AlertDialog open={Boolean(pendingPayment)} onOpenChange={open => { if (!open) cancelPayment(); }}>
      <AlertDialogContent size="sm">
        <AlertDialogHeader><AlertDialogTitle>{localized(locale, 'تأكيد تسجيل السداد', 'Confirm payment record')}</AlertDialogTitle>
          <AlertDialogDescription>{pendingPayment && localized(locale,
            `سيتم تسجيل الإيصال ${pendingPayment.receipt.receiptNumber} كمدفوع. هذا الإجراء يدوي فقط؛ لا تتم معالجة أو تحصيل أي دفعة بواسطة النظام.`,
            `This will mark receipt ${pendingPayment.receipt.receiptNumber} as paid. Payment is recorded manually; no payment is processed or collected by this system.`)}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter><AlertDialogCancel disabled={markPaid.isPending} onClick={cancelPayment} data-testid="button-cancel-payment">{localized(locale, 'إلغاء', 'Cancel')}</AlertDialogCancel>
          <AlertDialogAction disabled={markPaid.isPending} onClick={event => { event.preventDefault(); void confirmPayment(); }} data-testid="button-confirm-payment">{markPaid.isPending ? localized(locale, 'جارٍ التسجيل…', 'Recording…') : localized(locale, 'تأكيد التسجيل', 'Confirm record')}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </section>;
}
