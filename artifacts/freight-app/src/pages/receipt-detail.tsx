import { useRoute, Link } from "wouter";
import { Layout } from "@/components/layout";
import { useGetReceipt, getGetReceiptQueryKey } from "@workspace/api-client-react";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { Printer, ChevronRight, Truck } from "lucide-react";
import { formatCurrency, formatDate, toAr } from "@/lib/format";

export default function ReceiptDetail() {
  const [, params] = useRoute("/receipts/:id");
  const receiptId = parseInt(params?.id || "0");

  const { data: receipt, isLoading } = useGetReceipt(receiptId, {
    query: { enabled: !!receiptId, queryKey: getGetReceiptQueryKey(receiptId) }
  });

  const handlePrint = () => {
    window.print();
  };

  if (isLoading) {
    return (
      <Layout>
        <Skeleton className="h-[600px] w-full max-w-3xl mx-auto" />
      </Layout>
    );
  }

  if (!receipt) {
    return <Layout><p>الإيصال غير موجود.</p></Layout>;
  }

  return (
    <Layout>
      <div className="max-w-3xl mx-auto space-y-6">
        <div className="flex items-center justify-between no-print">
          <Button variant="outline" asChild>
            <Link href="/receipts"><ChevronRight className="h-4 w-4 ml-2" /> العودة إلى الإيصالات</Link>
          </Button>
          <Button onClick={handlePrint}>
            <Printer className="h-4 w-4 ml-2" /> طباعة الإيصال
          </Button>
        </div>

        {/* Printable Area */}
        <div className="bg-white text-black p-10 border shadow-sm rounded-lg print:shadow-none print:border-none print:p-0" dir="rtl">
          <div className="flex justify-between items-start border-b pb-8">
            <div>
              <div className="flex items-center gap-2 text-primary font-bold text-2xl mb-2">
                <Truck className="h-6 w-6" /> مدير الشحن
              </div>
              <p className="text-sm text-gray-500">١٢٣ شارع اللوجستيات</p>
              <p className="text-sm text-gray-500">القاهرة، مصر</p>
              <p className="text-sm text-gray-500 " dir="ltr">info@freightmanager.app</p>
            </div>
            <div className="text-left">
              <h1 className="text-4xl font-light text-gray-300 uppercase tracking-widest mb-2">إيصال</h1>
              <p className="font-medium text-lg">{receipt.receiptNumber}</p>
              <p className="text-sm text-gray-500 mt-1">التاريخ: {formatDate(receipt.issuedAt)}</p>
              <p className="text-sm text-gray-500">مرجع التتبع: {receipt.trackingNumber}</p>
            </div>
          </div>

          <div className="py-8">
            <h3 className="text-sm font-bold text-gray-400 uppercase tracking-wider mb-4">فاتورة إلى</h3>
            <p className="font-bold text-lg">{receipt.clientName}</p>
            {receipt.clientAddress && <p className="text-gray-600">{receipt.clientAddress}</p>}
            {receipt.clientEmail && <p className="text-gray-600" dir="ltr">{receipt.clientEmail}</p>}
            {receipt.clientPhone && <p className="text-gray-600" dir="ltr">{receipt.clientPhone}</p>}
          </div>

          <div className="mb-8">
            <table className="w-full text-right border-collapse">
              <thead>
                <tr className="border-b-2 border-gray-200">
                  <th className="py-3 text-sm font-bold text-gray-500 uppercase tracking-wider">الوصف</th>
                  <th className="py-3 text-left text-sm font-bold text-gray-500 uppercase tracking-wider">الكمية</th>
                  <th className="py-3 text-left text-sm font-bold text-gray-500 uppercase tracking-wider">سعر الوحدة</th>
                  <th className="py-3 text-left text-sm font-bold text-gray-500 uppercase tracking-wider">المبلغ</th>
                </tr>
              </thead>
              <tbody className="border-b border-gray-200">
                {receipt.lineItems.map((item, idx) => (
                  <tr key={idx} className="border-b border-gray-100 last:border-0">
                    <td className="py-4 font-medium">{item.itemName}</td>
                    <td className="py-4 text-left text-gray-600">{toAr(item.quantity)}</td>
                    <td className="py-4 text-left text-gray-600" dir="ltr">{formatCurrency(item.unitPrice)}</td>
                    <td className="py-4 text-left font-medium" dir="ltr">{formatCurrency(item.total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex justify-start">
            <div className="w-1/2 space-y-3">
              <div className="flex justify-between text-gray-600">
                <span>المجموع الجزئي</span>
                <span dir="ltr">{formatCurrency(receipt.subtotal)}</span>
              </div>
              <div className="flex justify-between text-gray-600">
                <span>الضريبة (١٠٪)</span>
                <span dir="ltr">{formatCurrency(receipt.tax)}</span>
              </div>
              <div className="flex justify-between text-xl font-bold border-t pt-3">
                <span>الإجمالي</span>
                <span dir="ltr">{formatCurrency(receipt.totalAmount)}</span>
              </div>
            </div>
          </div>

          {receipt.notes && (
            <div className="mt-12 pt-8 border-t border-gray-200">
              <h4 className="text-sm font-bold text-gray-400 uppercase tracking-wider mb-2">ملاحظات</h4>
              <p className="text-sm text-gray-600 whitespace-pre-wrap">{receipt.notes}</p>
            </div>
          )}

          <div className="mt-16 text-center text-sm text-gray-400">
            <p>شكراً لتعاملكم مع مدير الشحن.</p>
          </div>
        </div>
      </div>
    </Layout>
  );
}
