import { useRoute, Link } from "wouter";
import { Layout } from "@/components/layout";
import { useGetReceipt, getGetReceiptQueryKey } from "@workspace/api-client-react";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { Printer, ChevronLeft, Truck } from "lucide-react";
import { format } from "date-fns";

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
    return <Layout><p>Receipt not found.</p></Layout>;
  }

  return (
    <Layout>
      <div className="max-w-3xl mx-auto space-y-6">
        <div className="flex items-center justify-between no-print">
          <Button variant="outline" asChild>
            <Link href="/receipts"><ChevronLeft className="h-4 w-4 mr-2" /> Back to Receipts</Link>
          </Button>
          <Button onClick={handlePrint}>
            <Printer className="h-4 w-4 mr-2" /> Print Receipt
          </Button>
        </div>

        {/* Printable Area */}
        <div className="bg-white text-black p-10 border shadow-sm rounded-lg print-only print:shadow-none print:border-none print:p-0">
          <div className="flex justify-between items-start border-b pb-8">
            <div>
              <div className="flex items-center gap-2 text-primary font-bold text-2xl mb-2">
                <Truck className="h-6 w-6" /> Freight Manager
              </div>
              <p className="text-sm text-gray-500">123 Logistics Way</p>
              <p className="text-sm text-gray-500">Shipping District, NY 10001</p>
              <p className="text-sm text-gray-500">contact@freightmanager.app</p>
            </div>
            <div className="text-right">
              <h1 className="text-4xl font-light text-gray-300 uppercase tracking-widest mb-2">RECEIPT</h1>
              <p className="font-medium text-lg">{receipt.receiptNumber}</p>
              <p className="text-sm text-gray-500 mt-1">Date: {format(new Date(receipt.issuedAt), "MMMM d, yyyy")}</p>
              <p className="text-sm text-gray-500">Tracking Ref: {receipt.trackingNumber}</p>
            </div>
          </div>

          <div className="py-8">
            <h3 className="text-sm font-bold text-gray-400 uppercase tracking-wider mb-4">Billed To</h3>
            <p className="font-bold text-lg">{receipt.clientName}</p>
            {receipt.clientAddress && <p className="text-gray-600">{receipt.clientAddress}</p>}
            {receipt.clientEmail && <p className="text-gray-600">{receipt.clientEmail}</p>}
            {receipt.clientPhone && <p className="text-gray-600">{receipt.clientPhone}</p>}
          </div>

          <div className="mb-8">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b-2 border-gray-200">
                  <th className="py-3 text-sm font-bold text-gray-500 uppercase tracking-wider">Description</th>
                  <th className="py-3 text-right text-sm font-bold text-gray-500 uppercase tracking-wider">Qty</th>
                  <th className="py-3 text-right text-sm font-bold text-gray-500 uppercase tracking-wider">Unit Price</th>
                  <th className="py-3 text-right text-sm font-bold text-gray-500 uppercase tracking-wider">Amount</th>
                </tr>
              </thead>
              <tbody className="border-b border-gray-200">
                {receipt.lineItems.map((item, idx) => (
                  <tr key={idx} className="border-b border-gray-100 last:border-0">
                    <td className="py-4 font-medium">{item.itemName}</td>
                    <td className="py-4 text-right text-gray-600">{item.quantity}</td>
                    <td className="py-4 text-right text-gray-600">${item.unitPrice.toFixed(2)}</td>
                    <td className="py-4 text-right font-medium">${item.total.toFixed(2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex justify-end">
            <div className="w-1/2 space-y-3">
              <div className="flex justify-between text-gray-600">
                <span>Subtotal</span>
                <span>${receipt.subtotal.toFixed(2)}</span>
              </div>
              <div className="flex justify-between text-gray-600">
                <span>Tax (10%)</span>
                <span>${receipt.tax.toFixed(2)}</span>
              </div>
              <div className="flex justify-between text-xl font-bold border-t pt-3">
                <span>Total</span>
                <span>${receipt.totalAmount.toFixed(2)}</span>
              </div>
            </div>
          </div>

          {receipt.notes && (
            <div className="mt-12 pt-8 border-t border-gray-200">
              <h4 className="text-sm font-bold text-gray-400 uppercase tracking-wider mb-2">Notes</h4>
              <p className="text-sm text-gray-600 whitespace-pre-wrap">{receipt.notes}</p>
            </div>
          )}

          <div className="mt-16 text-center text-sm text-gray-400">
            <p>Thank you for doing business with Freight Manager.</p>
          </div>
        </div>
      </div>
    </Layout>
  );
}
