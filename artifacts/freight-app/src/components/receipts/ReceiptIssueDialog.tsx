import { useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Check, Search, X } from 'lucide-react';
import { getListReceiptsQueryKey, useCreateBulkReceipts } from '@workspace/api-client-react';
import type { BulkReceiptResult, Client, Delivery } from '@workspace/api-client-react';
import { useLanguage, formatMoney, formatDate } from '@/i18n';
import { Button } from '@workspace/askolo-design-system/components/reui/ui/button';
import { Dialog, DialogClose, DialogContent, DialogHeader, DialogTitle } from '@workspace/askolo-design-system/components/reui/ui/dialog';
import './receipts.css';

export type ReceiptIssueDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  eligibleDeliveries: Delivery[];
  clients: Client[];
  onIssued?: (result: BulkReceiptResult) => void;
};

type Mode = 'individual' | 'combined';
const text = (locale: 'ar' | 'en', ar: string, en: string) => locale === 'ar' ? ar : en;

export function ReceiptIssueDialog({ open, onOpenChange, eligibleDeliveries, clients, onIssued }: ReceiptIssueDialogProps) {
  const { locale, direction } = useLanguage();
  const [mode, setMode] = useState<Mode>('individual');
  const [shipmentSearch, setShipmentSearch] = useState('');
  const [clientSearch, setClientSearch] = useState('');
  const [clientId, setClientId] = useState<number | null>(null);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [error, setError] = useState('');
  const queryClient = useQueryClient();
  const createReceipts = useCreateBulkReceipts();
  const filteredClients = useMemo(() => clients.filter(client => client.name.toLocaleLowerCase().includes(clientSearch.trim().toLocaleLowerCase())), [clients, clientSearch]);
  const eligibleForMode = useMemo(() => mode === 'combined' && clientId !== null
    ? eligibleDeliveries.filter(delivery => delivery.clientId === clientId)
    : eligibleDeliveries, [eligibleDeliveries, mode, clientId]);
  const filteredDeliveries = useMemo(() => {
    const needle = shipmentSearch.trim().toLocaleLowerCase();
    return eligibleForMode.filter(delivery => !needle || delivery.trackingNumber.toLocaleLowerCase().includes(needle) || delivery.clientName.toLocaleLowerCase().includes(needle));
  }, [eligibleForMode, shipmentSearch]);
  const selected = eligibleDeliveries.filter(delivery => selectedIds.includes(delivery.id));
  const selectedTotal = selected.reduce((sum, delivery) => sum + delivery.totalAmount, 0);

  const reset = () => {
    setMode('individual');
    setShipmentSearch('');
    setClientSearch('');
    setClientId(null);
    setSelectedIds([]);
    setError('');
  };
  const changeMode = (next: Mode) => {
    setMode(next);
    setSelectedIds([]);
    setShipmentSearch('');
    setError('');
  };
  const toggleDelivery = (id: number) => {
    setError('');
    setSelectedIds(current => current.includes(id) ? current.filter(item => item !== id) : current.length < 50 ? [...current, id] : current);
  };
  const issue = async () => {
    if (!selectedIds.length) return;
    if (mode === 'combined' && new Set(selected.map(delivery => delivery.clientId)).size !== 1) {
      setError(text(locale, 'يجب اختيار شحنات لعميل واحد فقط.', 'A combined receipt must contain shipments for one client.'));
      return;
    }
    setError('');
    try {
      const result = await createReceipts.mutateAsync({ data: { deliveryIds: selectedIds, mode } });
      await queryClient.invalidateQueries({ queryKey: getListReceiptsQueryKey() });
      onIssued?.(result);
      reset();
      onOpenChange(false);
    } catch {
      setError(text(locale, 'تعذر إصدار الإيصالات. حاول مرة أخرى.', 'Could not issue receipts. Please try again.'));
    }
  };

  return <Dialog open={open} onOpenChange={next => { if (!next) reset(); onOpenChange(next); }}>
    <DialogContent className="receipt-issue-dialog" dir={direction} data-testid="dialog-receipt-issue">
      <DialogHeader className="receipt-dialog-header">
        <div><span className="receipt-eyebrow">{text(locale, 'التحصيل', 'COLLECTIONS')}</span><DialogTitle>{text(locale, 'إصدار إيصالات', 'Issue receipts')}</DialogTitle></div>
        <DialogClose aria-label={text(locale, 'إغلاق', 'Close')} render={<Button type="button" variant="ghost" size="icon-sm" data-testid="button-close-issue-dialog"><X size={18}/></Button>}/>
      </DialogHeader>

      <div className="receipt-mode-tabs" role="tablist" aria-label={text(locale, 'طريقة إصدار الإيصال', 'Receipt issue mode')}>
        <button type="button" role="tab" id="receipt-tab-individual" aria-selected={mode === 'individual'} aria-controls="receipt-panel-individual" className={mode === 'individual' ? 'is-active' : ''} onClick={() => changeMode('individual')} data-testid="tab-issue-individual">
          <span>{text(locale, 'إيصالات منفصلة', 'Individual receipts')}</span><small>{text(locale, 'إيصال لكل شحنة', 'One receipt per shipment')}</small>
        </button>
        <button type="button" role="tab" id="receipt-tab-combined" aria-selected={mode === 'combined'} aria-controls="receipt-panel-combined" className={mode === 'combined' ? 'is-active' : ''} onClick={() => changeMode('combined')} data-testid="tab-issue-combined">
          <span>{text(locale, 'إيصال مجمّع', 'Combined receipt')}</span><small>{text(locale, 'عدة شحنات لعميل واحد', 'Multiple shipments, one client')}</small>
        </button>
      </div>

      <section id={`receipt-panel-${mode}`} role="tabpanel" aria-labelledby={`receipt-tab-${mode}`} className="receipt-issue-panel">
        {mode === 'combined' && <>
          <label className="receipt-search-label" htmlFor="receipt-client-search">{text(locale, '١. ابحث عن العميل', '1. Find a client')}</label>
          <div className="receipt-search"><Search size={17} aria-hidden="true"/><input id="receipt-client-search" type="search" value={clientSearch} onChange={event => { setClientSearch(event.target.value); setClientId(null); setSelectedIds([]); }} placeholder={text(locale, 'اسم العميل', 'Search client name')} data-testid="input-receipt-client-search"/></div>
          {clientId === null ? <div className="receipt-client-results" role="listbox" aria-label={text(locale, 'نتائج العملاء', 'Client results')}>
            {filteredClients.slice(0, 8).map(client => <button type="button" role="option" aria-selected={false} key={client.id} onClick={() => { setClientId(client.id); setClientSearch(client.name); setShipmentSearch(''); }} data-testid={`option-receipt-client-${client.id}`}><span className="receipt-client-initial">{client.name.trim().slice(0, 1)}</span><span><strong>{client.name}</strong><small>{eligibleDeliveries.filter(delivery => delivery.clientId === client.id).length} {text(locale, 'شحنات مؤهلة', 'eligible shipments')}</small></span></button>)}
            {filteredClients.length === 0 && <p className="receipt-no-results">{text(locale, 'لا يوجد عميل بهذا الاسم.', 'No matching clients.')}</p>}
          </div> : <div className="receipt-selected-client"><span><small>{text(locale, 'العميل المحدد', 'Selected client')}</small><strong>{clients.find(client => client.id === clientId)?.name}</strong></span><Button type="button" variant="ghost" size="sm" onClick={() => { setClientId(null); setSelectedIds([]); setClientSearch(''); }} data-testid="button-change-receipt-client">{text(locale, 'تغيير', 'Change')}</Button></div>}
        </>}

        {(mode === 'individual' || clientId !== null) && <>
          <label className="receipt-search-label" htmlFor="receipt-shipment-search">{text(locale, mode === 'individual' ? 'ابحث عن الشحنات' : '٢. اختر شحنات العميل', mode === 'individual' ? 'Search eligible shipments' : '2. Select client shipments')}</label>
          <div className="receipt-search"><Search size={17} aria-hidden="true"/><input id="receipt-shipment-search" type="search" value={shipmentSearch} onChange={event => setShipmentSearch(event.target.value)} placeholder={text(locale, 'رقم التتبع أو اسم العميل', 'Tracking number or client name')} data-testid="input-receipt-shipment-search"/></div>
          <div className="receipt-shipment-list" aria-label={text(locale, 'الشحنات المؤهلة', 'Eligible shipments')}>
            {filteredDeliveries.map(delivery => {
              const checked = selectedIds.includes(delivery.id);
              return <button type="button" key={delivery.id} className={`receipt-shipment-option ${checked ? 'is-selected' : ''}`} aria-pressed={checked} onClick={() => toggleDelivery(delivery.id)} data-testid={`option-receipt-delivery-${delivery.id}`}>
                <span className="receipt-check" aria-hidden="true">{checked && <Check size={14}/>}</span>
                <span className="receipt-shipment-copy"><strong>{delivery.trackingNumber}</strong><small>{delivery.clientName} <span aria-hidden="true">·</span> {formatDate(delivery.scheduledDate, locale)}</small></span>
                <span className="receipt-shipment-amount">{formatMoney(delivery.totalAmount, locale)}</span>
              </button>;
            })}
            {filteredDeliveries.length === 0 && <p className="receipt-no-results">{text(locale, 'لا توجد شحنات مؤهلة مطابقة.', 'No eligible shipments match your search.')}</p>}
          </div>
        </>}
        <p className="receipt-selection-note">{text(locale, `${selectedIds.length} من 50 شحنة كحد أقصى`, `${selectedIds.length} of 50 shipments maximum`)}</p>
        {error && <p className="receipt-form-error" role="alert" data-testid="status-issue-error">{error}</p>}
      </section>

      <footer className="receipt-issue-footer">
        <div className="receipt-selection-total"><small>{text(locale, 'الإجمالي المحدد', 'Selected total')}</small><strong>{formatMoney(selectedTotal, locale)}</strong></div>
        <div className="receipt-footer-actions">
          <Button type="button" variant="outline" onClick={() => { reset(); onOpenChange(false); }} data-testid="button-cancel-issue">{text(locale, 'إلغاء', 'Cancel')}</Button>
          <Button type="button" disabled={!selectedIds.length || createReceipts.isPending} onClick={() => void issue()} data-testid="button-confirm-issue">
            {createReceipts.isPending ? text(locale, 'جارٍ الإصدار…', 'Issuing…') : text(locale, mode === 'individual' ? 'إصدار الإيصالات' : 'إصدار إيصال مجمّع', mode === 'individual' ? 'Issue receipts' : 'Issue combined receipt')}
          </Button>
        </div>
      </footer>
    </DialogContent>
  </Dialog>;
}
