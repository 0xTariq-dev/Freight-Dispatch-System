import { Link } from "wouter";
import { Layout } from "@/components/layout";
import {
  useListReceipts, getListReceiptsQueryKey
} from "@workspace/api-client-react";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { FileText, Eye, Calendar } from "lucide-react";
import { formatCurrency, formatDate } from "@/lib/format";

export default function Receipts() {
  const { data: receipts, isLoading } = useListReceipts({}, {
    query: { queryKey: getListReceiptsQueryKey({}) }
  });

  return (
    <Layout>
      <div className="space-y-6">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">الإيصالات</h1>
          <p className="text-muted-foreground mt-1">عرض وطباعة السجلات المالية.</p>
        </div>

        <Card>
          <CardHeader className="pb-0" />
          <CardContent>
            {isLoading ? (
              <div className="space-y-2">
                {[...Array(5)].map((_, i) => <Skeleton key={i} className="h-12 w-full" />)}
              </div>
            ) : receipts?.length === 0 ? (
              <div className="text-center py-10">
                <p className="text-muted-foreground">لم يتم العثور على إيصالات.</p>
              </div>
            ) : (
              <div className="relative w-full overflow-auto">
                <table className="w-full caption-bottom text-sm">
                  <thead className="[&_tr]:border-b">
                    <tr className="border-b transition-colors hover:bg-muted/50">
                      <th className="h-12 px-4 text-right align-middle font-medium text-muted-foreground">رقم الإيصال</th>
                      <th className="h-12 px-4 text-right align-middle font-medium text-muted-foreground">العميل</th>
                      <th className="h-12 px-4 text-right align-middle font-medium text-muted-foreground">رقم التتبع</th>
                      <th className="h-12 px-4 text-right align-middle font-medium text-muted-foreground">تاريخ الإصدار</th>
                      <th className="h-12 px-4 text-left align-middle font-medium text-muted-foreground">الإجمالي</th>
                      <th className="h-12 px-4 text-left align-middle font-medium text-muted-foreground">عرض</th>
                    </tr>
                  </thead>
                  <tbody className="[&_tr:last-child]:border-0">
                    {receipts?.map((receipt) => (
                      <tr key={receipt.id} className="border-b transition-colors hover:bg-muted/50">
                        <td className="p-4 align-middle font-medium">
                          <div className="flex items-center gap-2">
                            <FileText className="h-4 w-4 text-muted-foreground" />
                            <Link href={`/receipts/${receipt.id}`} className="hover:underline text-primary">
                              {receipt.receiptNumber}
                            </Link>
                          </div>
                        </td>
                        <td className="p-4 align-middle">{receipt.clientName}</td>
                        <td className="p-4 align-middle">
                          <Link href={`/deliveries/${receipt.deliveryId}`} className="hover:underline">
                            {receipt.trackingNumber || `DEL-${receipt.deliveryId}`}
                          </Link>
                        </td>
                        <td className="p-4 align-middle text-muted-foreground">
                          <div className="flex items-center gap-2">
                            <Calendar className="h-3 w-3" />
                            {formatDate(receipt.issuedAt)}
                          </div>
                        </td>
                        <td className="p-4 align-middle text-left font-medium" dir="ltr">{formatCurrency(receipt.totalAmount)}</td>
                        <td className="p-4 align-middle text-left">
                          <Button variant="ghost" size="icon" asChild>
                            <Link href={`/receipts/${receipt.id}`}><Eye className="h-4 w-4" /></Link>
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </Layout>
  );
}
