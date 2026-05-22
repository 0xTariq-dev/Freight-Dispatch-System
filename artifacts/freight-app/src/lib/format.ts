const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';

export function toAr(value: string | number): string {
  return String(value).replace(/[0-9]/g, (d) => AR_DIGITS[parseInt(d)]);
}

export function formatCurrency(amount: number): string {
  return `${toAr(amount.toFixed(2))} ج.م`;
}

export function formatDate(dateStr: string | Date): string {
  const d = typeof dateStr === 'string' ? new Date(dateStr) : dateStr;
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = String(d.getFullYear());
  return toAr(`${dd}/${mm}/${yyyy}`);
}
